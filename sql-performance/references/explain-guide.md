# Reading EXPLAIN ANALYZE — Deep Reference

## Always ask for this exact form

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT ...;
```

- `ANALYZE` — runs the query for real, so you get true row counts and timing.
- `BUFFERS` — separates cache hits from disk reads.
- Skip `ANALYZE` and you're looking at the planner's *guess*, which is often the thing that's wrong.

⚠️ Because `EXPLAIN ANALYZE` actually executes, any `INSERT`/`UPDATE`/`DELETE` should run inside a
transaction you roll back:
```sql
BEGIN;
EXPLAIN ANALYZE DELETE FROM orders WHERE status = 'cancelled';
ROLLBACK;
```

---

## What a single node tells you

```
-> Index Scan using idx_orders_user_id on orders  (cost=0.43..8.45 rows=1 width=128)
                                                          (actual time=0.021..0.023 rows=1 loops=1)
   Index Cond: (user_id = 42)
   Buffers: shared hit=3
```

| Field | What it means |
|---|---|
| `cost=0.43..8.45` | Estimated startup cost .. total cost, in planner units (not milliseconds) |
| `rows=1` | The planner's guess at output rows |
| `width=128` | Estimated average row width in bytes |
| `actual time=0.021..0.023` | Real first-row .. last-row time, in ms |
| `actual rows=1` | Rows the node actually returned |
| `loops=1` | How many times the node ran (a nested-loop inner runs N times) |
| `Buffers: shared hit=3` | Pages found in cache — fast |
| `Buffers: shared read=12` | Pages pulled from disk — slow |

**Real cost of a node = `actual time` × `loops`.** A node showing `time=5ms loops=1000` is burning 5 seconds.

---

## Estimate vs. reality

This is the single most useful diagnostic: line up `rows=` (estimate) against `actual rows=`.

| Ratio | What it tells you |
|---|---|
| Within 2–3x | Healthy. The planner's stats are accurate. |
| 10–100x off | Stale statistics — run `ANALYZE table`. |
| 1000x+ off | A serious stats problem. Consider `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 500` for a high-cardinality column, or multi-column stats via `CREATE STATISTICS`. |

```sql
-- When was this table last analyzed?
SELECT relname, last_analyze, last_autoanalyze, n_live_tup, n_dead_tup
FROM pg_stat_user_tables
WHERE relname = 'your_table';
```

---

## Node types

### Scan nodes

| Node | Shows up when | Speed |
|---|---|---|
| `Seq Scan` | No usable index, or the table is tiny | ❌ Slow on large tables |
| `Index Scan` | Index exists, query is selective | ✅ Usually fast |
| `Index Only Scan` | Every needed column lives in the index | ✅✅ Fastest — no heap fetch |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | Medium selectivity, or several indexes combined | 🟡 Acceptable |
| `TID Scan` | `WHERE ctid = ...` | Rare |

**Why would Postgres pick a Seq Scan over an Index Scan?**
- The table is small (under ~1000 rows) — scanning it whole is just faster.
- The query returns a large slice (roughly > 5–15% of rows) — the index isn't worth the overhead.
- `random_page_cost` is misconfigured (the default 4.0 is too high for SSDs; 1.1 fits better).
- Stats are stale and the planner is underestimating selectivity.

```sql
-- On SSDs, tell the planner random access is cheap:
SET random_page_cost = 1.1;
-- Or make it permanent in postgresql.conf.
```

---

### Join nodes

| Node | Best when | Watch for |
|---|---|---|
| `Nested Loop` | Small outer side, indexed inner side | A large `loops=N` on the inner can be brutal |
| `Hash Join` | Mid-sized tables, equality joins | The hash build spills to disk if `work_mem` is too small |
| `Merge Join` | Inputs already sorted | Needs a sort; great when both sides are indexed |

**A nested loop hammering the inner side:**
```
-> Nested Loop  (actual rows=50000 loops=1)
   -> Seq Scan on users  (actual rows=50000 loops=1)
   -> Index Scan on orders  (actual rows=1 loops=50000)
                                              ^^^^^^^^ inner runs 50k times
```
Fix: index the join column on `orders`.

**A hash join spilling to disk:**
```
-> Hash  (actual rows=100000 loops=1)
         Batches: 8  Memory Usage: 4096kB
         ^^^^^^^ more than one batch means it spilled
```
Fix: `SET work_mem = '64MB';` for the session, or raise it globally.

---

### Sort nodes

```
-> Sort  (cost=15234.56..15484.56 rows=100000 width=64)
         Sort Key: created_at DESC
         Sort Method: external merge  Disk: 8192kB
                      ^^^^^^^^^^^^^^ spilled to disk — bad
```

| Sort Method | What it means |
|---|---|
| `quicksort` | Done in memory ✅ |
| `top-N heapsort` | In memory, a LIMIT query ✅ |
| `external merge` | Spilled to disk ❌ — raise `work_mem` |

**Skip the sort altogether** by indexing in the ORDER BY direction:
```sql
CREATE INDEX ON orders(created_at DESC);
```

---

### Aggregate nodes

| Node | When it appears |
|---|---|
| `HashAggregate` | GROUP BY over high-cardinality keys |
| `GroupAggregate` | Pre-sorted input — cheaper if a supporting index exists |
| `Partial/Finalize Aggregate` | Aggregation under a parallel plan |

---

## Reading BUFFERS

```
Buffers: shared hit=1024 read=8192 dirtied=0 written=0
```

| Field | Meaning |
|---|---|
| `hit` | Pages served from shared_buffers (RAM) — fast |
| `read` | Pages from disk or OS cache — slow |
| `dirtied` | Pages modified |
| `written` | Pages flushed to disk |

A high `read` next to a low `hit` means your working set doesn't fit in `shared_buffers`. Either the
data is cold (normal on a first run) or `shared_buffers` is undersized — the 128MB default is almost
always too low; 25% of system RAM is the usual starting point.

---

## Parallel plans

```
-> Gather  (actual rows=100000 loops=1)
     Workers Planned: 4
     Workers Launched: 4
   -> Parallel Seq Scan on big_table
```

Parallel plans are usually a good sign — the planner is spreading work across cores. If parallelism
won't engage on a big Seq Scan:
```sql
-- Check these knobs
SHOW max_parallel_workers_per_gather;  -- default 2; bump it for analytics
SHOW parallel_setup_cost;              -- a high value discourages going parallel
```

---

## CTEs differ by version

| Version | Default CTE behavior |
|---|---|
| < PG 12 | Always materialized — an optimization barrier |
| PG 12+ | Inlined by default unless the CTE has side effects |

**Force inlining (PG 12+):**
```sql
WITH data AS NOT MATERIALIZED (
  SELECT ...
)
SELECT * FROM data WHERE ...;
```

**Force materialization (cache an expensive CTE reused several times):**
```sql
WITH data AS MATERIALIZED (
  SELECT expensive_computation()
)
SELECT * FROM data d1 JOIN data d2 ON ...;
```
