import type { IssueId, Lang } from "./types.js";

export interface IssueFacts {
  table?: string;
  rows?: number;
  rRows?: number;
  filtered?: number;
  ratio?: number;
  noIndex?: boolean;
  condition?: string;
  sortKey?: string;
  joinType?: string;
}

type Text = { message: string; hint: string };

const pct = (v: number | undefined): string => (v === undefined ? "?" : v.toFixed(v < 1 ? 2 : 0));

const n = (v: number | undefined): string =>
  v === undefined ? "?" : Math.round(v).toLocaleString("en-US");

const VI: Record<IssueId, (f: IssueFacts) => Text> = {
  full_scan: (f) => ({
    message: `Quét toàn bộ bảng \`${f.table}\` (type=ALL, ước tính ${n(f.rows)} dòng${f.rRows !== undefined ? `, thực tế ${n(f.rRows)}` : ""}).`,
    hint: f.noIndex
      ? "Không có chỉ mục nào dùng được cho điều kiện lọc/nối. Cân nhắc tạo chỉ mục trên các cột trong WHERE/ON."
      : "Có chỉ mục khả dụng nhưng optimizer không chọn (điều kiện kém chọn lọc hoặc thống kê cũ). Kiểm tra lại điều kiện và chạy ANALYZE TABLE.",
  }),
  full_index_scan: (f) => ({
    message: `Quét toàn bộ chỉ mục của \`${f.table}\` (type=index, ${n(f.rows)} dòng).`,
    hint: "Đọc hết chỉ mục thay vì tra cứu. Thường gặp khi ORDER BY/GROUP BY theo chỉ mục nhưng không có điều kiện lọc phù hợp.",
  }),
  filesort: (f) => ({
    message: `Phải sắp xếp thêm (filesort)${f.sortKey ? ` theo ${f.sortKey}` : ""}.`,
    hint: "Thêm chỉ mục có thứ tự cột khớp ORDER BY (sau các cột so sánh bằng trong WHERE) để đọc theo thứ tự sẵn có, hoặc giảm số dòng cần sắp xếp.",
  }),
  temporary: () => ({
    message: "Dùng bảng tạm (temporary table) cho GROUP BY/DISTINCT/UNION hoặc sắp xếp.",
    hint: "Bảng tạm lớn sẽ ghi ra đĩa. Cân nhắc chỉ mục khớp GROUP BY, bớt cột/dòng, hoặc tăng tmp_table_size/max_heap_table_size khi thật cần.",
  }),
  join_buffer: (f) => ({
    message: `Nối bảng \`${f.table}\` bằng join buffer (${f.joinType ?? "BNL"}): không có chỉ mục cho điều kiện nối.`,
    hint: `Tạo chỉ mục trên cột nối của \`${f.table}\`${f.condition ? ` (điều kiện: ${f.condition})` : ""} để chuyển sang tra cứu ref/eq_ref.`,
  }),
  rows_estimate: (f) => ({
    message: `Ước tính số dòng của \`${f.table}\` lệch nhiều so với thực tế: rows=${n(f.rows)}, r_rows=${n(f.rRows)} (gấp ${f.ratio === undefined ? "?" : f.ratio.toFixed(1)} lần).`,
    hint: "Thống kê có thể đã cũ hoặc thiếu histogram. Chạy ANALYZE TABLE ... PERSISTENT FOR ALL để optimizer chọn kế hoạch tốt hơn.",
  }),
  low_filtered: (f) => ({
    message: `Chỉ giữ lại ${pct(f.filtered)}% số dòng đọc từ \`${f.table}\` (${n(f.rows)} dòng).`,
    hint: "Phần lớn dòng đọc ra bị loại bởi điều kiện. Chỉ mục trên các cột của điều kiện lọc sẽ giảm số dòng phải đọc.",
  }),
};

const EN: Record<IssueId, (f: IssueFacts) => Text> = {
  full_scan: (f) => ({
    message: `Full table scan of \`${f.table}\` (type=ALL, ${n(f.rows)} rows estimated${f.rRows !== undefined ? `, ${n(f.rRows)} actual` : ""}).`,
    hint: f.noIndex
      ? "No index can be used for the filter or join condition. Consider an index on the columns in WHERE/ON."
      : "An index exists but the optimizer did not use it (unselective condition or stale statistics). Review the condition and run ANALYZE TABLE.",
  }),
  full_index_scan: (f) => ({
    message: `Full index scan of \`${f.table}\` (type=index, ${n(f.rows)} rows).`,
    hint: "The whole index is read instead of a lookup. Typical for ORDER BY/GROUP BY on an index without a matching filter.",
  }),
  filesort: (f) => ({
    message: `Extra sort step (filesort)${f.sortKey ? ` on ${f.sortKey}` : ""}.`,
    hint: "Add an index whose column order matches ORDER BY (after the equality columns of WHERE) to read rows already sorted, or sort fewer rows.",
  }),
  temporary: () => ({
    message: "Uses a temporary table for GROUP BY/DISTINCT/UNION or sorting.",
    hint: "Large temporary tables spill to disk. Consider an index matching GROUP BY, fewer columns/rows, or larger tmp_table_size/max_heap_table_size if really needed.",
  }),
  join_buffer: (f) => ({
    message: `\`${f.table}\` is joined through a join buffer (${f.joinType ?? "BNL"}): no index for the join condition.`,
    hint: `Index the join column(s) of \`${f.table}\`${f.condition ? ` (condition: ${f.condition})` : ""} to get ref/eq_ref lookups.`,
  }),
  rows_estimate: (f) => ({
    message: `Row estimate for \`${f.table}\` is far from reality: rows=${n(f.rows)}, r_rows=${n(f.rRows)} (${f.ratio === undefined ? "?" : f.ratio.toFixed(1)}x off).`,
    hint: "Statistics are probably stale or histograms are missing. Run ANALYZE TABLE ... PERSISTENT FOR ALL so the optimizer can choose a better plan.",
  }),
  low_filtered: (f) => ({
    message: `Only ${pct(f.filtered)}% of the rows read from \`${f.table}\` are kept (${n(f.rows)} rows).`,
    hint: "Most rows are discarded by the condition. An index on the filtered columns reduces the rows read.",
  }),
};

export function text(lang: Lang, id: IssueId, facts: IssueFacts): Text {
  return (lang === "en" ? EN : VI)[id](facts);
}

const LABELS: Record<Lang, Record<string, string>> = {
  vi: {
    query: "Truy vấn",
    table: "Bảng",
    join_buffer: "Join buffer",
    filesort: "Sắp xếp (filesort)",
    temporary: "Bảng tạm",
    union: "UNION",
    materialized: "Vật chất hoá (materialized)",
    duplicates_removal: "Loại trùng (semi-join)",
    analyzed: "ANALYZE: có số liệu thực tế (r_*)",
    estimated: "EXPLAIN: chỉ có số liệu ước tính",
    issues: "Vấn đề",
    none: "Không phát hiện vấn đề đáng kể.",
    warning: "CẢNH BÁO",
    info: "LƯU Ý",
    hint: "Gợi ý",
  },
  en: {
    query: "Query",
    table: "Table",
    join_buffer: "Join buffer",
    filesort: "Sort (filesort)",
    temporary: "Temporary table",
    union: "UNION",
    materialized: "Materialized",
    duplicates_removal: "Duplicates removal (semi-join)",
    analyzed: "ANALYZE: actual numbers (r_*) available",
    estimated: "EXPLAIN: estimates only",
    issues: "Issues",
    none: "No significant issues found.",
    warning: "WARNING",
    info: "NOTE",
    hint: "Hint",
  },
};

export function label(lang: Lang, key: string): string {
  return LABELS[lang][key] ?? key;
}
