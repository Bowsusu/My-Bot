# 數位工作艙（Digital Cockpit）

入口首頁 https://bowsuuse.com 。Cloudflare Workers（靜態網站＋`/api/*`）連 GitHub 部署：merge 到 main 後自動部署，無需建置。
整個網站在 Cloudflare Access 後面；API 另外驗證 Access JWT。

> 私人電腦上的小幫手程式在私有 repo `Bowsusu/My-Bot-private`，**不可**放進這個公開 repo。

## 資料夾結構

```
wrangler.jsonc        Workers 設定：site/ 是靜態網站、/api/* 交給 src/worker.js、KV、diary-bot service binding
site/                 靜態網站（部署的就是這個資料夾）
  index.html          入口首頁（只負責連結各功能）
  portal.css/.js      首頁磚塊（排序、編輯、自訂顏色與 emoji）
  tiles.js            首頁磚塊清單（要改預設連結只改這個檔；hide 隱藏、hk 狀態圓點來源）
  tile-badges.*       磚塊右上角狀態小圓點（讀 /api/health、/api/tasks）
  home-dash.css/.js   首頁上半部「今天」摘要（讀 /api/today）
  punch-status.*      首頁「今日打卡」列（讀 /api/punch-status）
  health-badge.*      首頁「服務狀態」列（讀 /api/health，連到 apps/health/）
  office/             首頁「辦公室模式」：虛擬辦公室（office-state.js 狀態判斷、office-art.js 角色圖、office-weather.js 窗外天氣、office.js 畫面、office.css）
  cockpit.css         全站共用風格（三種風格；和 diary-bot 的同一份，改一邊要同步）
  cockpit-nav.js      全站共用導覽列＋風格切換（同上）
  tabbar.css/.js      手機底部分頁列（今天／行程／加班／辦公室／更多，寬度 ≥ 900px 不顯示；頁面載入這兩支就有，拿掉就恢復原樣）
  _headers            安全標頭（禁止 iframe 嵌入、只走 HTTPS 等）
  apps/               各功能各自一個資料夾，彼此獨立
    today/            「今天」儀表板（讀 /api/today；now-card.js 現在卡、PWA manifest＋sw.js）
  icons/              主畫面圖示（PWA）
    health/           服務狀態頁（讀 /api/health）
    tasks/            排程任務頁（讀 /api/tasks，唯讀）
    more/             「更多」頁（手機分頁列的第 5 格：服務狀態一覽、其他功能 3×3、加入主畫面提示）
src/                  /api/* 的 Worker
  worker.js           路由：先驗證 Access，再分給各功能
  lib/access.js       Cloudflare Access JWT 驗證（fail closed）
  lib/upload-auth.js  私人電腦上傳用權杖（Access 之外的第二道保護）
  features/punch-status.js  今日打卡狀態（KV）
  features/health.js        服務狀態（KV）
  features/tasks.js         排程任務清單（KV，網頁只能讀）
  features/today.js         「今天」儀表板資料彙整
scripts/ci/           自動檢查腳本（不會部署）
test/                 Worker 與檢查腳本的離線測試（不會部署）
.github/workflows/    GitHub Actions：ci.yml 自動檢查
```

## API（全部需要 Cloudflare Access）

| 路徑 | 用途 | 誰寫入 |
|---|---|---|
| `GET /api/punch-status`、`PUT` | 今日上／下班打卡時間 | 私人電腦打卡小幫手（PUT 需上傳權杖） |
| `GET /api/health`、`PUT` | 各服務燈號、最近變化、開機檢查細項 | 私人電腦健康監控，每 10 分鐘（PUT 需上傳權杖） |
| `GET /api/tasks`、`PUT` | 私人電腦工作排程器的唯讀清單（啟用、觸發、上次／下次、結果）；**沒有修改排程的 API** | 私人電腦健康監控，排程有變或每 30 分鐘（PUT 需上傳權杖） |
| `GET /api/today?date=YYYY-MM-DD` | 「今天」儀表板：打卡＋服務狀態＋行程與加班 | 只讀 |
| `GET /api/widget` | iPhone 主畫面小工具（Scriptable）：今天專案＋打卡時間，只含畫面要的欄位 | 只讀；只能 GET；收小工具專用服務權杖（`WIDGET_CLIENT_IDS`，Access 應用 AUD＝`ACCESS_AUD_WIDGET`）或本人登入。小工具權杖用在其他路由一律 403 |
| `GET /api/widget/stocks` | 關注股價小工具（Scriptable）：關注清單前 6 檔價格與漲跌、更新時間、已觸發提醒的持股名稱（不含成本、張數） | 和 `/api/widget` 同一套驗證與小工具權杖；只能 GET |
| `GET /api/stocks/market/meta`、`GET /api/stocks/market`、`PUT` | 台股全市場快照（收盤價、均線、量能、走勢、傾向、參考價位），約 1.2 MB；先讀 meta 看日期 | 私人電腦收盤後上傳（PUT 需上傳權杖）；**篩選參考資料，不是買賣建議** |
| `GET /api/stocks/user` | 台股：選股設定組、持股、關注清單、盤中價格、提醒狀態 | 只讀 |
| `PUT /api/stocks/presets`、`holdings`、`watch` | 頁面存選股設定組、持股、關注清單（欄位與長度都會清理；持股最多 100、關注最多 50） | 本人登入（Access）。資料只在 KV，不進 repo |
| `PUT /api/stocks/quotes`、`alerts` | 私人電腦上傳盤中價格（關注＋持股）、持股提醒狀態；**內容沒變不寫 KV** | 需上傳權杖 |

## 「今天」儀表板

- 頁面：`site/apps/today/`（https://bowsuuse.com/apps/today/），首頁上半部的摘要 `site/home-dash.js` 讀同一份資料。
- 資料：`src/features/today.js` 合併三個來源後由 `/api/today` 回傳：
  1. 今日打卡（本 Worker 的 KV `punch:status`，日期不是今天就不顯示）
  2. 服務狀態（KV `health:status`）
  3. 行程與加班：透過 **Service Binding** 呼叫行程頁 Worker `diary-bot` 的 `TodayApi.today(日期)`（`wrangler.jsonc` 的 `services` → binding `DIARY`）。走 Cloudflare 內部連線、不經過網址，所以不需要權杖；diary-bot 那邊的程式在私有 repo。
- diary-bot 沒接或出錯時，打卡與服務狀態照常顯示，只在 `diary_error` 說明原因。
- 最上面「現在」卡（`site/apps/today/now-card.js`）：打卡時段倒數與狀態（未打／已打／今日不用打卡；時段 08:20–08:50、16:45–18:00，和私人電腦打卡小幫手預設相同）、下一場專案（行程表沒有開始時間，顯示日期與幾天後）、待處理加班數量。警告列只在異常時出現。
- 手機 PWA：`manifest.webmanifest`（範圍是整個工作艙 `/`、id 仍是 `/apps/today/`，所以已加到主畫面的不用重裝；首頁、更多、服務狀態、排程頁都連同一份；圖示在 `site/icons/`。行程頁在另一個網域，從 App 點過去會用 App 內瀏覽器打開）、`sw.js` 只快取頁面外殼，不快取 `/api/*`。最後一次成功的資料存在該裝置的 localStorage（`today.last`），離線或連不到時顯示並標「離線・資料時間」。整站在 Access 後面，所以 manifest 用 `crossorigin="use-credentials"`。

## 虛擬辦公室（首頁的辦公室模式）

- 首頁預設顯示虛擬辦公室（科技風、固定深色），右上「列表模式」切回原本的磚塊首頁，列表模式的「辦公室模式」再切回來。模式存在該裝置的 localStorage（`office.view`）。
- 全部在 `site/office/`，只讀 `/api/today`（服務狀態、打卡、行程、加班）和磚塊清單，不改其他功能；不想要時把 `index.html` 裡 office 的 4 支 script 與 css 拿掉即可。
- 員工對應服務狀態檢查：行程秘書 `diary_web`、打卡小幫手 `punch_bot`、加班小幫手 `overtime_bot`、行程抓取員 `diary`、健康巡查員＝整份回報是否在 25 分鐘內。ok＝工作中、warn＝注意、bad＝出狀況、超過 25 分鐘沒回報＝全員灰色「停電」；23:00–07:00 睡覺（加班小幫手、巡查員除外）。名單在 `office-state.js` 的 `STAFF`。
- 角色造型（12-14）：原創角色圖在 `site/office/chars/`（去背 webp，每隻 工作中／睡覺／出狀況 三張）：打卡＝波波隊長（企鵝）、行程抓取＝嘟嘟（小企鵝）、加班＝阿芽（豆芽工人）、巡查員＝小方（安全帽工人）、行程秘書＝慢慢（樹懶）、我＝Bow 自己的指揮官角色（`me-work`，白底影片去背，只有工作中一張）。注意＝工作中的圖加黃色「!」、待命調暗、沒回報變灰。動畫版在 `site/office/chars/anim/`（Bow 用 Gemini 做的影片去背、192px、8fps，系統「減少動態」時改用靜態圖）。對應表在 `office-art.js` 的 `SPRITE`；沒對應圖的角色仍用程式畫的豆子人。
- 牆上面板＝首頁磚塊（行程、服務狀態由員工代表）；預設磚塊有專屬物件（`office-art.js` 的 `OBJECT_OF`），使用者新增的磚塊自動變成發光面板（用它的 emoji 或圖示）。
- 我的座位依今日打卡：有上班卡沒下班卡＝坐著、下班卡＝空椅「已下班」、該打沒打＝「還沒到」、不用打卡＝「今天休假」。旁邊是今日行程面板。
- 窗外依台北時間（清晨 06–09／白天 09–17／黃昏 17–19／夜晚）與天氣（晴、多雲、雨、雷雨）變化。天氣由瀏覽器直接查 Open-Meteo（免費、免金鑰，`credentials: 'omit'`、不帶 referrer），每 30 分鐘一次；點窗戶左上角可選台灣縣市（localStorage `office.city`，預設台北）。
- 測試：`test/office.test.mjs`（時段、天氣代碼、員工狀態、打卡判斷、燈號、角色圖）。

## 家人版股票（媽媽用，/family/stocks/）

- 家人走**另一個網址**（例如 `stock.bowsuuse.com`），有自己的 Access 應用；**不要**把家人加進 bowsuuse.com 的 Access 應用（那裡有打卡、加班、今天、遠端桌面），也不要改共用的「only Bow」原則。
- 伺服器（`src/lib/family.js`、`src/features/stocks-family.js`）三道關：家人 AUD（`ACCESS_AUD_FAMILY`）＋要有 email＋email 在 `FAMILY_EMAILS`。這個網址只有股票：讀全市場快照／K 線圖、讀寫**她自己的**設定、持股、關注；其他路由一律 404。
- 關注股票的止跌／轉強訊號：私人電腦收盤後算好寫到 `stocks:signals:u:<家人代號>`（`PUT /api/stocks/signals?u=`，要上傳權杖），她的頁面最上面用藍色卡片顯示，跟紅色的停利停損提醒分開；只是參考訊號，不是買進建議。
- 資料各自一份：家人的 KV key 是 `stocks:u:<email 雜湊>:presets|holdings|watch`、提醒狀態 `stocks:alerts:u:<雜湊>`，Bow 的 key 不變；盤中價格只回她自己的股票。私人電腦的服務權杖讀 `/api/stocks/user` 會多 `family`（Bow 的瀏覽器看不到），用來一起抓價、檢查她的停利停損（不傳 Telegram，只顯示在她的頁面）。
- 頁面：`site/family/stocks/`（我的股票＝持股＋關注、長線、短線、怎麼用），長線／短線沿用 `/apps/stocks/` 的程式，靠 `window.StocksLinks` 把「加入關注／記錄買進」導回家人版。

### 開通步驟（Bow 做一次）

1. Cloudflare → Workers & Pages → **my-bot** → 設定 → 網域與路由 → 新增「自訂網域」：`stock.bowsuuse.com`。
2. Zero Trust → Access → 應用程式 → 新增 → 自行託管：名稱「家人股票」、網域 `stock.bowsuuse.com`（路徑留空＝整個網址）；工作階段時間建議 1 個月；登入方式只勾 **One-time PIN**；原則**新建**一條「family stocks」（動作 Allow，Include → Emails → 媽媽的 email）。存好後複製這個應用的 **AUD**。
3. my-bot → 設定 → 變數與密碼，新增三個**密碼（Secret）**類型：`FAMILY_HOST`＝`stock.bowsuuse.com`、`ACCESS_AUD_FAMILY`＝上一步的 AUD、`FAMILY_EMAILS`＝媽媽的 email（多位用逗號）。
4. 媽媽手機開 `https://stock.bowsuuse.com` → 輸入 email → 收信拿 6 位數驗證碼 → 登入後「加入主畫面」。
5. 私人電腦（遠端桌面）雙擊 BOT 資料夾裡的 `python\install_stocks_task.cmd` 一次，盤中排程改成每 5 分鐘檢查（私有 repo 同步的那個 PR）。

## 新增功能

1. 在 `site/apps/` 下建立新資料夾，例如 `site/apps/report/index.html`；需要資料就在 `src/features/` 加一個檔、在 `src/worker.js` 加路由。
2. 在 `tiles.js` 加一筆，網址填完整網址 `https://bowsuuse.com/apps/report/`（首頁只接受 `https://` 開頭的網址，CI 也會檢查）。
3. 想在磚塊右上角顯示狀態小圓點：加 `hk`（服務狀態檢查代號陣列，例如 `['diary']`；`'*'` 全部服務；`'tasks'` 排程清單）。綠＝正常、黃＝需要注意、紅＝異常、灰框＝資料過期。
4. 還沒做好的磚塊加 `hide:true`：首頁不顯示（資料、顏色、排序都保留，「編輯版面」看得到，也可在編輯視窗取消隱藏）。沒有網址又沒隱藏，CI 會擋。
5. 開 PR，CI 綠燈後 merge，Cloudflare 會自動重新部署。

## 自動檢查（CI）

每次開 PR、或推送到 main，GitHub Actions（`.github/workflows/ci.yml`）會自動跑四項檢查，全部離線、用假資料，不需要任何機密。到 PR 頁面最下面看綠勾／紅叉；紅叉點「Details」看是哪一步：

| 步驟 | 檢查什麼 | 失敗代表 |
|---|---|---|
| 1. 敏感內容掃描 | 所有檔案有沒有疑似 Token、金鑰、寫死的密碼、私人電腦路徑、Email、公開 IP、公司相關關鍵字；`.env`、`state/`、`logs/` 等檔案不可出現 | 有東西不該放進公開 repo。若已推上 GitHub，權杖要立刻作廢換新 |
| 2. JS 語法檢查 | `site/`、`src/` 每個 JS 檔 | 網頁或 Worker 會整個壞掉 |
| 3. 磚塊資料檢查 | `site/tiles.js`：id 不重複、網址要 `https://`（空白的必須 `hide:true`）、hide／hk 格式、顏色 `#rrggbb`、狀態 `ok`／`build`、圖示存在 | 首頁磚塊顯示不正常 |
| 4. Worker 測試 | Access JWT 驗證（簽發者、exp、nbf、只收 RS256、AUD、簽章）、未授權回 403、`/api/today`、`/api/health`、`/api/tasks`、`/api/punch-status` 回應格式、狀態圓點判斷、上傳權杖 | API 行為和預期不同 |

在自己電腦跑（需要 Node 22，不用安裝任何套件）：

```
node scripts/ci/scan-sensitive.mjs
node scripts/ci/check-syntax.mjs
node scripts/ci/check-tiles.mjs
node --test "test/*.test.mjs"
```

公司關鍵字只以 SHA-256 雜湊存在 `scripts/ci/scan-sensitive.mjs`（避免把公司名稱寫進公開 repo），新增方式寫在該檔案開頭。

## 安全

- 此儲存庫為公開，任何帳號、密碼、Token、公司內部網址、客戶資料都不可提交（`.gitignore` 已排除 `.env`；CI 敏感內容掃描會擋）。
- 機密（`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD`、`PUNCH_UPLOAD_TOKEN`、小工具用的 `ACCESS_AUD_WIDGET`、`WIDGET_CLIENT_IDS`、家人版的 `FAMILY_HOST`、`ACCESS_AUD_FAMILY`、`FAMILY_EMAILS`）用 `npx wrangler secret put` 設定，不寫在檔案裡（見 `wrangler.jsonc` 註解）。
- 整個網站由 Cloudflare Access 保護；`/api/*` 另外驗證 Access JWT（只收 RS256、簽發者完全相符、必須有 exp），沒設定或驗證失敗一律拒絕；寫入再多一道上傳權杖。
- 通過 Access 之後再核對一次身分（`src/lib/owner.js`）：設了密碼 `OWNER_EMAILS`（本人 email，逗號分隔）就只有名單裡的人能用 `/api/*`、`/diary/*`；沒設時只靠 Access 政策。私人電腦的服務權杖只能用小幫手需要的路由，小幫手要呼叫新的路由時，要同時加進 `SERVICE_ALLOWED`。家人網址有自己的名單，不受影響。
- 安全標頭在 `site/_headers`（靜態頁）與 `src/worker.js`（API 回應）。

## 行程頁掛在 /diary/

- `bowsuuse.com/diary/*` 由 `src/features/diary-proxy.js` 先驗證 Access，再透過服務綁定 `DIARY_WEB` 轉給 diary-bot（同網域，手機主畫面 App 點過去不會跳出 App）。diary-bot 要設 `ACCESS_AUD_COCKPIT`（本站 Access 應用的 AUD），它自己處理 `/diary` 前綴。原本的 workers.dev 網址照舊（家人唯讀用）。

## 手機底部分頁列

- `site/tabbar.js`＋`site/tabbar.css`：手機（寬度 < 900px）畫面最下面固定一條分頁列，只負責連結，不改頁面本身。
- iPad（寬度 ≥ 900px 且觸控）：同一條分頁列變成左側 88px 直欄，「風格」按鈕移到直欄最下面；桌機（滑鼠）完全不變。
- 目前載入的頁面：首頁（辦公室）、今天、服務狀態、排程任務、更多。行程頁在 diary-bot（私有 repo），之後同步一份過去。
- `<html data-tab="today">` 指定目前分頁；沒寫就看網址猜。家人唯讀（`data-nav="viewer"`）不顯示。
- 加班角標：`window.CockpitTabbar.badge('ot', 數量)`（今天頁讀 /api/today 後會呼叫）。
- 「更多」頁 `site/apps/more/`：讀 /api/health 顯示各服務燈號，下面 9 格連到月報、客戶、派案匯入、遠端桌面、行事曆、郵件、操作手冊；「風格顏色」打開右上角風格選單，「編輯捷徑」連到 `/#edit`（首頁切到列表並打開編輯版面）。遠端桌面、行事曆、郵件的網址讀 `tiles.js`。
- 「加班」連到行程頁網域的加班頁（diary-bot `/overtime`）；「更多」連到 `/apps/more/`。
- 「今天」頁改成辦公室科技風深色（`html[data-tech]`，和行程頁同一組顏色與網格）。
- 手機版（寬度 < 760px）另由 `site/apps/today/phone.js`＋`phone.css` 照設計稿畫：問候＋服務膠囊、今日打卡、今天專案卡（導航／看專案詳情）、明天一行、待申請加班；桌機版與頂端導覽列在手機上只留「風格」按鈕。phone.js 沒載入或沒資料時自動回到原本版面。
