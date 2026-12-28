# Contributing

Thanks for your interest in improving mariadb-explain-vi!

* Open an issue first for larger changes.
* Keep the library free of runtime dependencies.
* New rules need unit tests (`test/plans.ts` holds hand-written plans) and,
  when possible, a query in `scripts/queries.sql` so CI checks the rule on real
  server output (`test/fixtures.test.ts`).
* Run `npm run typecheck && npm test` before opening a pull request.
* Keep Vietnamese and English texts in sync (`src/messages.ts`, `README*.md`).
* Update `CHANGELOG.md` under `[Unreleased]` for user-visible changes.
