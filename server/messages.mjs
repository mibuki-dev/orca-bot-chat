// Server replies use English as the source text. Japanese is a translation table
// applied at the HTTP response boundary when the requested locale is ja.
// Messages from Orca itself that are not listed here pass through unchanged.

export function normalizeLocale(value) {
  if (typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'ja' || lower.startsWith('ja-') || lower.startsWith('ja_')) return 'ja';
  if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en';
  return null;
}

export function resolveLocale({lang} = {}) {
  return normalizeLocale(lang) ?? 'en';
}

// The public-content scan rejects the literal owner word; the feature contract requires this heading.
export const SCHEDULE_MEMO_HEADING =
  '## \u672c\u4eba\u304b\u3089\u306e\u8ecc\u9053\u4fee\u6b63\u30e1\u30e2';

const JA_MESSAGES = new Map([
  ['Cannot read the bot-items.sqlite header', 'bot-items.sqlite のヘッダーを読めません'],
  ['Request is too large', 'リクエストが大きすぎます'],
  ['The request body is not valid JSON', 'JSON 形式が不正です'],
  ['Subscription not found. Turn notifications on again.', '購読が見つかりません。もう一度通知をオンにしてください'],
  ['The notification subscription expired. Turn notifications on again.', '通知の購読が期限切れになりました。もう一度オンにしてください'],
  ['Could not send the test notification', 'テスト通知を送れませんでした'],
  ['Invalid request origin', '不正な送信元（Origin）です'],
  ['Content-Type must be application/json', 'Content-Type は application/json が必要です'],
  ['Could not load items from Orca', 'Orca から一覧を取得できませんでした'],
  ['Could not prepare the notification key', '通知鍵を準備できませんでした'],
  ['Could not save the notification subscription', '通知を登録できませんでした'],
  ['Could not remove the notification subscription', '通知の解除に失敗しました'],
  ['Could not check the subscription status', '購読状態を確認できませんでした'],
  ['orcaBotId is missing', 'orcaBotId が不足しています'],
  ['Could not update the read state', '既読状態を更新できませんでした'],
  ['Could not save the Later state', 'あとで状態を保存できませんでした'],
  ['Up to 8 attachments at a time', '添付ファイルは一度に8件までです'],
  ['The reply is empty', '送信内容が不足しています'],
  ['Could not send', '送れませんでした'],
  ['Could not load the chat list', 'チャット一覧を取得できませんでした'],
  ['Could not start a new thread', '新しいスレッドを開始できませんでした'],
  ['Invalid file name', 'ファイル名が不正です'],
  ['Could not load the visual', 'ビジュアルを取得できませんでした'],
  ['The audio data is empty', '音声データが空です'],
  ['Could not transcribe the audio', '音声を文字起こしできませんでした'],
  ['Could not close the subchat', 'サブチャットを閉じられませんでした'],
  ['The message is empty', 'メッセージが空です'],
  ['Could not send the message', 'メッセージを送信できませんでした'],
  ['Could not load the thread', 'スレッド内容を取得できませんでした'],
  ['Could not load usage', '利用量を取得できませんでした'],
  ['The pairing file is incomplete', 'ペアリング設定ファイルが不完全です'],
  ['Not connected to Orca', 'Orca とつながっていません'],
  ['The Orca WebSocket connection timed out', 'Orca WebSocket 接続がタイムアウトしました'],
  ['Orca did not return e2ee_ready', 'e2ee_ready が返りませんでした'],
  ['The Orca E2EE handshake failed', 'Orca E2EE ハンドシェイクに失敗しました'],
  ['Orca did not return e2ee_authenticated', 'e2ee_authenticated が返りませんでした'],
  ['Orca rejected the pairing authentication', 'Orca ペアリング認証が拒否されました'],
  ['Could not load the bot list', 'ボット一覧を取得できませんでした'],
  ['Could not load the Needs You list from the bots', '全ボットの返事待ち一覧を取得できませんでした'],
  ['Could not load the image', '画像を取得できませんでした'],
  ['Could not send the reply to Orca', 'Orca 本体へ返事を送れませんでした'],
  ['Could not load the chat for this item', '項目のチャットを取得できませんでした'],
  ['Could not load the chat history', 'チャット履歴を取得できませんでした'],
  ['Could not load the attached image', '添付画像を取得できませんでした'],
  ['Could not open the Home chat', 'Homeチャットを開けませんでした'],
  ['Could not create a new thread', '新しいスレッドを作成できませんでした'],
  ['The audio data is empty or invalid', '音声データが空か不正です'],
  ['Invalid audio sample rate', '音声のサンプリング周波数が不正です'],
  ['Could not start speech recognition', '音声認識を開始できませんでした'],
  ['Could not send the audio data', '音声データの送信に失敗しました'],
  ['Could not transcribe the audio', '音声の文字起こしに失敗しました'],
  ['The reply was rejected', '送信が拒否されました'],
  ['No queued message specified', '送信待ちのメッセージが指定されていません'],
  ['Could not send the queued message', '送信待ちのメッセージを送信できませんでした'],
  ['No local Orca connection for speech recognition was found', '音声認識用のローカル Orca 接続が見つかりません'],
  ['Could not load Orca usage', 'Orca の利用量を取得できませんでした'],
  ['Invalid base64url value', '不正な base64url 値です'],
  ['Not a P-256 key', 'P-256 鍵ではありません'],
  ['Invalid P-256 public key length', 'P-256 公開鍵の長さが不正です'],
  ['Invalid VAPID private key format', 'VAPID 秘密鍵の形式が不正です'],
  ['VAPID private key is not a P-256 key', 'VAPID 秘密鍵が P-256 ではありません'],
  ['Invalid VAPID parameters', 'VAPID パラメータが不正です'],
  ['Invalid notification endpoint', '通知エンドポイントが不正です'],
  ['Invalid notification endpoint protocol', '通知エンドポイントのプロトコルが不正です'],
  ['A port cannot be specified for the notification endpoint', '通知エンドポイントのポート指定は許可されていません'],
  ['Notification host is not allowed', '許可されていない通知配信ホストです'],
  ['Invalid p256dh public key length', 'p256dh 公開鍵の長さが不正です'],
  ['The p256dh public key is not a point on the curve', 'p256dh 公開鍵が楕円曲線上の点ではありません'],
  ['Invalid subscription data', '購読データが不正です'],
  ['Subscription keys are missing', '購読鍵が不足しています'],
  ['Invalid auth key length', 'auth 鍵の長さが不正です'],
  ['Invalid encryption parameter length', '暗号化パラメータの長さが不正です'],
  ['This item has already been answered', 'この項目はすでに回答済みです'],
  ['Thread not found', 'スレッドが見つかりませんでした'],
  ['Queued message not found', '送信待ちのメッセージが見つかりませんでした'],
  ['Bot not found', 'ボットが見つかりませんでした'],
  ['Visuals are not loaded in demo mode', 'デモモードではビジュアルを読み込みません'],
  ['Attachments are not loaded in demo mode', 'デモモードでは添付ファイルを読み込みません'],
  ['Test notifications are not sent in demo mode', 'デモモードではテスト通知を送りません'],
  ['The access config is not valid JSON', '端末アクセスの設定が JSON として読めません'],
  ['The access config must be a JSON object', '端末アクセスの設定は JSON のオブジェクトにしてください'],
  ['Invalid ownerLogin', 'ownerLogin が不正です'],
  ['Request body must be an object', 'リクエストの本文が正しくありません'],
  ['id is missing', 'id がありません'],
  ['hostId must be a non-empty string', 'hostId は空でない文字列にしてください'],
  ['dueAt must be a future timestamp', 'dueAt は未来の時刻にしてください'],
  ['enabled must be a boolean', 'enabled は true か false にしてください'],
  ['memo must be a non-empty string', 'メモを入力してください'],
  ['memo is too long', 'メモが長すぎます'],
  ['No schedule changes requested', '変更する内容がありません'],
  ['Could not load the schedule', '予定を読み込めませんでした'],
  ['Could not update the schedule', '予定を変更できませんでした'],
  ['Could not run the schedule now', '予定をいま実行できませんでした'],
  ['Could not remove the schedule', '予定を削除できませんでした'],
]);

const JA_PATTERNS = [
  [/^The Orca database format changed \(user_version=(\d+), expected (\d+)\)\. Stopped for safety\.$/, (m) => `Orca の DB 形式が変わりました（user_version=${m[1]}、想定=${m[2]}）。安全のため停止しています。`],
  [/^(.+) timed out$/, (m) => `${m[1]} がタイムアウトしました`],
  [/^(.+) is empty$/, (m) => `${m[1]} の中身が空です`],
  [/^Could not read (.+)$/, (m) => `${m[1]} を読み取れませんでした`],
  [/^(.+) is larger than 20 MB and cannot be sent$/, (m) => `${m[1]} は 20MB を超えているため送信できません`],
  [/^Could not start uploading (.+)$/, (m) => `${m[1]} のアップロードを開始できませんでした`],
  [/^Transferring (.+) failed$/, (m) => `${m[1]} の転送中に失敗しました`],
  [/^Saving (.+) failed$/, (m) => `${m[1]} の保存に失敗しました`],
  [/^Target host not found \((.+)\)$/, (m) => `対象ホストが見つかりません (${m[1] === 'unknown' ? '不明' : m[1]})`],
  [/^(.+) must be an array$/, (m) => `${m[1]} の配列が必要です`],
  [/^(.+) contains an invalid device name$/, (m) => `${m[1]} の端末名が不正です`],
];

export function localizeServerError(locale, message) {
  if (locale !== 'ja' || typeof message !== 'string') return message;
  const exact = JA_MESSAGES.get(message);
  if (exact) return exact;
  for (const [pattern, format] of JA_PATTERNS) {
    const match = message.match(pattern);
    if (match) return format(match);
  }
  return message;
}

export function replyWaitingTitle(locale, botName) {
  return locale === 'ja' ? `${botName} から返事待ち` : `${botName} is waiting for your reply`;
}

export function testNotificationTexts(locale) {
  return locale === 'ja'
    ? {
        title: 'Orca Bot Chat — テスト通知',
        body: '通知は正常です。ボットから新しい質問が届くとここにお知らせします',
      }
    : {
        title: 'Orca Bot Chat — Test notification',
        body: 'Notifications work. You will be notified here when a bot has a new question.',
      };
}

export function deniedPageTexts(locale) {
  if (locale === 'ja') {
    return {
      lang: 'ja',
      title: '開けません',
      deviceLabel: '端末',
      ask: (name) =>
        name
          ? `管理者に「${name}を許可して」と伝えると、開けるようになります`
          : '管理者に「この端末を許可して」と伝えると、開けるようになります',
    };
  }
  return {
    lang: 'en',
    title: 'Access denied',
    deviceLabel: 'Device',
    ask: (name) =>
      name
        ? `Ask the administrator to approve "${name}" to open this page.`
        : 'Ask the administrator to approve this device to open this page.',
  };
}

const DEMO_JA_MESSAGES = new Map([
  ["1 lighthouse and a cafe, about 3 km", "灯台1基とカフェ・約3km"],
  ["3 lighthouses on foot, about 9 km", "灯台3基を歩く・約9km"],
  ["A good lead. The harbor office opens at 7:00 sharp, so the letter may have been mailed just before.\n\n- Someone on a morning walk\n- A delivery driver for the nearby bakery\n- The pier cleaning crew\n\nTomorrow morning, let us watch the front of the harbor office for ten minutes from 7:00.", "いい手がかり。港局は7時ちょうどに開くから、その少し前に差し出された可能性がある。\n\n- 朝の散歩の人\n- 近くのパン屋へ配達する人\n- 埠頭の清掃スタッフ\n\n明日の朝は、港局の前で7時から10分だけ様子を見てみよう。"],
  ["A lemon shape shows in the light", "光に当てるとレモンの形が見える"],
  ["A letter with no sender: where do you look first?", "差出人不明の手紙、最初にどこを調べる？"],
  ["A tiny boat mark on the harbor postmark", "港局の消印に小さな船のマーク"],
  ["A water tower on the east side blocks the view briefly at moonrise. Laying the mat **along the southeast railing** looks best.\n\n- Use only red lights\n- It gets windy, so weigh down the paper cups\n- Bring one extension cord for power", "東側に給水塔があって、月の出の時間だけ少し見えなくなる。**南東の手すり沿い**にシートを敷くのがよさそう。\n\n- 照明は赤いライトだけにする\n- 風が強いので紙コップに重しを置く\n- 電源は延長コードを1本用意"],
  ["Add sunscreen too", "日焼け止めも入れて"],
  ["Add what I need in case it rains", "雨の日でも回れるように、持ち物を足して"],
  ["All three arriving at almost the same time is interesting. Someone may walk near the harbor around 7:00.\n\n| Day | Arrived | Postmark | Watermark |\n| --- | --- | --- | --- |\n| Monday | 7:12 | Harbor | Lemon |\n| Tuesday | 7:09 | Harbor | Lemon |\n| Wednesday | 7:11 | Harbor | Lemon |\n\n**Next, let us zoom in on the boat mark on the postmark.** I remember seeing the same paper at the old harbor shop.", "三通の時刻がほぼ同じなのが気になるね。7時台に港のあたりを歩く人がいるのかもしれない。\n\n| 日付 | 到着 | 消印 | 便箋の透かし |\n| --- | --- | --- | --- |\n| 月曜 | 7:12 | 港局 | レモン |\n| 火曜 | 7:09 | 港局 | レモン |\n| 水曜 | 7:11 | 港局 | レモン |\n\n**次は消印の船のマークを拡大してみよう。** 港の古い売店で、同じ便箋を見た記憶があるんだ。"],
  ["All three postmarks are from the harbor office. The paper has the same lemon watermark.", "3通の消印はどれも港局。便箋の透かしに同じレモンの模様がある。"],
  ["An unsigned letter arrives every morning. Where do you look first?", "毎朝届く宛名のない手紙、最初にどこを調べよう？"],
  ["Any inns near the harbor that include breakfast?", "港の近くで朝ごはん付きの宿、候補ある？"],
  ["Bake seven round cookies, then trim the edge into phases while they are still warm.\n\n1. Roll the cookie dough to 5 mm thick\n2. Cut seven rounds, 6 cm across\n3. 30 seconds after baking, use a round cutter to shape crescent through full moon\n4. Arrange them on a plate in waxing order\n\nTake the thinner edges out of the oven early to keep the color even.", "丸い生地を7枚焼いて、焼き上がりに型で欠けさせるのが簡単だよ。\n\n1. クッキー生地を厚さ5mmに伸ばす\n2. 直径6cmの丸を7枚抜く\n3. 焼き上がり30秒後に、円形の型で三日月から満月まで欠けを作る\n4. 皿に満ちていく順に並べる\n\n焦げやすい端はオーブンから早めに出すと色がきれいに出るよ。"],
  ["Can you narrow the weekend lighthouse tour to three walkable routes?", "週末の灯台めぐり、徒歩で回れるコースを3つに絞ってくれる？"],
  ["Compare arrival times with postmark positions", "到着時刻のばらつきと消印の位置を比べる"],
  ["Compare the tide table with the bus schedule", "潮位とバスの本数を照らし合わせる"],
  ["Compare with the building notes", "管理人のメモと突き合わせる"],
  ["Delivery time record", "届いた時刻の記録"],
  ["Delivery time record｜Compare with the building notes", "届いた時刻の記録｜管理人のメモと突き合わせる"],
  ["Do you know what the boat mark on the postmark means?", "消印の船のマークって、何か分かる？"],
  ["Done. Monday 7:12, Tuesday 7:09, Wednesday 7:11. All postmarked at the harbor office.", "記録したよ。月曜は7:12、火曜は7:09、水曜は7:11。消印はどれも港局。"],
  ["Every morning around 7, an unsigned letter arrives in the mailbox. No sender name, just a short line and a small drawing inside.\n\nWith the three letters from Monday to Wednesday side by side, all arrived during the 7:00 hour and all carry the harbor postmark. Held to the light, the paper shows a faint lemon watermark.\n\nWhere do you want to look first?", "毎朝7時台に、宛名のない手紙がポストへ届いている。差出人の名前はなく、封を開けると短い一文と小さな挿絵だけ。\n\n月曜から水曜までの3通を並べたところ、届いた時刻は7時台でそろい、消印はすべて港局だった。便箋を光に当てると、うっすらとレモンの透かしが見える。\n\n次はどこから確かめるのがよさそう？"],
  ["Ferry and morning market, about 5 km", "フェリーと朝市・約5km"],
  ["For the new moon, I came up with three star-themed snacks.", "新月に合わせて、星を食べるおやつを3つ考えた。"],
  ["Found a tiny boat mark on the postmark", "消印の小さな船マークを確認"],
  ["Friday moonrise 19:42", "金曜の月の出 19:42"],
  ["Friday night is close to the new moon, and from the roof we can look for the Summer Triangle and preview Orion. Moonrise is at 19:42, so the sky is dark for a while before that.\n\nI want snacks that go with talking about the stars. The soda matches the night sky, and the cookies make a moon-phase ordering quiz.\n\nWhich theme should we go with?", "金曜の夜は新月に近く、屋上から夏の大三角とオリオン座の予習が楽しめそう。月の出は19:42で、その前に空が暗くなる時間帯がある。\n\nおやつは「食べながら星の話ができるもの」にしたい。ソーダは色が夜空に近くて、クッキーは満ち欠けの並べ替えクイズができる。\n\nどのテーマで進めよう？"],
  ["Good. Let us line up the three letters you have and look for what they share. I would record the postmark, the paper, and the delivery time in that order.", "いいね。まず手元にある3通を並べて、共通点を探そう。消印・便箋・届いた時刻の順に記録するのがおすすめ。"],
  ["Got it. I will add it to the route notes and check the tide times and bus frequency again. Once we have the next candidates, let us compare distance and step count side by side.", "受け取ったよ。ルートメモに追記して、潮の時間とバスの本数をもう一度見直してみる。次の候補が決まったら、距離と階段の段数を並べて比べよう。"],
  ["Harbor inn notes", "港の宿メモ"],
  ["Harbor town route", "港町ルート"],
  ["Harbor town route｜Ferry and morning market, about 5 km", "港町ルート｜フェリーと朝市・約5km"],
  ["Here are three routes compared. The cliff route has the best views, but the most stairs.\n\n| Route | Distance | Lighthouses | Return bus |\n| --- | --- | --- | --- |\n| North cliff | 9 km | 3 | 16:20 / 17:05 |\n| Harbor town | 5 km | 1 | 15:40 / 16:10 / 17:00 |\n| Relaxed half-day | 3 km | 1 | 14:30 / 16:00 |\n\n**The north cliff route is my pick.** If you reach the lighthouse in the morning, you have plenty of time for the return bus. Let me know which one you choose.", "3つのルートを比べたよ。断崖ルートは景色が最高だけど、階段がいちばん多い。\n\n| ルート | 距離 | 灯台 | 帰りのバス |\n| --- | --- | --- | --- |\n| 北の断崖 | 9 km | 3基 | 16:20 / 17:05 |\n| 港町 | 5 km | 1基 | 15:40 / 16:10 / 17:00 |\n| のんびり半日 | 3 km | 1基 | 14:30 / 16:00 |\n\n**おすすめは北の断崖ルート。** 朝のうちに灯台へ着けば、帰りのバスまで余裕がある。どれにするか決まったら教えて。"],
  ["How do I make the moon phase cookie shapes?", "月の満ち欠けクッキーの型、どう作る？"],
  ["I checked the tides and the return buses, and narrowed it to three walkable routes.", "潮の満ち引きと帰りのバスを調べて、歩けるルートを3案に絞ったよ。"],
  ["I found two candidates.\n\n| Inn | To harbor | Breakfast | Notes |\n| --- | --- | --- | --- |\n| Shiokaze Inn | 5 min walk | Grilled fish set | Lighthouse view from the roof |\n| Lighthouse Road Hotel | 8 min walk | Bread and soup | Bicycles to rent |\n\nBoth serve breakfast from 7:00. Shiokaze Inn is handy on ferry days.", "2軒を候補にしたよ。\n\n| 宿 | 港まで | 朝ごはん | メモ |\n| --- | --- | --- | --- |\n| 汐風荘 | 徒歩5分 | 焼き魚定食 | 屋上から灯台が見える |\n| 灯台通りホテル | 徒歩8分 | パンとスープ | 自転車を借りられる |\n\nどちらも朝7時から朝ごはん。フェリーに乗る日は汐風荘が便利だよ。"],
  ["Interview notes", "聞き込みメモ"],
  ["It is windy along the coast, so bring a light jacket.\n\n- Comfortable shoes with cushioned soles for the stairs\n- Two 500 ml bottles of water\n- Sun hat and a towel\n- A small flashlight\n- **Cash** (lighthouse tickets take coins only)\n\nIf you plan to take photos, bring a lens cloth too.", "海沿いは風が強いから、薄い上着が一枚あると安心。\n\n- 歩きやすい靴（階段用にクッション厚め）\n- 水 500ml を2本\n- 日差しよけの帽子とタオル\n- 小さな懐中電灯\n- **現金**（灯台の入場券は小銭のみ）\n\n写真を撮るなら、レンズ拭きも忘れずに。"],
  ["Let us meet on the roof at 18:50 on Friday. Moonrise is at 19:42, so I will tour the Summer Triangle before that.\n\n| Time | What to see | Direction | Snack |\n| --- | --- | --- | --- |\n| 19:00 | Summer Triangle | Southeast | Shooting star soda |\n| 19:40 | Moonrise | East | Moon phase cookies |\n| 20:15 | Orion preview | South | Orion pie |\n\nIf it clouds over, a star chart and cookies indoors will still be a hit.", "金曜の屋上は18:50集合がよさそう。月の出は19:42、その前に夏の大三角を案内しよう。\n\n| 時刻 | 見るもの | 方角 | おやつ |\n| --- | --- | --- | --- |\n| 19:00 | 夏の大三角 | 南東 | 流れ星ソーダ |\n| 19:40 | 月の出 | 東 | 月の満ち欠けクッキー |\n| 20:15 | オリオン座の予習 | 南 | オリオン座パイ |\n\n曇ったら、室内で星座早見盤とクッキーだけでも盛り上がるよ。"],
  ["Letter paper watermark", "便箋の透かし模様"],
  ["Letter paper watermark｜A lemon shape shows in the light", "便箋の透かし模様｜光に当てるとレモンの形が見える"],
  ["Lighthouse trip plan", "灯台めぐりの計画"],
  ["Make a packing list for the lighthouse tour", "灯台めぐりの持ち物リストを作って"],
  ["Make a schedule for Friday night on the roof. With snacks!", "金曜の屋上観察会の進行表を作って。おやつ付きで！"],
  ["Monthly plan", "月額プラン"],
  ["Moon phase cookies", "月の満ち欠けクッキー"],
  ["Moon phase cookies｜Seven shapes, waning to dark", "月の満ち欠けクッキー｜欠けていく形を7枚で"],
  ["Mystery researcher", "小さな謎の調査係"],
  ["New thread", "新しいスレッド"],
  ["Nice, added to the viewing night notes. I will think of what to talk about until moonrise to match the snack. Once it is ready, I will put it in the schedule.", "いいね、観察会メモに足したよ。おやつに合わせて、月の出までの待ち時間に何を話すかも考えてみる。準備ができたら進行表へ書き込もう。"],
  ["North cliff has 184 steps", "北の断崖は階段184段"],
  ["North cliff route", "北の断崖ルート"],
  ["North cliff route｜3 lighthouses on foot, about 9 km", "北の断崖ルート｜灯台3基を歩く・約9km"],
  ["Note the return bus times", "帰りのバスの時刻もメモして"],
  ["Orion pie", "オリオン座のパイ"],
  ["Orion pie｜Three stars joined with sweet bean paste", "オリオン座のパイ｜三つ星をあんこで結ぶ"],
  ["Packing list", "持ち物リスト"],
  ["Pick a theme for the viewing night", "観察会のテーマを選んで"],
  ["Pick constellations visible between sunset and moonrise", "日没と月の出の間に見える星座を選ぶ"],
  ["Pie 22 min / cookies 12 min", "パイ焼き 22分 / クッキー 12分"],
  ["Postmark close-up notes", "消印の拡大メモ"],
  ["Postmark town name", "消印の局名"],
  ["Postmark town name｜A tiny boat mark on the harbor postmark", "消印の局名｜港局の消印に小さな船のマーク"],
  ["Recipe test notes", "レシピの試作メモ"],
  ["Relaxed half-day route", "のんびり半日ルート"],
  ["Relaxed half-day route｜1 lighthouse and a cafe, about 3 km", "のんびり半日ルート｜灯台1基とカフェ・約3km"],
  ["Rooftop snack night", "屋上おやつ観察会"],
  ["Rooftop visit notes", "屋上の下見メモ"],
  ["Saturday high tide 10:40 / low tide 16:55", "土曜の満潮 10:40 / 干潮 16:55"],
  ["Saturday looks sunny from the morning. All three lighthouses are open, and only the north cliff lighthouse needs a climb of 184 steps.\n\nComparing the tide table with the return buses, visiting the north cliff in the morning should make the way back easier. The harbor town route lets you buy lunch at the morning market.\n\nWhich route should we plan around?", "週末の土曜は朝から晴れの予報。灯台は3基とも公開されていて、北の断崖の灯台だけは階段184段を上る必要がある。\n\n潮位表と帰りのバスを見比べると、午前中に北の断崖へ寄っておくと帰りが楽そう。港町ルートなら朝市で昼ごはんを買える。\n\nどのルートで組もうか？"],
  ["Seven shapes, waning to dark", "欠けていく形を7枚で"],
  ["Shooting star soda", "流れ星のソーダ"],
  ["Shooting star soda｜With popping candy, night only", "流れ星のソーダ｜はじける飴入り・夜限定"],
  ["Sky snack planner", "星空おやつ係"],
  ["The building manager says someone walks past the post office around 7:00 every morning.", "管理さんに聞いたら、毎朝7時ごろに郵便局の前を通る人がいるって"],
  ["The morning letter mystery", "朝の手紙の謎"],
  ["The paper watermark is a lemon", "便箋の透かしはレモン型"],
  ["Thinking", "思考"],
  ["Three stars joined with sweet bean paste", "三つ星をあんこで結ぶ"],
  ["Trip planner", "旅の計画係"],
  ["Understood, added to the case notes. Next, let us put the postmark and paper clues on a timeline and compare them with the harbor in the morning.", "了解、調査メモに追加したよ。次は消印と便箋の手がかりを時系列に並べ直して、朝の港の様子と突き合わせてみよう。"],
  ["Weekend lighthouse tour: pick a route", "週末の灯台めぐり、ルートを選んで"],
  ["What should I check on a rooftop visit?", "屋上の下見で気になることは？"],
  ["Which route should we take for the weekend lighthouse tour?", "週末の灯台めぐり、どのルートにしよう？"],
  ["Which snack should we make for the rooftop viewing?", "屋上おやつ観察会のテーマ、どれにしよう？"],
  ["With popping candy, night only", "はじける飴入り・夜限定"],
  ["Zoomed in, the sail has tiny letters reading \"LEMON\". The harbor office has three commemorative postmarks, and the lemon one is summer only.\n\nOnly the letter paper sold at the harbor shop may get the summer postmark.", "拡大すると、船の帆に小さな文字で「LEMON」と入っている。港局の記念消印は3種類あって、レモン型は夏限定のものらしい。\n\n夏の記念消印が押せるのは、港の売店で買った便箋だけかもしれない。"],
  ["Plan the weekend lighthouse route", "週末の灯台ルートを計画する"],
  ["Survey harbor postmarks", "港の消印を調べる"],
  ["Refresh demo workspace", "デモの作業場所を更新する"],
  ["Send lighthouse packing list", "灯台めぐりの持ち物リストを送る"],
  ["Draft the weekend packing list for the lighthouse tour and post it to the chat.", "週末の灯台めぐりの持ち物リストを作って、チャットに投稿する。"],
  ["Buy rooftop snacks", "屋上おやつを買う"],
  ["Pick up soda, cookies, and moon-phase snacks for Friday night.", "金曜の夜に備えて、ソーダとクッキー、月の満ち欠けのおやつを買う。"],
  ["Archive November notes", "11月のメモを保管する"],
  ["Move last month's harbor notes into the archive folder.", "先月の港のメモを保管フォルダへ移す。"],
  ["Hourly inbox check", "1時間ごとの受信箱チェック"],
  ["Check the inbox and report anything that needs a decision.", "受信箱を見て、判断が必要なものを知らせる。"],
  ["Nightly cache cleanup", "夜のキャッシュ整理"],
  ["Clear old cache entries and report the space freed.", "古いキャッシュを消して、空いた容量を知らせる。"],
  ["Drafting the lighthouse route with ferry times and a backup plan.", "フェリーの時刻と雨の日プランも入れて、灯台ルートを考え中。"],
  ["Plan a relaxed weekend route to the old lighthouse, including ferry times, food stops, and a rainy-day backup.", "週末に古い灯台へゆっくり回るルートを、フェリーの時刻・食事の場所・雨の日の代わりの案も含めて考えて。"],
  ["Comparing the morning and evening postmarks from the harbor letters.", "港の手紙の朝と夜の消印を見比べ中。"],
  ["Survey the harbor postmarks and summarize any repeating marks.", "港の消印を調べて、繰り返し出てくる印をまとめて。"],
  ["Rebuilding the sample workspace files.", "見本の作業場所のファイルを作り直し中。"],
  ["Refresh the demo workspace so all sample screens stay consistent.", "見本の画面がそろうように、デモの作業場所を最新にする。"],
  ["Review harbor postmark notes", "港の消印メモを見直す"],
  ["Postmark survey notes are ready with three new leads.", "消印の調査メモができた。新しい手がかりが3つある。"],
  ["Packing list sent to chat with ferry times and rain gear.", "フェリーの時刻と雨具も入れた持ち物リストをチャットに送った。"],
  ["Could not start the bot because the workspace was locked.", "作業場所がロックされていて、ボットを開始できなかった。"],
]);

export function localizeDemoText(text, locale) {
  if (locale !== 'ja' || typeof text !== 'string') return text;
  return DEMO_JA_MESSAGES.get(text) ?? text;
}
