// Aggregate only low-cardinality route templates and status classes, never URL/query/auth/body.
const buckets = [10, 25, 50, 100, 250, 500, 1000, 2500, 10000];
function createMetrics({ clock = Date.now, maxRoutes = 100, write = (entry) => console.log(JSON.stringify(entry)) } = {}) {
  let routes = new Map();
  function record(route, status, duration) {
    const key = route.length <= 160 && (routes.has(route) || routes.size < maxRoutes) ? route : 'other';
    if (!routes.has(key)) routes.set(key, { requests: 0, status: {}, durationMs: 0, maxMs: 0, latency: Array(buckets.length + 1).fill(0) });
    const entry = routes.get(key);
    entry.requests++;
    const group = Math.floor(status / 100) + 'xx';
    entry.status[group] = (entry.status[group] || 0) + 1;
    entry.durationMs += duration;
    entry.maxMs = Math.max(entry.maxMs, duration);
    const i = buckets.findIndex((b) => duration <= b);
    entry.latency[i === -1 ? buckets.length : i]++;
  }
  function middleware(req, res, next) {
    const start = clock();
    res.once('finish', () => {
      const path = req.route?.path;
      const route = Array.isArray(path) ? path.join('|') : typeof path === 'string' ? path : 'unmatched';
      record(route, res.statusCode, Math.max(0, clock() - start));
    });
    next();
  }
  function flush() {
    const report = {
      event: 'http_metrics',
      time: new Date(clock()).toISOString(),
      bucketUpperMs: [...buckets, '+Inf'],
      routes: Object.fromEntries(routes)
    };
    routes = new Map();
    if (Object.keys(report.routes).length) write(report);
    return report;
  }
  function ingestion(source, status, count, durationMs) {
    write({ event: 'ingestion', time: new Date(clock()).toISOString(), source, status, count, durationMs: Math.max(0, durationMs) });
  }
  return { record, middleware, flush, ingestion };
}
const metrics = createMetrics();
async function pruneSyncLogs(db) {
  const result = await db.query(
    "DELETE FROM sync_logs WHERE id IN (SELECT id FROM sync_logs WHERE created_at < now() - interval '90 days' ORDER BY created_at LIMIT 5000)"
  );
  return result.rowCount;
}
module.exports = { createMetrics, metrics, pruneSyncLogs };
