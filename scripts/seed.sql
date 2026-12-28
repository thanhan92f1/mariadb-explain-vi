-- Demo data for fixture generation (needs the SEQUENCE engine, built into MariaDB).
DROP DATABASE IF EXISTS explain_demo;
CREATE DATABASE explain_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE explain_demo;

CREATE TABLE customers (
  id INT UNSIGNED NOT NULL PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  province VARCHAR(40) NOT NULL,
  note VARCHAR(200) NULL,
  created_at DATETIME NOT NULL,
  KEY idx_province (province)
) ENGINE=InnoDB;

INSERT INTO customers
SELECT seq,
       CONCAT('kh', seq, '@example.com'),
       CONCAT('Khách hàng ', seq),
       ELT(1 + seq % 5, 'Hà Nội', 'TP Hồ Chí Minh', 'Đà Nẵng', 'Cần Thơ', 'Huế'),
       IF(seq % 50 = 0, 'khách vip', NULL),
       '2026-01-01' + INTERVAL seq MINUTE
FROM seq_1_to_2000;

-- Skewed: customer 1 owns half of all orders, so the per-key estimate is far off for it.
CREATE TABLE orders (
  id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL,
  total DECIMAL(12, 2) NOT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_customer (customer_id)
) ENGINE=InnoDB;

INSERT INTO orders
SELECT seq,
       IF(seq <= 10000, 1, 2 + seq % 1999),
       ELT(1 + seq % 4, 'new', 'paid', 'shipped', 'cancelled'),
       (seq * 37 % 100000) / 100,
       '2026-01-01' + INTERVAL seq * 7 MINUTE
FROM seq_1_to_20000;

-- No index on sku: joins on it need a join buffer.
CREATE TABLE order_items (
  order_id BIGINT UNSIGNED NOT NULL,
  sku VARCHAR(100) NOT NULL,
  qty INT NOT NULL
) ENGINE=InnoDB;

INSERT INTO order_items
SELECT 1 + seq % 20000, CONCAT('kh', 1 + seq % 3000, '@example.com'), 1 + seq % 3
FROM seq_1_to_6000;

ANALYZE TABLE customers, orders, order_items;
