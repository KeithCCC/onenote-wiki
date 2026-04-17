# FMI OneNote Wiki RAG

Teams から FMI の共有 Wiki 用 OneNote を RAG 検索するための TypeScript 実装です。

## Architecture

- Microsoft Graph delegated access で専用閲覧ユーザーが参照できる OneNote ページを取得します。
- ページ HTML をテキスト化し、見出し境界を優先してチャンク化します。
- Azure OpenAI で embedding と回答生成を行います。
- Azure AI Search にチャンク、メタデータ、ベクトルを保存し、hybrid search で検索します。
- Bot Framework の Teams endpoint は `/api/messages`、直接 API は `/api/ask`、手動同期は `/api/sync` です。

## Setup

1. `.env.example` を `.env` にコピーし、値を設定します。
2. Entra ID で delegated permission として `Notes.Read`, `offline_access`, `User.Read` を許可します。
3. 対象の共有 Wiki OneNote を専用閲覧ユーザーへ共有します。
4. 初回だけ Graph delegated token cache を作成します。

```powershell
npm install
npm run auth
npm run sync
npm run dev
```

Teams Bot の messaging endpoint は次の URL に設定します。

```text
https://<public-host>/api/messages
```

ローカルで Teams から試す場合は dev tunnel/ngrok などで `PORT=3978` を公開してください。

## Configuration

- `ONENOTE_NOTEBOOK_IDS`: 対象 notebook ID の comma-separated allowlist。空なら専用閲覧ユーザーが見える notebook を対象にします。
- `ONENOTE_SECTION_IDS`: 対象 section ID の comma-separated allowlist。
- `INGESTION_INTERVAL_MINUTES`: 定期同期間隔。既定は 60 分です。
- `AZURE_KEY_VAULT_URL`: 設定すると、`AZURE_OPENAI_API_KEY=kv:secret-name` の形式で Key Vault secret を参照できます。

## Operational Notes

- OneNote 本文全文はアプリログに出しません。
- Graph 429/5xx は指数バックオフで再試行します。
- `.data/ingestion-state.json` にページ単位の `lastModifiedTime`, `contentHash`, indexed chunk IDs を保存し、未変更ページの再 embedding を避けます。
- MVP では OneNote 添付ファイルの中身 OCR/全文抽出は行いません。添付ファイル名は検索対象テキストに含めます。

## API

```http
POST /api/ask
Content-Type: application/json

{ "question": "VPN手順はどこですか？" }
```

```http
POST /api/sync
```

## Tests

```powershell
npm test
npm run build
```
