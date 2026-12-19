# 株式会社Wozzy コーポレートサイト（wozzy.jp）実装依頼

このフォルダの中身をもとに、株式会社Wozzyのコーポレートサイトを実装してください。

## フォルダの中身

- `design/V2.dc.html`：確定したデザイン（Claude のデザインキャンバスで作ったもの）。**見た目・文章・構成はこれが正解**です。独自の HTML 形式（`<x-dc>` や `<helmet>` など）で書かれていますが、中身は普通の HTML とインラインCSSなので、レイアウトと文章をそのまま再現してください
- `assets/`：ロゴ（すべて背景透過のPNG）
  - `wozzy-mark-navy.png`：Wozzyのマーク（濃紺）。デザイン内の `/_blob/50e0ecace8e4f2250480eb0c6bef9d01`
  - `wozzy-logo-navy.png`：Wozzyのロゴ（マーク＋文字、濃紺）。デザイン内の `/_blob/59c11864403b9485972ca9d5566d42b5`
  - `wozzy-mark-white.png` / `wozzy-logo-white.png`：白バージョン（今のデザインでは未使用）
  - `spolynks-mark.svg`：Spolynksのマーク（デザイン内のインラインSVGと同じもの）

## 技術構成

- 静的サイト（1ページ）。DBや認証は不要
- **Tailwind CSS v4** を使い、CLI でビルドして `styles.css` を出力する（CDN版は使わない）
- **Cloudflare Workers（静的アセット）** でホスティングし、GitHub と連携して `main` へのマージで自動デプロイ
- 想定のフォルダ構成：
  ```
  wozzy-site/
  ├─ wrangler.jsonc        # name: "wozzy-site", assets.directory: "./public"
  ├─ package.json          # tailwind のビルドスクリプト
  ├─ src/input.css         # @import "tailwindcss"; と @theme（色・フォント）
  └─ public/
     ├─ index.html
     ├─ styles.css         # ビルド結果
     └─ images/            # assets のロゴ
  ```
- 本番ドメインは `wozzy.jp`（Cloudflare 上で管理中）。`www.wozzy.jp` は `wozzy.jp` へリダイレクトする

## デザインのルール（V2.dc.html から）

- 色
  - 背景 Ghost White `#FEFFFA`、明るいブロック `#F1F3F1`
  - 文字・会社の色 Wozzy Navy `#152242`
  - Spolynks のブロックだけ Spolynks Navy `#092742` と Neon Pear `#D2FA00`
- フォント：Noto Sans JP（400 / 500 / 700）、英字の見出しとSpolynksの文字は Sora（500 / 700）。Google Fonts から読み込む
- 最大幅 1120px、左右の余白 40px（スマホは 20px）
- 各セクションは「左に見出し（240px）・右に中身」の2列。760px 以下で1列に積む
- スマホで崩れないこと（デザイン内の `@media (max-width:760px)` の指定を再現）

## 品質の条件

- `<title>`、`meta description`、OGP（og:title / og:description / og:image）、favicon（Wozzyマーク）を設定
- `lang="ja"`、画像の alt、フォームの label、キーボード操作時のフォーカス表示
- Lighthouse で Performance / Accessibility / SEO がいずれも 90 以上
- ページ内リンク（事業・大切にしていること・お知らせ・会社概要・お問い合わせ）がスムーズに動く

## 実装の前に、ユーザーに確認すること（決まるまでは下の「仮の対応」で進める）

1. **`spolynks.com` のリンク**：ドメインは取得済みか？
   → 仮の対応：`https://wozzy-spot.misty-truth-8681.workers.dev/` にリンクする
2. **「2027年1月 提供開始」とお知らせの日付**：公開時点ではまだ先の予定
   → 仮の対応：Spolynks は「2027年1月 提供開始予定」と書く。お知らせは「株式会社Wozzyのウェブサイトを公開しました。」の1件だけにする（日付は公開日）
3. **お問い合わせフォーム**：送信先の仕組みが必要
   → 仮の対応：フォームは作るが、送信は `mailto:contact@wozzy.jp` に流すか、Cloudflare Workers ＋ Email Routing（`send_email` バインディング）で `contact@wozzy.jp` に転送する案を提示して、ユーザーに選んでもらう
4. **会社概要の [設立年月日]・[以下の住所]・[代表者名]**：登記前なので仮のまま
   → 仮の対応：会社名は「株式会社Wozzy（設立準備中）」とし、未確定の項目は表示しない
5. **プライバシーポリシー**：フッターとフォームにリンクがあるが、本文がない
   → 仮の対応：`/privacy` ページの枠だけ作り、本文は「準備中」とする

## 守ること

- デザインにない要素（アニメーション、装飾、セクションの追加）は入れない
- 文章は V2.dc.html の文言を変えない（上の「仮の対応」で変える部分だけ例外）
- `main` への直接 push はしない。作業用ブランチを切って PR を作る
- 秘密情報（APIトークンなど）をリポジトリに入れない
