# Contributing

Bug reports, ideas, and pull requests are welcome. For a larger change, open an issue first so we can agree on the direction before you spend time on it.

## Reporting a bug

Transfers depend a lot on the browser and the network, so include both browsers and their versions, both devices, the file size, and whether the page used `https://` or `http://`.

Report security problems [privately](SECURITY.md), not in an issue.

## Making a change

Set up the project as described in the [README](README.md#development), then check your work:

```bash
gofmt -l .
go vet ./...
go test ./...
cd web
npm run lint
npm run typecheck
npm run e2e
```

- Add a test for behavior you add or fix. The tests in `web/e2e` move real files between two browser pages.
- Interface text lives in `web/src/lib/i18n.ts`. Add it in both Indonesian and English.
- Keep `web/src/transfer` free of React, and keep file contents and names away from the server.
- Avoid new dependencies unless they save a lot of code.

By contributing, you agree that your work is released under the [MIT License](LICENSE).
