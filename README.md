# ChatGPT Clone (Cloudflare Workers AI + D1)

ログイン不要のシンプルなChatGPT風チャットアプリ。Cloudflare Workers AI（LLM）とD1（会話履歴の永続化）で構築。

## 構成

- `src/index.js` — Workers本体（API + 静的アセット配信）
- `public/index.html` — チャットUI（フロントエンド）
- `schema.sql` — D1のテーブル定義
- `wrangler.toml` — Cloudflare設定

## セットアップ

1. 依存関係をインストール

   ```bash
   npm install
   ```

2. D1データベースを作成

   ```bash
   npx wrangler d1 create chatgpt_clone_db
   ```

   出力された `database_id` を `wrangler.toml` の `REPLACE_WITH_D1_DATABASE_ID` に貼り付ける。

3. スキーマを適用

   ```bash
   npx wrangler d1 execute chatgpt_clone_db --file=./schema.sql
   ```

   ローカル開発用には `--local` を付ける。

4. ローカル起動

   ```bash
   npm run dev
   ```

5. デプロイ

   ```bash
   npm run deploy
   ```

## 使用モデル

Cloudflare Workers AI の `@cf/meta/llama-3.1-8b-instruct`（`src/index.js` の `MODEL` で変更可能）。

## API

- `GET /api/conversations` — 会話一覧
- `POST /api/conversations` — 新規会話作成
- `DELETE /api/conversations/:id` — 会話削除
- `GET /api/conversations/:id/messages` — メッセージ一覧
- `POST /api/conversations/:id/messages` — メッセージ送信（AI応答を生成しD1に保存）
