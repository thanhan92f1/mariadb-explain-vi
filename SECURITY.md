# Security policy

## Supported versions

Only the latest released version receives fixes.

## Reporting a vulnerability

Please do **not** open a public issue for security problems. Report them
privately through GitHub's
[private vulnerability reporting](https://github.com/thanhan92f1/mariadb-explain-vi/security/advisories/new)
("Security" tab, "Report a vulnerability"). You can expect an initial answer
within a week.

mariadb-explain-vi only reads plan documents and never connects to a
database. A crafted plan that makes the parser hang, crash or exhaust memory is
considered a security issue.
