import type { NextFunction, Request, Response } from "express";

type Labels = Record<string, string | number | boolean>;
const MAX_METRIC_SERIES = 5_000;

const counters = new Map<string, number>();
const gauges = new Map<string, number>();
const durations = new Map<string, { count: number; sum: number }>();
const metricTypes = new Map<string, "counter" | "gauge" | "summary">();

const key = (name: string, labels: Labels = {}) =>
  `${name}{${Object.entries(labels)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}="${String(v).replace(/\\|"|\n|\r/g, "_")}"`)
    .join(",")}}`;

function canInsert<T>(map: Map<string, T>, seriesKey: string): boolean {
  return map.has(seriesKey) || map.size < MAX_METRIC_SERIES;
}

export function normalizedRouteLabel(req: Pick<Request, "route" | "baseUrl" | "path">, statusCode: number): string {
  if (req.route?.path) {
    return `${req.baseUrl || ""}${String(req.route.path)}`;
  }
  if (req.path === "/health" || req.path === "/health/live" || req.path === "/health/ready" || req.path === "/metrics") {
    return req.path;
  }
  if (req.path.startsWith("/api/auth/")) return "/api/auth/*";
  if (req.path.startsWith("/public/")) return "/public/*";
  return statusCode === 404 ? "__unmatched__" : "__other__";
}

export const metrics = {
  increment(name: string, labels?: Labels, value = 1) {
    metricTypes.set(name, "counter");
    const metric = key(name, labels);
    if (!canInsert(counters, metric)) return;
    counters.set(metric, (counters.get(metric) || 0) + value);
  },
  gauge(name: string, value: number, labels?: Labels) {
    metricTypes.set(name, "gauge");
    const metric = key(name, labels);
    if (!canInsert(gauges, metric)) return;
    gauges.set(metric, value);
  },
  observe(name: string, milliseconds: number, labels?: Labels) {
    metricTypes.set(name, "summary");
    const metric = key(name, labels);
    if (!canInsert(durations, metric)) return;
    const current = durations.get(metric) || { count: 0, sum: 0 };
    current.count++;
    current.sum += milliseconds / 1000;
    durations.set(metric, current);
  },
  render() {
    const lines: string[] = [];
    const emittedHeader = new Set<string>();
    const ensureHeader = (name: string, type: "counter" | "gauge" | "summary") => {
      if (emittedHeader.has(name)) return;
      emittedHeader.add(name);
      lines.push(`# HELP ${name} Relvona application metric ${name}.`);
      lines.push(`# TYPE ${name} ${type}`);
    };

    for (const [metric, value] of counters) {
      const name = metric.slice(0, metric.indexOf("{"));
      ensureHeader(name, "counter");
      lines.push(`${metric} ${value}`);
    }
    for (const [metric, value] of gauges) {
      const name = metric.slice(0, metric.indexOf("{"));
      ensureHeader(name, "gauge");
      lines.push(`${metric} ${value}`);
    }
    for (const [metric, value] of durations) {
      const name = metric.slice(0, metric.indexOf("{"));
      ensureHeader(name, "summary");
      lines.push(`${metric}_count ${value.count}`);
      lines.push(`${metric}_sum ${value.sum}`);
    }
    return `${lines.join("\n")}\n`;
  },
  resetForTests() {
    counters.clear();
    gauges.clear();
    durations.clear();
    metricTypes.clear();
  },
};

export function httpMetrics(req: Request, res: Response, next: NextFunction) {
  const startedAt = performance.now();
  res.on("finish", () => {
    const labels = {
      method: req.method,
      route: normalizedRouteLabel(req, res.statusCode),
      status: res.statusCode,
    };
    metrics.increment("supportai_http_requests_total", labels);
    metrics.observe("supportai_http_request_duration_seconds", performance.now() - startedAt, labels);
  });
  next();
}
