> [English](README.md) | **Tiếng Việt**

# mariadb-explain-vi

[![CI](https://github.com/thanhan92f1/mariadb-explain-vi/actions/workflows/ci.yml/badge.svg)](https://github.com/thanhan92f1/mariadb-explain-vi/actions/workflows/ci.yml)

> Dự án cá nhân độc lập. Không phải sản phẩm chính thức của, và không được
> MariaDB Foundation hay MariaDB plc bảo trợ. MariaDB là nhãn hiệu của MariaDB plc / MariaDB Foundation.

Đọc kết quả **`EXPLAIN FORMAT=JSON`** và **`ANALYZE FORMAT=JSON`** của MariaDB,
vẽ kế hoạch thực thi thành cây và giải thích vấn đề bằng tiếng Việt (mặc định)
hoặc tiếng Anh:

| Mã | Ý nghĩa |
| --- | --- |
| `full_scan` | `type=ALL`: đọc toàn bộ bảng (cảnh báo khi vượt `--min-rows`) |
| `full_index_scan` | `type=index`: đọc toàn bộ chỉ mục |
| `filesort` | phải sắp xếp thêm cho `ORDER BY` / `GROUP BY` |
| `temporary` | dùng bảng tạm (GROUP BY, DISTINCT, UNION, …) |
| `join_buffer` | `block-nl-join` / BKA: nối bảng không có chỉ mục phù hợp |
| `rows_estimate` | ANALYZE: `r_rows` lệch từ 10 lần trở lên so với `rows` ước tính (thống kê cũ) |
| `low_filtered` | chưa tới 10% số dòng đọc ra thoả điều kiện (`filtered` / `r_filtered`) |

Viết bằng TypeScript chế độ strict, **không có thư viện phụ thuộc khi chạy**; có
bản ESM, CommonJS và công cụ dòng lệnh. CI kiểm thử trên kế hoạch thực thi do
máy chủ MariaDB 10.11, 11.4 và 11.8 thật sinh ra.

## Cài đặt

Gói không đăng lên npm registry. Cài file tarball đính kèm trong
[GitHub release](https://github.com/thanhan92f1/mariadb-explain-vi/releases):

```sh
npm install https://github.com/thanhan92f1/mariadb-explain-vi/releases/download/v0.1.0/mariadb-explain-vi-0.1.0.tgz
# hoặc chạy một lần
npx https://github.com/thanhan92f1/mariadb-explain-vi/releases/download/v0.1.0/mariadb-explain-vi-0.1.0.tgz --help
```

Cần Node.js 18 trở lên.

## Dòng lệnh

```sh
# -N -B -r: bỏ tiêu đề, chế độ batch, in nguyên văn (thiếu các cờ này công cụ vẫn đọc được)
mariadb -N -B -r -e "ANALYZE FORMAT=JSON SELECT ..." shop | mariadb-explain-vi
mariadb-explain-vi plan.json
mariadb-explain-vi --format json --fail-on warning plan.json   # dùng trong CI
```

```text
EXPLAIN: chỉ có số liệu ước tính

Truy vấn #1  cost=812.5
└─ Sắp xếp (filesort)  sort_key=c.full_name ⚠ filesort
   └─ Bảng tạm ⚠ temporary
      ├─ Bảng c  type=ALL  rows=2000  filtered=100% ⚠ full_scan
      └─ Join buffer  algorithm=block-nl-join  join_type=BNL  buffer_type=flat  buffer_size=256Kb  attached_condition=i.sku = c.email ⚠ join_buffer
         └─ Bảng i  type=ALL  loops=2000  rows=6000  filtered=100% ⚠ full_scan

Vấn đề:
  [CẢNH BÁO] join_buffer: Nối bảng `i` bằng join buffer (BNL): không có chỉ mục cho điều kiện nối.
      Gợi ý: Tạo chỉ mục trên cột nối của `i` (điều kiện: i.sku = c.email) để chuyển sang tra cứu ref/eq_ref.
  …
```

### Đọc kết quả thế nào?

* `rows` là số dòng **ước tính** mỗi lần lặp; `loops` là số lần bảng được đọc.
  Với `ANALYZE`, `r_rows` và `r_filtered` là số **thực tế**: khi chúng lệch xa
  ước tính, optimizer đang dựa trên thống kê cũ và có thể chọn sai kế hoạch.
* `filtered` thấp nghĩa là đọc nhiều nhưng giữ lại ít: chỉ mục trên cột lọc
  thường giúp ích.
* `filesort` và bảng tạm không phải lúc nào cũng xấu; chúng đáng lo khi số dòng
  phải xử lý lớn.

Tuỳ chọn: `--lang vi|en`, `--format text|json`, `--min-rows N` (mặc định 100),
`--fail-on warning|info`, `--help`, `--version`. Mã thoát: 0 bình thường, 1 có
vấn đề khi dùng `--fail-on`, 2 lỗi tham số hoặc dữ liệu vào.

## Dùng như thư viện

```ts
import { analyze, explain, parsePlan, renderText } from "mariadb-explain-vi";

const plan = parsePlan(chuoiJsonHoacObject); // EXPLAIN hoặc ANALYZE FORMAT=JSON
const issues = analyze(plan, { lang: "vi", minRows: 100 });
console.log(renderText(plan, issues, "vi"));

console.log(explain(chuoiJson)); // phân tích + vẽ cây trong một lệnh
```

`require("mariadb-explain-vi")` cũng dùng được.

## Dữ liệu mẫu từ máy chủ thật

Thư mục `fixtures/` chứa kết quả EXPLAIN và ANALYZE của các truy vấn trong
[`scripts/queries.sql`](scripts/queries.sql) trên dữ liệu của
[`scripts/seed.sql`](scripts/seed.sql), do MariaDB 11.4 sinh ra trong CI (job
`fixtures`, artifact `fixtures-mariadb-11.4`) rồi được commit vào repo. Sinh lại
trên máy:

```sh
mariadb -u root < scripts/seed.sql
MARIADB_CMD='mariadb -u root' node scripts/gen-fixtures.mjs fixtures
npm test
```

## Phát triển

```sh
npm ci
npm run typecheck && npm test && npm run build
```

## Giấy phép

[MIT](LICENSE)
