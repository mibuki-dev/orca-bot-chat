# Orca Bot Chat

[Orca](https://orca.dev) のボットと、スマホでチャットする非公式のアプリです。

[English](README.md) | 日本語

<img src="plugin/web/icon-512.png" width="88" alt="Orca Bot Chat のアイコン">

<img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/answer.gif" width="320" alt="対応待ちの一覧から1件ずつ開いて選択肢を1回押し、2問に答えると一覧が減っていく">

どのボットとも、1つの画面で話せます。ボットが質問で止まっていたら、1回押すだけで答えられます。

Orca のボットは毎日使っていて、とても便利です。スマホから追いつくのを、もっと速くしたくて作りました。すべてのボットとの会話を1つの画面に、未回答の質問を1つの一覧に集めるので、続けて答えられます。

公式の Orca Mobile にも、ボットとのチャット、Needs you の一覧、通知、利用量の画面があり、このアプリよりできることが多いです。違いは Needs you の一覧です。公式は1ボット1行ですが、Orca Bot Chat は質問が複数あるボットも含めて、すべての未回答の質問を1つの一覧に並べます。ボットを開かずに続けて答えられます。

- **チャット**: ボットごとのチャットとサブチャット、既読と新着の間の NEW 区切り線、画像とファイルの添付、音声入力、PC での Vim 風キーボード操作。
- **対応待ち（未回答の質問）を1つの一覧に**: すべてのボットの未回答の質問。選択肢は1タップ、自由文、「あとで」、Web Push 通知、ボットタブのスワイプ、iPad 分割表示。
- **利用量**: 複数プロバイダーの枠、28日間の利用金額のヒートマップ、集計に含めるかどうかのプロバイダーごとの切り替え。
- **自己ホスト**: 127.0.0.1 で動かし、Tailscale Serve の後ろに置きます。Tailscale のログインと、許可した端末だけを通します。pairing した Orca ホストと E2EE WebSocket でつなぎます。English / 日本語。ライセンスは MIT です。

非公式です。Orca チームとは関係なく、承認も受けていません。

## 画面

<p>
  <img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/chats.gif" width="300" alt="チャットの会話を開いて短いメッセージを送ると、返事が届く">
  <img src="https://raw.githubusercontent.com/mibuki-dev/orca-bot-chat/media/docs/images/usage.gif" width="300" alt="28日間の利用金額の表から各社のカードへ動かし、「合計に入れる」を切り替えると合計が変わる">
</p>

![iPad の左右分割表示: 左に複数のボットの質問の一覧、右に選んだ質問と返事のボタン](docs/images/needs-you-split-1270x760.png)

## デモを試す

```sh
git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat
node orca-bot-chat --demo
```

表示された URL を開きます（既定は <http://127.0.0.1:19700/>）。19700 番ポートが使用中なら、`node orca-bot-chat --demo --port 19701` のように `--port` を付け、表示された URL を開きます。デモは Atlas・Nova・Scout の3つのサンプルボットをメモリの中で動かします。Orca には接続せず、ディスクにも何も書きません。

npm には出していません。npm にこの名前のパッケージがあっても、このプロジェクトではありません。

端末の案内は英語だけです。アプリはブラウザの言語に関係なく、最初は英語で始まります。日本語にするときは、歯車の設定画面で「表示言語」を選ぶか、URL に `?lang=ja` を付けます。

1. **対応待ち** で質問を開き、選択肢を押すか、返事を書きます。
2. **チャット** で Scout を開くと、NEW の区切り線と、その下に Scout の未読の返事が見えます。「作業ステップ 3件」の行を押すと中身が開きます。
3. **利用量** で28日のヒートマップの日を押したり、プロバイダーを合計に入れたり外したりします。
4. パソコンでは `?` を押すとキーボード操作の一覧が出ます。

## 自分の Orca につなぐ

Orca の **Settings → Plugins** では **Bot Chat for Orca** という名前で出ます。Orca で始まる名前は公式のプラグインだけが使えるためです。

1. Orca を開いた状態で、上のコマンドを実行したフォルダ（`orca-bot-chat` フォルダがある所。フォルダの中ではない）で、次を1回実行します:

   ```sh
   node orca-bot-chat pair
   ```

   起動中の Orca から pairing を受け取り、Orca Bot Chat がつなげるように保存します。Orca Bot Chat をすでに起動しているときは、このあと画面を読み込み直します。
2. サーバーを起動します:

   ```sh
   node orca-bot-chat
   ```

   待ち受けるのは `127.0.0.1:19900` だけです。19900 番ポートが使用中なら `node orca-bot-chat --port 19901` のように `--port` を付け、表示された URL を開きます。更新は `git -C orca-bot-chat pull` で行います。
3. スマホから開くには、Tailscale Serve の後ろに置きます:

   ```sh
   tailscale serve --bg --https=9900 http://127.0.0.1:19900
   ```

   別のポートで起動したときは、上のコマンドの 19900 をそのポートに替えます。スマホで `https://<your-tailnet-host>:9900` を開き、ホーム画面に追加します。iPhone・iPad では、ホーム画面に追加したアプリからでないと通知をオンにできません。
4. `access.example.json`（写したリポジトリの `orca-bot-chat/deploy/access.example.json`）を `~/.config/orca-bot-chat/access.json` に写し、`computers` に自分のパソコンの Tailscale の端末名を並べます。iPhone と Android は、`blocked` に入れない限り通します。ファイルが無いか不正なときは、Tailscale 経由の要求を断ります。`127.0.0.1` からはそのまま使えます。

## 動かすのに要るもの

- Node.js `22` 以上
- Orca `1.4.313` と、少なくとも1つの Orca ホストへの pairing
- スマホから届くように Tailscale
- iPhone・iPad では、ホーム画面に追加すると通知をオンにできます
- 起動: `node orca-bot-chat` · 設定フォルダ: `~/.config/orca-bot-chat`

制限:

- Orca の内部 RPC を使い、`bot-items.sqlite` の形式（版 `8`）を確かめます。Orca の更新で動かなくなることがあります。
- 利用量の画面は、ほかの道具の設定ファイルから API キーを読み、その会社の利用量 API にだけ送ります。詳しくは[読むファイルと送り先](#読むファイルと送り先)にあります。解析の仕組みはありません。
- AI のコーディングエージェント（Gemini・DeepSeek・Claude）で作りました。
- 連絡先: https://mibuki.dev/support。当面、GitHub の Issue は受け付けていません。

## 読むファイルと送り先

利用量の画面は、ほかの道具の設定ファイルから API キーを読み、その会社の利用量 API にだけ送ります。ブラウザへ返す前にキーとメールを除きます。

状態のファイルは状態フォルダに置きます。`orca-bot-chat` は `~/.local/state/orca-bot-chat` を使います。変えるときは環境変数 `ORCA_BOT_CHAT_STATE` を設定します。プロバイダーの API が返さないプラン名や使用上限（`creditsLimitUsd`）は、`~/.config/orca-bot-chat/usage.json` の `plans` で指定できます。Claude Code の利用量で、複数の会社が同じモデル名を返す分を会社別に分けるには、同じファイルの `modelCompanies` に記録の `requestedModel` 名からプロバイダー名への対応を書きます（例: `{"deepseek-v4.1-flash-1214": "OpenKodo"}`）。

別の端末の Oh My Pi Pass のカードも出すには、その端末で5分おきに次を動かします（送るのは数字と端末の呼び名だけで、受けた側はメモリにだけ置きます）:
    node cli.mjs usage push --to <画面の番地> --label <端末の呼び名>
    */5 * * * * node /path/to/cli.mjs usage push --to <画面の番地> --label <端末の呼び名>

| 読むファイル | 何に使うか | 送り先 |
|---|---|---|
| `~/.commandcode/auth.json` | Command Code の API キー | `https://api.commandcode.ai`（whoami、billing、usage） |
| openkodo の `config.json`（`$XDG_CONFIG_HOME/openkodo/config.json`、Linux `~/.config/openkodo/config.json`、macOS `~/Library/Application Support/openkodo/config.json`） | OpenKodo の API キー | `https://api.openkodo.ai/api/plugin/usage` |
| `~/.pi/agent/auth.json`（`command-code`、`openkodo`、`opencode-go`、`opendesign`、`ollama`） | 各社の API キー（`api_key` の項目だけ） | 各社の利用量 API（OpenCode Go は、Orca が同じ名前の利用量を返すなら送らない。`opendesign` はカードを出す印だけで、キーは送らない） |
| `~/.dsh/.env` | `COMMAND_CODE_API_KEY`、`OPENCODE_GO_API_KEY`（予備） | Command Code、OpenCode Go |
| `~/.amr/config.json` または環境変数 `OPENDESIGN_CONTROL_KEY` | OpenDesign の `controlKey` と `workspaceId` | `https://amr-api.open-design.ai`（workspaces/current、billing/preflight） |
| `~/.codex/sessions/YYYY/MM/DD/*.jsonl` | Codex の週次枠 | 送らない（ローカルで読む） |
| `~/.claude/projects/**/*.jsonl` | モデル名・日時・トークン数・メッセージ ID | 送らない（28日間の利用金額をローカルで集計する） |
| `~/.omp/agent/sessions/**/*.jsonl` と `~/.omp/profiles/*/agent/sessions/**/*.jsonl`、`~/.omp/agent/agent.db`（あるかどうかだけ） | 28日間の集計に使う omp のセッションのトークン数と費用、Oh My Pi Pass のカードを出す印 | 送らない（ローカルで読む） |
| ローカルの `omp` CLI（`omp usage --json --redact`、`omp models --json`） | Oh My Pi Pass の残り枠とモデルの料金 | ローカルで動かす（`omp` CLI は自分の omp の設定を使う） |
| `~/.config/orca/bot-items.sqlite`（`$ORCA_BOT_CHAT_SQLITE`、macOS は `~/Library/Application Support/orca/bot-items.sqlite`）のヘッダーだけ（先頭 68 バイト） | Orca のデータの版（`8`） | 送らない |
| `~/.orca/bots/*/avatar.png` | ボットの絵 | 送らない |
| Orca の RPC が返すローカルのパスにある項目の画像とチャットの添付 | 画面に表示する | 送らない（遠いホストの画像と添付は、pairing した Orca ホストから E2EE の RPC で取る） |
| Orca の pairing ファイル（状態フォルダの `pairing.json`、`node orca-bot-chat pair` が書き出す、または `$ORCA_BOT_CHAT_PAIRING`） | Orca ホストの接続先、公開鍵、端末トークン | pairing した Orca ホストへ E2EE WebSocket（`accounts.list`、`agentSession.accountUsage`、`bots.items.*`、`agentSession.*`、`speech.dictation.*`） |
| `orca-environments.json`（`$ORCA_BOT_CHAT_ENVIRONMENTS`、`~/.config/orca/`、macOS は `~/Library/Application Support/orca/` も見る） | Orca ホストの接続先、公開鍵、端末トークン | pairing した Orca ホストへ E2EE WebSocket（上の行と同じ呼び出し） |
| 状態フォルダのファイル: `usage-<service>.json` / `usage-<service>-<hostname>.json`、`usage-ledger-v2.json`、`deferred.json`、`push-subscriptions.json`、`push-notified.json` | サービスごとの利用量の控え、金額集計の控え、「あとで」の項目、Web Push の購読と通知の状態 | ローカルだけ（Web Push の購読だけは、その購読の endpoint へ送る） |
| `~/.config/orca-bot-chat/push-vapid.json`（初回に作る） | Web Push の VAPID 鍵 | 送らない |
| `~/.config/orca-bot-chat/access.json`（`$ORCA_BOT_CHAT_ACCESS_CONFIG`）と、ローカルの `tailscale status --json`・`tailscale whois --json` | Tailscale のログインと、接続元の端末名 | 送らない（アプリを開いてよいか決めるのに使う） |
| ブラウザの Web Push 購読 | endpoint | 購読 endpoint の4ホストだけ（`fcm.googleapis.com`、`android.clients.google.com`、`web.push.apple.com`、`updates.push.services.mozilla.com`） |
| 対応待ちの項目にあるリンク | サイトのアイコン | `https://<linked host>/` とそのアイコンを取りに行く（公開ホストだけ。IP アドレス、`localhost`、`.local`、`.ts.net` は対象外） |
| ボットがチャットに出す図と HTML カード | サンドボックスの枠の中で表示する | 枠がグラフのスクリプトを `https://cdn.jsdelivr.net` から読むことがある |

このアプリが HTTP で送る先は、上の表の Orca ホスト、ブラウザの Web Push 購読、jsDelivr、リンクのアイコンの取得を除くと、この5社の利用量 API だけです（OpenKodo、Command Code、OpenCode Go、Ollama Cloud、OpenDesign）。利用量の画面は、Oh My Pi Pass のためにローカルの `omp` CLI も動かします。依存パッケージに解析 SDK はありません。

## AI エージェント向け

AI エージェントに設定を任せるときは、次の文をチャットに貼ってください。

> https://github.com/mibuki-dev/orca-bot-chat を読んで、この機械にセットアップして。127.0.0.1 の外へ出す前に、必ず私に確認して。

エージェントは、次の順に進めてください。

1. README の手順（`git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat` と `node orca-bot-chat`）に従ってください。人間が使っている Orca の版を聞き、Orca が起動していることを確かめ、まだ Orca Bot Chat がつながっていなければ `node orca-bot-chat pair` を1回実行して画面を読み込み直してください。
2. サーバーは `127.0.0.1` に bind したままにしてください。Tailscale Serve・トンネル・ポート転送・loopback 以外への bind を含め、`127.0.0.1` の外へ出す前に人間の明示の了承を取ってください。了承されたら、何がどの端末から届くようになるかを伝えてください。
3. 利用量の画面を使う前に、読む設定ファイルと、どの API にどのキーが送られるかを README に沿って人間に伝えてください。
4. 終わったら、変えたことと、スマホで開く方法を人間に伝えてください。

## 開発

```sh
npm ci
npm test
npm run build
node scripts/check-plugin-tree.mjs
```

`docs/images/` の止まった画面をデモから撮り直すには（Google Chrome を使います）:

```sh
node scripts/capture-demo-images.mjs
```

`docs/images/` の GIF をデモから撮り直すには（Google Chrome と ffmpeg を使います）:

```sh
node scripts/capture-demo-gifs.mjs
```

[CONTRIBUTING.md](CONTRIBUTING.md) と [SECURITY.md](SECURITY.md) も見てください。

## ライセンス

MIT。詳しくは [LICENSE](LICENSE) にあります。

## 表記

'Orca' と Orca のロゴは、それぞれの持ち主のものです。Orca のデスクトップアプリと組み合わせて使うクライアントであることを示すためだけに使っています。詳しくは [NOTICE.md](NOTICE.md) にあります。
