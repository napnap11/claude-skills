# PostgreSQL Index Patterns — Extended Reference

## Column order in composite indexes

The rule: **equality columns first, then range columns, then ORDER BY columns**.

```sql
-- Query: WHERE user_id = $1 AND status = $2 AND created_at > $3 ORDER BY created_at
-- Right index:
CREATE INDEX ON orders(user_id, status, created_at);
--                     ^eq       ^eq      ^range/sort

-- Wrong — leading with the range column blocks the columns after it:
CREATE INDEX ON orders(created_at, user_id, status);  -- ❌
```

---

## Partial indexes

Index only the rows you actually query. The index stays smaller, faster, and cheaper to maintain.

```sql
-- Index just the pending orders (say ~5% of the table)
CREATE INDEX CONCURRENTLY idx_orders_pending_created
ON orders(created_at)
WHERE status = 'pending';

-- Index only the rows that aren't soft-deleted
CREATE INDEX CONCURRENTLY idx_users_active_email
ON users(email)
WHERE deleted_at IS NULL;

-- Index a nullable column while skipping the NULLs
CREATE INDEX CONCURRENTLY idx_users_phone
ON users(phone)
WHERE phone IS NOT NULL;
```

The query has to repeat the WHERE condition for the planner to use the partial index:
```sql
-- ✅ Uses it
SELECT * FROM orders WHERE status = 'pending' AND created_at > NOW() - INTERVAL '1 day';

-- ❌ Won't use it (status is absent from the WHERE)
SELECT * FROM orders WHERE created_at > NOW() - INTERVAL '1 day';
```

---

## Expression indexes

Index the output of a function or expression instead of the raw column.

```sql
-- Case-insensitive email lookup
CREATE INDEX CONCURRENTLY idx_users_lower_email ON users(lower(email));
-- The query has to use the same expression:
SELECT * FROM users WHERE lower(email) = lower($1);

-- Year pulled out of a timestamp
CREATE INDEX CONCURRENTLY idx_orders_year ON orders(EXTRACT(year FROM created_at));

-- A computed value
CREATE INDEX CONCURRENTLY idx_products_discounted
ON products((price * (1 - discount_pct)));
```

---

## Covering indexes (INCLUDE)

Tack non-filtering columns onto the index so the query never has to touch the heap (an Index Only Scan).

```sql
-- Query: SELECT id, total_amount FROM orders WHERE user_id = $1
-- Without INCLUDE: an Index Scan still hits the heap for total_amount.
-- With INCLUDE: an Index Only Scan — the table is never read.
CREATE INDEX CONCURRENTLY idx_orders_user_covering
ON orders(user_id)
INCLUDE (total_amount, status, created_at);
```

Use it when the query is hot and the included columns are wide enough that skipping the heap fetch
saves real I/O. Avoid it when the index balloons in size — keep an eye on `pg_relation_size`.

---

## GIN indexes (JSONB, arrays, full-text)

```sql
-- JSONB: index the whole document for containment queries
CREATE INDEX CONCURRENTLY idx_events_data_gin ON events USING GIN(data);
-- Query with @> :
SELECT * FROM events WHERE data @> '{"type": "click", "page": "home"}';

-- JSONB: index one key path (smaller and faster for that single key)
CREATE INDEX CONCURRENTLY idx_events_type
ON events((data->>'type'));
-- Query:
SELECT * FROM events WHERE data->>'type' = 'click';

-- Array containment
CREATE INDEX CONCURRENTLY idx_posts_tags ON posts USING GIN(tags);
SELECT * FROM posts WHERE tags @> ARRAY['postgresql', 'performance'];

-- Full-text search
CREATE INDEX CONCURRENTLY idx_articles_fts
ON articles USING GIN(to_tsvector('english', title || ' ' || body));
SELECT * FROM articles
WHERE to_tsvector('english', title || ' ' || body) @@ to_tsquery('postgresql & performance');
```

---

## GiST indexes (geometric, range types, PostGIS)

```sql
-- Overlap queries on range types
CREATE INDEX CONCURRENTLY idx_bookings_range ON bookings USING GiST(during);
SELECT * FROM bookings WHERE during && '[2024-01-01, 2024-01-07)'::daterange;

-- IP range containment
CREATE INDEX CONCURRENTLY idx_network_cidr ON network_blocks USING GiST(cidr inet_ops);
```

---

## BRIN indexes (large append-only tables)

Tiny on disk. Only pays off when physical storage order lines up with the range you query.

```sql
-- Time-series / log tables where rows land in time order
CREATE INDEX CONCURRENTLY idx_logs_created_brin
ON logs USING BRIN(created_at);
-- Measured in pages rather than gigabytes, but it only works well when
-- created_at tracks the heap's physical insertion order.
```

Reach for BRIN when the table is huge (100M+ rows), append-only, and you range-scan an ordered column.
Otherwise stick with B-tree.

---

## Index maintenance

```sql
-- Index size next to table size
SELECT
  relname AS table,
  indexrelname AS index,
  pg_size_pretty(pg_relation_size(i.indexrelid)) AS index_size,
  pg_size_pretty(pg_relation_size(i.indrelid)) AS table_size,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes i
JOIN pg_index x ON i.indexrelid = x.indexrelid
WHERE i.schemaname = 'public'
ORDER BY pg_relation_size(i.indexrelid) DESC;

-- Unused indexes (review after a week or more of real traffic)
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY pg_relation_size(indexrelid) DESC;

-- Index bloat check (north of 30% bloat is worth a REINDEX CONCURRENTLY)
SELECT
  indexrelname,
  pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
  idx_scan
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY pg_relation_size(indexrelid) DESC;

-- Rebuild a bloated index without locking
REINDEX INDEX CONCURRENTLY idx_orders_user_id;
```

---

## Common anti-patterns

### Too many indexes
Each one taxes every INSERT/UPDATE/DELETE. Audit regularly and drop the ones nobody uses.

### A lone index on a low-cardinality column
```sql
-- ❌ status has three values — the planner usually walks right past this.
CREATE INDEX ON orders(status);

-- ✅ Pair it with a high-cardinality column, or make it partial.
CREATE INDEX ON orders(user_id, status);
CREATE INDEX ON orders(created_at) WHERE status = 'pending';
```

### Redundant indexes
```sql
-- With (user_id, status) in place, you do NOT also need a standalone (user_id).
-- The composite already serves prefix lookups on user_id.
-- The one exception: a covering index on user_id alone that adds INCLUDE columns.
```

### An expression index that doesn't match the query
```sql
CREATE INDEX ON users(lower(email));
-- ❌ Won't use the index:
WHERE email = 'User@Example.com'
-- ✅ Will use it:
WHERE lower(email) = lower('User@Example.com')
```

### Unindexed foreign keys
PostgreSQL does NOT create an index on a FK column automatically (MySQL does).
Index the referencing column yourself:
```sql
ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id);
-- No index on orders.user_id is created by that statement.
CREATE INDEX CONCURRENTLY idx_orders_user_id ON orders(user_id);  -- add it manually
```
