# Orca Bot Chat

An unofficial chat app for your [Orca](https://orca.dev) bots, made for your phone.

English | [Japanese](README.ja.md)

<img src="plugin/web/icon-512.png" width="88" alt="Orca Bot Chat icon">

<img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/answer.gif" width="320" alt="Answering two questions from the Needs You list, one tap each, until the list shrinks">

Talk to every bot in one place. When a bot is stuck on a question, answer it with one tap.

I use Orca's bots every day, and they're great. I wanted a quicker way to keep up with them from my phone. Orca Bot Chat puts every bot's chats in one place, and every open question from every bot in one list, so you can answer them in a row.

Orca Mobile already has bot chats, a Needs you list, notifications and usage, and it does more than this app. The difference is that Orca Mobile shows one Needs you row per bot. Orca Bot Chat lists every open question from every bot in one list, so you can answer them in a row without opening each bot.

- **Chats**: chats grouped by bot, including sub-chats; an unread NEW divider between read and new messages; image and file attachments; voice input; Vim-style keyboard shortcuts on a computer.
- **Needs you in one list**: every open question from every bot; one-tap option reply, free-text reply, or Later; Web Push notifications; swipe between bot tabs; iPad split view.
- **Usage**: multi-provider quota, a 28-day spend heatmap, and a switch to include or exclude each provider from the total.
- **Self-hosted**: runs on 127.0.0.1 behind Tailscale Serve and accepts only your Tailscale login from devices you approve; connects to a paired Orca host over E2EE WebSocket; English / Japanese. MIT.

Unofficial. Not affiliated with or endorsed by the Orca team.

## Screens

<p>
  <img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/chats.gif" width="300" alt="Opening a chat, sending a short message, and watching the reply arrive">
  <img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/usage.gif" width="300" alt="Scrolling from the 28-day spend table to the provider cards and toggling Include in total so the total changes">
</p>

![iPad split view: questions from several bots on the left, the selected question and its reply buttons on the right](docs/images/needs-you-split-1270x760.png)

## Try the demo

```sh
git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat
node orca-bot-chat --demo
```

Open the URL the command prints (by default <http://127.0.0.1:19700/>). If port 19700 is in use, run `node orca-bot-chat --demo --port 19701` and open the URL it prints. The demo runs three sample bots (Atlas, Nova, Scout) in memory. It does not connect to Orca and writes nothing to disk.

Not on npm. If you find a package with this name there, it isn't this project.

The command prints English messages; the URL follows `Open:`. The app opens in English regardless of your browser language. Switch to Japanese in Settings (gear icon) → Language, or add `?lang=ja` to the URL.

1. On **Needs You**, open a question and tap an option, or type a reply.
2. On **Chats**, open Scout and see the NEW divider above Scout's unread reply. Tap the **3 tool steps** row to open its steps.
3. On **Usage**, tap a day in the 28-day heatmap and switch providers in or out of the total.
4. On a computer, press `?` for the keyboard shortcuts.

## Connect to your Orca

In Orca's **Settings → Plugins**, this plugin is listed as **Bot Chat for Orca**; names starting with Orca are reserved for official plugins.

1. With Orca open, run this once in the folder where you ran the commands above (the folder that contains `orca-bot-chat`, not inside it):

   ```sh
   node orca-bot-chat pair
   ```

   It asks your running Orca for a pairing and saves it so Orca Bot Chat can reach your Orca. If Orca Bot Chat is already running, reload its page after this.
2. Start the server:

   ```sh
   node orca-bot-chat
   ```

   It listens on `127.0.0.1:19900` only. If port 19900 is in use, run `node orca-bot-chat --port 19901` and open the URL it prints. To update, run `git -C orca-bot-chat pull`.
3. To open it from your phone, put Tailscale Serve in front:

   ```sh
   tailscale serve --bg --https=9900 http://127.0.0.1:19900
   ```

   If you started Orca Bot Chat on another port, use that port instead of 19900 above. Then open `https://<your-tailnet-host>:9900` on your phone and add it to your Home Screen. On iPhone and iPad, push notifications only work from the Home Screen app.
4. Copy `access.example.json` (from `orca-bot-chat/deploy/access.example.json` in the cloned repo) to `~/.config/orca-bot-chat/access.json` and list your computers' Tailscale device names in `computers`. iPhones and Android phones are allowed unless they are in `blocked`. Without a valid file, Tailscale requests are refused. `127.0.0.1` still works.

## What you need

- Node.js `22` or newer
- Orca `1.4.313` and a pairing to at least one Orca host
- Tailscale, so you can reach it from your phone
- On iPhone or iPad, add the app to your Home Screen to turn on push notifications
- Run: `node orca-bot-chat` · config folder: `~/.config/orca-bot-chat`

Limits:

- Uses Orca's internal RPC and checks the `bot-items.sqlite` schema version (`8`). An Orca update can break it.
- The usage view reads API keys from other tools' config files and sends each key only to that provider's usage API. See [What it reads, and where it sends it](#what-it-reads-and-where-it-sends-it). No analytics.
- Built with AI coding agents (Gemini, DeepSeek and Claude).
- Contact: https://mibuki.dev/support. GitHub Issues are closed for now.

## What it reads, and where it sends it

The usage view reads API keys from other tools' config files and sends each key only to that provider's usage API. Keys and emails are stripped before the response reaches the browser.

State files live in the state folder. `orca-bot-chat` uses `~/.local/state/orca-bot-chat`. Set `ORCA_BOT_CHAT_STATE` to use another folder. To override a provider's plan name or `creditsLimitUsd` when its API does not return them, set `plans` in `~/.config/orca-bot-chat/usage.json`. To attribute Claude Code usage whose model name is shared by several companies, map recorded `requestedModel` names to provider names under `modelCompanies` in the same file (for example `{"deepseek-v4.1-flash-1214": "OpenKodo"}`).

To show another computer's Oh My Pi Pass card, run this there every 5 minutes (only numbers and the device label are sent, and the receiver keeps them in memory):
    node cli.mjs usage push --to <screen URL> --label <device name>
    */5 * * * * node /path/to/cli.mjs usage push --to <screen URL> --label <device name>

| What it reads | What for | Where it goes |
|---|---|---|
| `~/.commandcode/auth.json` | Command Code API key | `https://api.commandcode.ai` (whoami, billing, usage) |
| openkodo `config.json` (`$XDG_CONFIG_HOME/openkodo/config.json`, Linux `~/.config/openkodo/config.json`, macOS `~/Library/Application Support/openkodo/config.json`) | OpenKodo API key | `https://api.openkodo.ai/api/plugin/usage` |
| `~/.pi/agent/auth.json` (`command-code`, `openkodo`, `opencode-go`, `opendesign`, `ollama`) | Provider API keys (`api_key` entries) | each provider's usage API (OpenCode Go is skipped when Orca already returns its usage; `opendesign` only enables the OpenDesign card and its key is not sent) |
| `~/.dsh/.env` | `COMMAND_CODE_API_KEY`, `OPENCODE_GO_API_KEY` (fallback) | Command Code, OpenCode Go |
| `~/.amr/config.json`, or the `OPENDESIGN_CONTROL_KEY` environment variable | OpenDesign `controlKey` and `workspaceId` | `https://amr-api.open-design.ai` (workspaces/current, billing/preflight) |
| `~/.codex/sessions/YYYY/MM/DD/*.jsonl` | Codex weekly quota | not sent (read locally) |
| `~/.claude/projects/**/*.jsonl` | model, time, token counts, message IDs | not sent (read locally to total 28-day spend) |
| `~/.omp/agent/sessions/**/*.jsonl` and `~/.omp/profiles/*/agent/sessions/**/*.jsonl`, plus `~/.omp/agent/agent.db` (existence check) | omp session tokens and cost for the 28-day total, and whether to show the Oh My Pi Pass card | not sent (read locally) |
| The local `omp` CLI (`omp usage --json --redact`, `omp models --json`) | remaining Oh My Pi Pass quota and model prices | run locally (the `omp` CLI uses your own omp setup) |
| `~/.config/orca/bot-items.sqlite` (`$ORCA_BOT_CHAT_SQLITE`; on macOS `~/Library/Application Support/orca/bot-items.sqlite`), header only (first 68 bytes) | Orca's data version (`8`) | not sent |
| `~/.orca/bots/*/avatar.png` | your bots' pictures | not sent |
| Item images and chat attachments at local paths returned by Orca's RPC | shown in the app | not sent (remote images and attachments come from the paired Orca host over the E2EE RPC) |
| Orca pairing file (`pairing.json` in the state folder, written by `node orca-bot-chat pair`, or `$ORCA_BOT_CHAT_PAIRING`) | Orca host endpoints, public keys and device tokens | your paired Orca host over E2EE WebSocket (`accounts.list`, `agentSession.accountUsage`, `bots.items.*`, `agentSession.*`, `speech.dictation.*`) |
| `orca-environments.json` (`$ORCA_BOT_CHAT_ENVIRONMENTS`; `~/.config/orca/`, on macOS also `~/Library/Application Support/orca/`) | Orca host endpoints, public keys and device tokens | your paired Orca host over E2EE WebSocket (same calls as above) |
| State files in the state folder: `usage-<service>.json` / `usage-<service>-<hostname>.json`, `usage-ledger-v2.json`, `deferred.json`, `push-subscriptions.json`, `push-notified.json` | per-service usage cache, spend-scan cache, Later items, Web Push subscriptions and notification state | local only, except that each saved Web Push subscription is sent to its push endpoint |
| `~/.config/orca-bot-chat/push-vapid.json` (created on first run) | Web Push VAPID key pair | not sent |
| `~/.config/orca-bot-chat/access.json` (`$ORCA_BOT_CHAT_ACCESS_CONFIG`), plus the local `tailscale status --json` and `tailscale whois --json` commands | your Tailscale login and the connecting device name | not sent (used to decide who may open the app) |
| Browser Web Push subscription | endpoint | only the four push hosts (`fcm.googleapis.com`, `android.clients.google.com`, `web.push.apple.com`, `updates.push.services.mozilla.com`) |
| Links in Needs you items | site icon | requests `https://<linked host>/` and its icon (public hosts only; IP addresses, `localhost`, `.local` and `.ts.net` hosts are skipped) |
| Charts and HTML cards that a bot puts in a chat | shown in a sandboxed frame | the frame may load chart scripts from `https://cdn.jsdelivr.net` |

Besides your paired Orca host, the browser's push service, jsDelivr and the link icon requests in the table above, these five provider APIs are the only outbound HTTP destinations in this app: OpenKodo, Command Code, OpenCode Go, Ollama Cloud, and OpenDesign. The usage view also runs the local `omp` CLI for Oh My Pi Pass. The dependency list has no analytics SDK.

## For AI agents

To have an AI agent set this up, paste this into its chat:

> Read https://github.com/mibuki-dev/orca-bot-chat and set this up for me on this machine. Ask me before exposing it outside localhost.

If you are the agent, follow these steps:

1. Read this README and follow its steps (`git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat` and `node orca-bot-chat`). Ask the human which Orca version they run, confirm Orca is running, and if Orca Bot Chat is not connected yet, run `node orca-bot-chat pair` once and reload its page.
2. Keep the server bound to `127.0.0.1`. Do not expose it outside `127.0.0.1` (no Tailscale Serve, tunnel, port forward, or non-loopback bind) until the human explicitly approves. If they approve, tell them what becomes reachable and from which devices.
3. Before enabling the Usage view, tell the human which config files it reads and which provider APIs receive each key (listed in this README).
4. When done, tell the human what you changed and how to open it on their phone.

## Development

```sh
npm ci
npm test
npm run build
node scripts/check-plugin-tree.mjs
```

Regenerate the static screenshots in `docs/images/` from the demo (uses Google Chrome):

```sh
node scripts/capture-demo-images.mjs
```

Regenerate the GIFs in `docs/images/` from the demo (uses Google Chrome and ffmpeg):

```sh
node scripts/capture-demo-gifs.mjs
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).

## Notice

'Orca' and the Orca logo belong to their owners. They are used here only to say which desktop app this client works with. See [NOTICE.md](NOTICE.md).
