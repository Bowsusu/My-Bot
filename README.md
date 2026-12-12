# 數位工作艙（Digital Cockpit）

靜態入口首頁，以 Cloudflare Pages 連 Git 部署，無需建置。

## 資料夾結構

```
site/                 ← Cloudflare Pages 輸出目錄（部署的就是這個資料夾）
  index.html          入口首頁（只負責連結各功能）
  portal.css          首頁樣式
  portal.js           首頁邏輯
  tiles.js            首頁磚塊清單（要改預設連結只改這個檔）
  punch-status.*      首頁今日打卡列
  health-badge.*      首頁服務狀態列（連到 apps/health/）
  apps/               各功能各自一個資料夾，彼此獨立
    <功能名稱>/index.html
    health/           服務狀態頁（私人電腦每 10 分鐘上傳到 /api/health）
src/                  /api/* 的 Worker：features/ 各功能一個檔（punch-status.js、health.js）
scripts/ci/           自動檢查腳本（不會部署）
test/                 Worker 與檢查腳本的離線測試（不會部署）
.github/workflows/    GitHub Actions：ci.yml 自動檢查
```

## 新增功能

1. 在 `site/apps/` 下建立新資料夾，例如 `site/apps/report/index.html`。
2. 在 `tiles.js` 加一筆，網址填 `/apps/report/`。
3. 推上 GitHub，Cloudflare Pages 會自動重新部署。

## 自動檢查（CI）

每次開 PR、或推送到 main，GitHub Actions（`.github/workflows/ci.yml`）會自動跑四項檢查，全部離線、用假資料，不需要任何機密。到 PR 頁面最下面看綠勾／紅叉；紅叉點「Details」看是哪一步：

| 步驟 | 檢查什麼 | 失敗代表 |
|---|---|---|
| 1. 敏感內容掃描 | 所有檔案有沒有疑似 Token、金鑰、寫死的密碼、私人電腦路徑、Email、公開 IP、公司相關關鍵字；`.env`、`state/`、`logs/` 等檔案不可出現 | 有東西不該放進公開 repo。若已推上 GitHub，權杖要立刻作廢換新 |
| 2. JS 語法檢查 | `site/`、`src/` 每個 JS 檔 | 網頁或 Worker 會整個壞掉 |
| 3. 磚塊資料檢查 | `site/tiles.js`：id 不重複、網址要 `https://` 或空白、顏色 `#rrggbb`、狀態 `ok`／`build`、圖示存在 | 首頁磚塊顯示不正常 |
| 4. Worker 測試 | Access JWT 驗證（簽發者、exp、nbf、只收 RS256、AUD、簽章）、未授權回 403、`/api/today`、`/api/health`、`/api/punch-status` 回應格式、上傳權杖 | API 行為和預期不同 |

在自己電腦跑（需要 Node 22，不用安裝任何套件）：

```
node scripts/ci/scan-sensitive.mjs
node scripts/ci/check-syntax.mjs
node scripts/ci/check-tiles.mjs
node --test "test/*.test.mjs"
```

公司關鍵字只以 SHA-256 雜湊存在 `scripts/ci/scan-sensitive.mjs`（避免把公司名稱寫進公開 repo），新增方式寫在該檔案開頭。

## 安全

- 此儲存庫為公開，任何帳號、密碼、Token、公司內部網址都不可提交（`.gitignore` 已排除 `.env`）。
- 之後若有需要登入或涉及公司系統的功能，請用 Cloudflare Access 保護該路徑。
