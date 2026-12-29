import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { context, trace } from "@opentelemetry/api";
import type { NextFunction, Request, Response } from "express";
import { hasDatabaseTenantContext, setDatabaseTenant, tenantContextMiddleware, withDatabaseTenantContext } from "../db/tenantContext.js";
import { OutputSanitizer } from "../services/outputSanitizer.js";

type LogContext = { requestId?: string; organizationId?: string; conversationId?: string; jobId?: string };
const storage = new AsyncLocalStorage<LogContext>();

const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|api[-_]?key|authorization|cookie|private[-_]?key|credential|magic[-_]?link|connection[-_]?string|database[-_]?url|bind[-_]?password)/i;
const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

export function sanitizeLogValue(value: unknown, key?: string, depth = 0): unknown {
  if (key && SENSITIVE_KEY_PATTERN.test(key) && value !== null && value !== undefined && typeof value !== "boolean") {
    return "[REDACTED]";
  }
  if (value === null || value === undefined || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return OutputSanitizer.redactPIIAndSecrets(value).slice(0, 1000);
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: OutputSanitizer.redactPIIAndSecrets(value.message || value.name).slice(0, 500),
    };
  }
  if (depth >= 4) return "[truncated]";
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeLogValue(item, undefined, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [entryKey, entryVal] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      out[entryKey] = sanitizeLogValue(entryVal, entryKey, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 200);
}

function emit(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}) {
  const active = storage.getStore() || {};
  const span = trace.getSpan(context.active());
  const spanContext = span?.spanContext();
  const safeFields = sanitizeLogValue(fields) as Record<string, unknown>;
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    service: process.env.OTEL_SERVICE_NAME || "ai-customer-support",
    traceId: spanContext?.traceId,
    spanId: spanContext?.spanId,
    ...active,
    ...safeFields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields),
};

export function withLogContext<T>(values: LogContext, work: () => T): T {
  const run = () => storage.run({ ...(storage.getStore() || {}), ...values }, work);
  return hasDatabaseTenantContext() ? run() : withDatabaseTenantContext(run);
}

export function setLogContext(values: LogContext) {
  Object.assign(storage.getStore() || {}, values);
  if (values.organizationId) setDatabaseTenant(values.organizationId);
}

export function resolveRequestId(headerValue: unknown): string {
  if (typeof headerValue === "string") {
    const trimmed = headerValue.trim();
    if (VALID_REQUEST_ID.test(trimmed)) return trimmed;
  }
  return randomUUID();
}

export function requestLogging(req: Request, res: Response, next: NextFunction) {
  const requestId = resolveRequestId(req.headers["x-request-id"]);
  res.setHeader("X-Request-Id", requestId);
  const startedAt = performance.now();
  tenantContextMiddleware(req, res, () => withLogContext({ requestId }, () => {
    res.on("finish", () => {
      const routeLabel = req.route?.path ? `${req.baseUrl || ""}${req.route.path}` : req.path;
      logger.info("http.request.completed", {
        method: req.method,
        path: routeLabel,
        statusCode: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      });
    });
    next();
  }));
}
