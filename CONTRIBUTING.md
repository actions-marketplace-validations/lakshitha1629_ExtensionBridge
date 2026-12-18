# Contributing

Branch from `dev` and open a pull request back to `dev`. Maintainers merge tested changes into `main` for release. CI checks both branches and pull requests.

## Commit titles

Use a short verb phrase after the prefix. Follow the same format for pull request titles.

- `BUG | Fix missing icons in ZIP files`
- `NEW | Add workflow previews`
- `CHG | Simplify GitHub setup`
- `INT | Initialize the Action`

## Before review

Run `npm ci`, `npm run build` and `npm test`. Add synthetic fixtures for new edge cases and use local provider mocks for publication tests.

Keep real repository paths, OAuth data, publisher details, and account information in your private setup. For security issues, follow [the security policy](SECURITY.md).
