# Orca plugin

`orca-plugin.json` at the repository root declares the **Phone chat** sidebar panel. Orca copies a plugin folder as it is and does not run `npm install` or a build, so the generated files below are committed to the repository:

- `plugin/cli.mjs` — the bundled `bin/orca-bot-chat.mjs` CLI and server
- `plugin/worker.mjs` — the plugin worker that starts and stops the server
- `plugin/panel.html` — the panel page, with its CSS and JS inlined
- `plugin/web/` — the built web app from `dist/`

Their source is in `plugin/src/` (and `server/`, `src/`, `bin/` for the CLI and web app). Regenerate them with `npm run plugin:build`. CI rebuilds and fails when the committed files differ, so do not edit the generated files by hand.
