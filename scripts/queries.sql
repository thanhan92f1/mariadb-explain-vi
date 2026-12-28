-- Each query is preceded by "-- name: <fixture name>" and ends with ";".

-- name: full_scan
SELECT * FROM customers WHERE note LIKE '%vip%';

-- name: pk_lookup
SELECT * FROM customers WHERE id = 42;

-- name: filesort
SELECT id, total FROM orders WHERE status = 'paid' ORDER BY total DESC LIMIT 10;

-- name: group_temporary
SELECT DATE(created_at) AS day, COUNT(*) AS n FROM customers GROUP BY day ORDER BY n DESC;

-- name: join_no_index
SELECT c.id, i.qty FROM customers c JOIN order_items i ON i.sku = c.email WHERE c.province = 'Huế';

-- name: join_ref
SELECT c.full_name, o.total FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.created_at >= '2026-03-01';

-- name: skewed_ref
-- STRAIGHT_JOIN keeps customers first so orders is read by ref on the skewed key.
SELECT STRAIGHT_JOIN o.id, o.total FROM customers c JOIN orders o ON o.customer_id = c.id WHERE c.email = 'kh1@example.com';

-- name: semi_join
SELECT * FROM customers WHERE id IN (SELECT customer_id FROM orders WHERE total > 990);

-- name: union
SELECT id FROM customers WHERE id < 10 UNION SELECT customer_id FROM orders WHERE id < 10;
