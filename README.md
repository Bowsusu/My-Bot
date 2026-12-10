# 我的自動化工作站

靜態入口首頁，以 Cloudflare Pages 連 Git 部署，無需建置。

## 資料夾結構

```
site/                 ← Cloudflare Pages 輸出目錄（部署的就是這個資料夾）
  index.html          入口首頁（只負責連結各功能）
  portal.css          首頁樣式
  portal.js           首頁邏輯
  tiles.js            首頁磚塊清單（要改預設連結只改這個檔）
  apps/               各功能各自一個資料夾，彼此獨立
    <功能名稱>/index.html
```

## 新增功能

1. 在 `site/apps/` 下建立新資料夾，例如 `site/apps/report/index.html`。
2. 在 `tiles.js` 加一筆，網址填 `/apps/report/`。
3. 推上 GitHub，Cloudflare Pages 會自動重新部署。

## 安全

- 此儲存庫為公開，任何帳號、密碼、Token、公司內部網址都不可提交（`.gitignore` 已排除 `.env`）。
- 之後若有需要登入或涉及公司系統的功能，請用 Cloudflare Access 保護該路徑。
