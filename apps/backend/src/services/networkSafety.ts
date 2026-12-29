import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { CrawlerSecurity } from "./crawlerSecurity.js";

const DEFAULT_GLOBAL_FETCH = globalThis.fetch;

export type SafeTargetResolution = {
  hostname: string;
  resolvedIp: string;
  family: 4 | 6;
};

export type TargetSafetyPolicy = {
  allowPrivate: boolean;
  allowedPrivateHosts?: string[];
  allowedProtocols?: string[];
  policyLabel: string;
};

export function parseAllowedHosts(envValue: string | undefined): string[] {
  if (!envValue) return [];
  return envValue
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function isExplicitlyAllowedHost(hostname: string, allowedHosts: string[] = []): boolean {
  const normalized = hostname.trim().toLowerCase();
  return allowedHosts.some((allowed) => {
    if (allowed === normalized) return true;
    if (allowed.startsWith("*.") && normalized.endsWith(allowed.slice(1))) return true;
    return false;
  });
}

function isReservedHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".lan")
  );
}

/**
 * Resolve a hostname or URL and enforce SSRF rules before any TCP/TLS socket connects.
 * Callers should connect to the returned `resolvedIp` (while preserving TLS SNI / Host)
 * to eliminate DNS-rebinding TOCTOU windows.
 */
export async function resolveAndAssertSafeTarget(
  hostOrUrl: string,
  policy: TargetSafetyPolicy,
): Promise<SafeTargetResolution> {
  const trimmed = hostOrUrl.trim();
  let hostname = trimmed;

  if (trimmed.includes("://")) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(`Invalid ${policy.policyLabel} URL`);
    }
    const allowedProtocols = policy.allowedProtocols ?? ["http:", "https:"];
    if (!allowedProtocols.includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash) {
      throw new Error(`Unsafe ${policy.policyLabel} URL`);
    }
    hostname = parsed.hostname;
  }

  hostname = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) throw new Error(`Invalid ${policy.policyLabel} host`);

  const allowHost =
    policy.allowPrivate || isExplicitlyAllowedHost(hostname, policy.allowedPrivateHosts);

  if (!allowHost && isReservedHostname(hostname)) {
    throw new Error(`Private/internal ${policy.policyLabel} endpoints are disabled by deployment policy`);
  }

  const ipFamily = net.isIP(hostname);
  const addresses = ipFamily
    ? [{ address: hostname, family: ipFamily as 4 | 6 }]
    : await dns.lookup(hostname, { all: true, verbatim: true });

  if (!addresses.length) {
    throw new Error(`DNS resolution failed for ${policy.policyLabel} host`);
  }

  if (!allowHost && addresses.some(({ address }) => CrawlerSecurity.isPrivateIP(address))) {
    throw new Error(`Private/internal ${policy.policyLabel} endpoints are disabled by deployment policy`);
  }

  const first = addresses[0];
  return {
    hostname,
    resolvedIp: first.address,
    family: first.family === 6 ? 6 : 4,
  };
}

export type PinnedFetchOptions = RequestInit & {
  timeoutMs?: number;
  maxResponseBytes?: number;
};

/**
 * Perform an outbound HTTP(S) request pinned to the DNS-validated IP address with
 * `redirect: "error"` and bounded timeout/response size. Falls back to `globalThis.fetch`
 * only when a test suite explicitly overrides `globalThis.fetch`.
 */
export async function pinnedFetch(
  targetUrl: string,
  init: PinnedFetchOptions,
  policy: TargetSafetyPolicy,
): Promise<Response> {
  const { resolvedIp, hostname } = await resolveAndAssertSafeTarget(targetUrl, policy);
  const timeoutMs = init.timeoutMs ?? 15_000;
  const maxResponseBytes = init.maxResponseBytes ?? 5 * 1024 * 1024;

  if (globalThis.fetch !== DEFAULT_GLOBAL_FETCH) {
    const signal = init.signal ?? AbortSignal.timeout(timeoutMs);
    return globalThis.fetch(targetUrl, {
      ...init,
      redirect: "error",
      signal,
    });
  }

  const parsed = new URL(targetUrl);
  const transport = parsed.protocol === "https:" ? https : http;
  const headers: Record<string, string> = {};
  if (init.headers) {
    const normalized = new Headers(init.headers);
    normalized.forEach((value, key) => {
      headers[key] = value;
    });
  }
  headers.Host = parsed.host;

  let bodyBuffer: Buffer | undefined;
  if (init.body !== undefined && init.body !== null) {
    if (typeof init.body === "string") {
      bodyBuffer = Buffer.from(init.body, "utf8");
    } else if (init.body instanceof Uint8Array) {
      bodyBuffer = Buffer.from(init.body);
    } else if (init.body instanceof URLSearchParams) {
      bodyBuffer = Buffer.from(init.body.toString(), "utf8");
    } else {
      bodyBuffer = Buffer.from(String(init.body), "utf8");
    }
    if (!headers["content-length"] && !headers["Content-Length"]) {
      headers["Content-Length"] = String(bodyBuffer.byteLength);
    }
  }

  return new Promise<Response>((resolve, reject) => {
    let settled = false;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      init.signal?.removeEventListener("abort", onAbort);
      reject(error instanceof Error ? error : new Error(String(error)));
    };

    const request = transport.request(
      {
        protocol: parsed.protocol,
        hostname: resolvedIp,
        port: parsed.port || undefined,
        path: `${parsed.pathname}${parsed.search}`,
        method: init.method || "GET",
        servername: net.isIP(hostname) ? undefined : hostname,
        headers,
        timeout: timeoutMs,
      },
      (response) => {
        const status = response.statusCode || 500;
        if ([301, 302, 303, 307, 308].includes(status)) {
          response.resume();
          request.destroy();
          fail(new Error(`HTTP redirect blocked by ${policy.policyLabel} SSRF policy`));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        response.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxResponseBytes) {
            request.destroy(new Error(`Response exceeded ${maxResponseBytes} byte limit`));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", fail);
        response.on("end", () => {
          if (settled) return;
          settled = true;
          clearTimeout(deadline);
          init.signal?.removeEventListener("abort", onAbort);
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(response.headers)) {
            if (Array.isArray(value)) {
              for (const item of value) responseHeaders.append(key, item);
            } else if (typeof value === "string") {
              responseHeaders.set(key, value);
            }
          }
          const body = Buffer.concat(chunks);
          resolve(new Response(status === 204 || status === 304 ? null : body, { status, headers: responseHeaders }));
        });
      },
    );

    const onAbort = () => {
      request.destroy(new Error(`${policy.policyLabel} request aborted`));
    };
    if (init.signal) {
      if (init.signal.aborted) {
        onAbort();
        return;
      }
      init.signal.addEventListener("abort", onAbort, { once: true });
    }

    const deadline = setTimeout(() => {
      request.destroy(new Error(`${policy.policyLabel} request timed out`));
    }, timeoutMs);
    deadline.unref?.();

    request.on("timeout", () => request.destroy(new Error(`${policy.policyLabel} socket timed out`)));
    request.on("error", fail);

    if (bodyBuffer) request.write(bodyBuffer);
    request.end();
  });
}
