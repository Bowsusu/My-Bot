// 磚塊清單：只放首頁上的連結資料，改這裡不會影響其他功能。
// 欄位：id 唯一代號、name 名稱、desc 說明、url 網址（http/https，空白表示尚未設定）、
//       grp 分類、icon 圖示（clock flow bot chart doc db folder note gear mail cal link）、
//       emo 選填，emoji 圖示（有填就取代 icon），
//       c 顏色（預設 #2563eb #e11d48 #16a34a #f59e0b #7c3aed #52525b，也可填任何 #rrggbb）、
//       nt 選填，false＝在目前分頁開啟（不填＝另開新分頁）、st 狀態（ok 可使用、build 建置中）
window.PORTAL_TILES=[
 {id:'today',name:'今天',desc:'今天的行程、打卡、加班與服務狀態一頁看完',url:'https://bowsuuse.com/apps/today/',grp:'公司工作',icon:'chart',c:'#7c3aed',st:'ok'},
 {id:'diary',name:'專案行程',desc:'公司行程表：今天起 35 天的專案',url:'https://diary-bot.n91207.workers.dev/',grp:'公司工作',icon:'cal',c:'#2563eb',st:'ok'},
 {id:'rdp',name:'遠端桌面',desc:'從瀏覽器連回家裡電腦（Cloudflare Access 保護）',url:'https://purple-sky-0a0f.cloudflareaccess.com/',grp:'常用服務',icon:'link',c:'#52525b',st:'ok'},
 {id:'health',name:'服務狀態',desc:'行程抓取、打卡/加班小幫手、Tunnel 是否正常',url:'https://bowsuuse.com/apps/health/',grp:'常用服務',icon:'gear',c:'#16a34a',st:'ok'},
 {id:'s1',name:'排程任務',desc:'查看與管理定時執行的腳本',url:'',grp:'自動化',icon:'clock',c:'#2563eb',st:'ok'},
 {id:'s2',name:'工作流程',desc:'串接多個步驟的自動化流程',url:'',grp:'自動化',icon:'flow',c:'#2563eb',st:'ok'},
 {id:'s3',name:'AI 助理',desc:'用對話執行常用指令',url:'https://claude.ai',grp:'自動化',icon:'bot',c:'#7c3aed',st:'ok'},
 {id:'s4',name:'資料儀表板',desc:'關鍵數字一覽',url:'',grp:'資料與報表',icon:'chart',c:'#16a34a',st:'build'},
 {id:'s5',name:'報表產生器',desc:'自動彙整每週報表',url:'',grp:'資料與報表',icon:'doc',c:'#16a34a',st:'build'},
 {id:'s6',name:'資料庫',desc:'原始資料與匯入紀錄',url:'',grp:'資料與報表',icon:'db',c:'#16a34a',st:'ok'},
 {id:'s7',name:'檔案整理',desc:'自動分類與重新命名檔案',url:'',grp:'工具',icon:'folder',c:'#f59e0b',st:'ok'},
 {id:'s8',name:'筆記',desc:'想法與待辦',url:'',grp:'工具',icon:'note',c:'#f59e0b',st:'ok'},
 {id:'s9',name:'設定',desc:'帳號、金鑰與連線',url:'',grp:'工具',icon:'gear',c:'#52525b',st:'ok'},
 {id:'s10',name:'郵件',desc:'收件匣與自動回覆規則',url:'https://mail.google.com',grp:'常用服務',icon:'mail',c:'#e11d48',st:'ok'},
 {id:'s11',name:'行事曆',desc:'今天的行程',url:'https://calendar.google.com',grp:'常用服務',icon:'cal',c:'#e11d48',st:'ok'}
];
