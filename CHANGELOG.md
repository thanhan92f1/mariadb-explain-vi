# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-29

### Added

- Parser for MariaDB `EXPLAIN FORMAT=JSON` and `ANALYZE FORMAT=JSON` (plain
  JSON, client output with header, batch-escaped output).
- Plan tree: query blocks, tables, join buffers, filesort, temporary tables,
  unions, materialization, semi-join duplicates removal.
- Issues with Vietnamese/English explanations: `full_scan`, `full_index_scan`,
  `filesort`, `temporary`, `join_buffer`, `rows_estimate`, `low_filtered`.
- Text and JSON reports, CLI with `--fail-on` for CI.
- ESM + CommonJS builds, zero runtime dependencies.
- Fixtures generated from MariaDB 11.4 by `scripts/gen-fixtures.mjs`.

[Unreleased]: https://github.com/thanhan92f1/mariadb-explain-vi/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/thanhan92f1/mariadb-explain-vi/releases/tag/v0.1.0
