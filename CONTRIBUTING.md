# Contributing

Thanks for taking a look at Orca Bot Chat.

## Contact

GitHub Issues are closed for now. For bugs, questions or ideas, use https://mibuki.dev/support.

## Development setup

Node.js `22` or newer is required.

```sh
npm ci
npm test
npm run build
node scripts/check-plugin-tree.mjs
```

- `npm test` runs the unit tests (Vitest). Do not add time limits to tests.
- `npm run build` runs the theme build, TypeScript check and Vite build.
- `node scripts/check-plugin-tree.mjs` checks tracked files for fonts, executables, archives and size. It must report 0 findings.
- To try the app without Orca, run `node bin/orca-bot-chat.mjs --demo`.
- To regenerate the static screens in `docs/images/`, run `node scripts/capture-demo-images.mjs` (needs Google Chrome).
- To regenerate the GIFs in `docs/images/`, run `node scripts/capture-demo-gifs.mjs` (needs Google Chrome and ffmpeg).

## What to keep in mind

- Use the sample names from the demo for examples and tests: `Atlas`, `Nova`, `Scout`, `work-laptop`, `example.ts.net`. Do not add your own bot names, machine names, tailnet domains or home paths.
- Changes to the screens should be checked at 360x780 and 1280 wide widths against the demo data.
- Keep the access gate, loopback-only bind and key handling as they are. See [SECURITY.md](SECURITY.md).
- Keep pull requests focused on one issue. Say what changes for the user.

## Pull requests

- Explain what changes for the user, and how you checked it.
- Update tests when behavior changes.
- AI-assisted contributions are welcome. Say so in the pull request if you used an AI agent.
- By contributing, you agree that your changes are released under the MIT license in [LICENSE](LICENSE).
