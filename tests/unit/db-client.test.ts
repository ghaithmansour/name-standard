import { expect, test } from "vitest";
import { postgresOptions } from "@/server/db/client";

// Supabase's transaction pooler (Supavisor, port 6543) stalls when a client pipelines several
// queries on one connection: a page that runs more queries at once than the pool has connections
// never finishes streaming. Measured against the live database: 12 concurrent queries with the
// driver defaults hang; with one query in flight per connection they complete in about 0.5 s.
test("the Postgres client never pipelines queries and never prepares statements", () => {
  const o = postgresOptions();
  expect(o.max_pipeline).toBe(1);
  expect(o.prepare).toBe(false);
});

test("idle connections are closed before the pooler or a suspended function drops them", () => {
  const o = postgresOptions();
  expect(o.idle_timeout).toBeGreaterThan(0);
  expect(o.idle_timeout).toBeLessThanOrEqual(60);
  expect(o.connect_timeout).toBeLessThanOrEqual(15);
});
