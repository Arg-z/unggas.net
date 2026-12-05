# Development and release checks

Use Node.js 22 (production) or 24, npm and PostgreSQL 16. Install locked dependencies with npm ci. Run npm test, npm run test:backup, and npm run test:nginx (requires local nginx). The real database integration test requires UNGGAS_TEST_DATABASE_URL pointing to a local database named unggas_test (or unggas_test_*); the runner uses an isolated schema and removes that schema on exit. Do not supply production credentials.

The price metadata cache expires after 30 seconds, is bounded, and is invalidated after successful in-process price writes. Article visibility is not cached. External writers may take up to the TTL to become visible in the cached metadata. PostgreSQL indexes added at startup may lock writes while building on large existing tables; schedule first migration during a maintenance window or create the same indexes concurrently first.

HTTP metrics and ingestion results are JSON lines in the service journal. HTTP metrics are emitted each minute using route templates, status classes, and latency buckets, without request query strings or credentials. Old sync log rows are removed in batches of 5,000 per day (90-day retention). Export/archive logs before enabling retention if needed.

## Release gate and rollback

CI verifies Node 22/24 and PostgreSQL 16. Before a production release, verify CI, take and validate a database backup, record the previous known-good commit, test the candidate on staging, and preserve the current deployment. Prepare locked dependencies with npm ci in staging before promoting the release. The deploy script runs unit and backup checks with the production runtime before changing services; it does not replace a running release’s dependencies. Run the production-specific smoke test after deploy. If it fails, restore the previous known-good release and dependency lock, restart using the previous service definition, and re-run health checks. Do not automatically restore a database over live data; assess migration compatibility and restoration with the operator. Deployment does not merge branches or automatically deploy on GitHub Actions.

## Local performance benchmark

Run node scripts/benchmark-price-history.cjs with the same local test-database URL. The script creates only temporary tables and compares the existing history index against the additional date/id index over 100,000 synthetic price rows (2 warmups, 11 measured iterations per variant). On the Simular Box PostgreSQL 16 fixture, median database execution time changed from 0.555 ms to 0.226 ms (59.28% lower, 2.46x speedup); both returned 500 rows. The main plan changed from Sort to Index Scan. This is a query-level benchmark, not production latency or throughput.

The real-database integration test also asserts two queries for a normal detail article (previously three) and one query for a warm homepage (previously three). Cache invalidation and article visibility are tested separately.
