# wozzy-site

株式会社Wozzy のコーポレートサイト（https://wozzy.jp）。日本語版と英語版（/en/）があります。Tailwind CSS v4 でビルドした静的サイトを Cloudflare Workers（静的アセット）で配信し、お問い合わせフォームの送信だけを Worker で受けています。

## 構成

```
wozzy-site/
├─ wrangler.jsonc        # Workers の設定（静的アセット ./public、メール送信）
├─ package.json          # ビルド・テストのスクリプト
├─ src/input.css         # @import "tailwindcss"; と @theme（色・フォント）
├─ src/worker.js         # /api/contact だけ受け、ほかは静的アセットを返す
├─ src/contact.js        # お問い合わせの送信（入力チェック・メール送信）
├─ tests/                # npm test（node --test）
├─ public/               # 配信されるファイル
│  ├─ index.html         # トップページ
│  ├─ privacy.html       # /privacy（プライバシーポリシー）
│  ├─ en/                # 英語版（/en/、/en/privacy）。文言を変えたら日本語版と両方直す
│  ├─ styles.css         # ビルド結果（npm run build で生成）
│  ├─ _headers           # レスポンスヘッダー
│  ├─ favicon.ico ほか    # ファビコン
│  └─ images/            # ロゴ・OGP 画像（表示サイズに縮小したもの）
├─ assets/               # ロゴの元データ（配信しない）
└─ design/               # 確定デザイン（V2.dc.html）と実装依頼（PROMPT.md）
```

## 開発

```bash
npm install
```

```bash
npm run watch   # HTML を編集しながら styles.css を自動で作り直す
```

```bash
npm run dev     # ビルドして http://localhost:8787 で Workers と同じ動きを確認
```

HTML のクラスを変えたら `npm run build` で `public/styles.css` を作り直してコミットしてください（デプロイ時もビルドしますが、リポジトリの中身とずれないようにするため）。

## お問い合わせフォーム

フォームの内容は `POST /api/contact` で Worker に送られ、Cloudflare Email Service（`send_email` バインディング `EMAIL`）で `contact@wozzy.jp` に届きます。届いたメールの返信先は、フォームに入力されたメールアドレスです。

- 送り先は `wrangler.jsonc` の `send_email.destination_address` で `contact@wozzy.jp` だけに制限しています（ほかの宛先には送れません）
- 送信元は変数 `CONTACT_FROM`。Email Service に登録済みのドメインのアドレスにします（今は `noreply@spolynks.com`）。`noreply@wozzy.jp` にしたいときは、先に Email Service で wozzy.jp を送信ドメインとして登録する（`_dmarc.wozzy.jp` が無いと `p=reject` の DMARC が足されるので、Google Workspace のメール設定（SPF・DKIM）を確認してから）
- 別サイトからの送信は断る、入力の長さ・形式のチェック、ボット対策の隠し項目あり
- 迷惑な送信が増えたら Turnstile を使う：ウィジェットを作り、秘密 `TURNSTILE_SECRET_KEY` を Worker に設定し、フォームにウィジェットを置く

```bash
npm test
```

## 確認用（dev）に公開

```bash
npx wrangler login
```

```bash
npm run deploy:dev
```

`wozzy-site-dev` という別の Worker として https://wozzy-site-dev.misty-truth-8681.workers.dev に公開されます。本番の `wozzy.jp` には影響しません。

## デプロイ（Cloudflare Workers Builds）

Cloudflare ダッシュボード → Workers & Pages → 作成 → 「Git リポジトリをインポート」でこのリポジトリを選び、次のように設定します。

| 項目 | 値 |
| --- | --- |
| プロジェクト名 | `wozzy-site` |
| 本番ブランチ | `main` |
| ビルドコマンド | `npm run build` |
| デプロイコマンド | `npx wrangler deploy` |

以降は `main` にマージされるたびに自動でデプロイされます。API トークンなどの秘密情報はリポジトリに入れず、Cloudflare 側で管理します。

### ドメイン

- `wozzy.jp`：`wrangler.jsonc` の `routes`（`custom_domain: true`）で、初回デプロイ時に Workers のカスタムドメインとして登録されます。
- `www.wozzy.jp` → `wozzy.jp`：Cloudflare ダッシュボードで設定します。
  1. DNS に `www` の AAAA レコード（値 `100::`、プロキシ有効）を追加
  2. ルール → リダイレクトルール → 「www から apex へリダイレクト」のテンプレート、または次の内容で作成
     - 条件：ホスト名が `www.wozzy.jp` と等しい
     - 転送先（動的）：`concat("https://wozzy.jp", http.request.uri.path)`、クエリ文字列を保持、ステータス 301
