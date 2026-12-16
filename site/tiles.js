// 磚塊清單：只放首頁上的連結資料，改這裡不會影響其他功能。
// 欄位：id 唯一代號、name 名稱、desc 說明、url 網址（http/https，空白表示尚未設定）、
//       grp 分類、icon 圖示（clock flow bot chart doc db folder note gear mail cal link）、
//       emo 選填，emoji 圖示（有填就取代 icon），
//       c 顏色（預設 #2563eb #e11d48 #16a34a #f59e0b #7c3aed #52525b，也可填任何 #rrggbb）、
//       nt 選填，false＝在目前分頁開啟（不填＝另開新分頁）、st 狀態（ok 可使用、build 建置中）、
//       hide 選填，true＝首頁不顯示（資料保留，改成 false 或刪掉這欄就恢復；編輯版面時看得到）、
//       hk 選填，右上角狀態小圓點的資料來源：服務狀態的檢查代號陣列（例如 ['diary']），'*'＝全部服務，'tasks'＝排程清單
window.PORTAL_TILES=[
 {id:'today',name:'今天',desc:'今天的行程、打卡、加班與服務狀態一頁看完',url:'https://bowsuuse.com/apps/today/',grp:'公司工作',icon:'chart',c:'#7c3aed',st:'ok',hk:['punch_bot','overtime_bot']},
 {id:'diary',name:'專案行程',desc:'公司行程表：今天起 35 天的專案',url:'https://bowsuuse.com/diary/',grp:'公司工作',icon:'cal',c:'#2563eb',st:'ok',hk:['diary','diary_web']},
 {id:'stocks',name:'台股',desc:'長線存股、短線選股、我的持股與關注（篩選參考，不是買賣建議）',url:'https://bowsuuse.com/apps/stocks/long/',grp:'理財',icon:'chart',c:'#e11d48',st:'ok',nt:false},
 {id:'rdp',name:'遠端桌面',desc:'從瀏覽器連回家裡電腦（Cloudflare Access 保護）',url:'https://purple-sky-0a0f.cloudflareaccess.com/',grp:'常用服務',icon:'link',c:'#52525b',st:'ok',hk:['tunnel']},
 {id:'health',name:'服務狀態',desc:'行程抓取、打卡/加班小幫手、Tunnel 是否正常',url:'https://bowsuuse.com/apps/health/',grp:'常用服務',icon:'gear',c:'#16a34a',st:'ok',hk:'*'},
 {id:'s1',name:'排程任務',desc:'私人電腦排程的上次／下次執行與結果（唯讀）',url:'https://bowsuuse.com/apps/tasks/',grp:'自動化',icon:'clock',c:'#2563eb',st:'ok',nt:false,hk:'tasks'},
 {id:'s2',name:'工作流程',desc:'串接多個步驟的自動化流程',url:'',grp:'自動化',icon:'flow',c:'#2563eb',st:'ok',hide:true},
 {id:'s3',name:'AI 助理',desc:'用對話執行常用指令',url:'https://claude.ai',grp:'自動化',icon:'bot',c:'#7c3aed',st:'ok'},
 {id:'s4',name:'資料儀表板',desc:'關鍵數字一覽',url:'',grp:'資料與報表',icon:'chart',c:'#16a34a',st:'build',hide:true},
 {id:'s5',name:'報表產生器',desc:'自動彙整每週報表',url:'',grp:'資料與報表',icon:'doc',c:'#16a34a',st:'build',hide:true},
 {id:'s6',name:'資料庫',desc:'原始資料與匯入紀錄',url:'',grp:'資料與報表',icon:'db',c:'#16a34a',st:'ok',hide:true},
 {id:'s7',name:'檔案整理',desc:'自動分類與重新命名檔案',url:'',grp:'工具',icon:'folder',c:'#f59e0b',st:'ok',hide:true},
 {id:'s8',name:'筆記',desc:'想法與待辦',url:'',grp:'工具',icon:'note',c:'#f59e0b',st:'ok',hide:true},
 {id:'s9',name:'設定',desc:'帳號、金鑰與連線',url:'',grp:'工具',icon:'gear',c:'#52525b',st:'ok',hide:true},
 {id:'s10',name:'郵件',desc:'收件匣與自動回覆規則',url:'https://mail.google.com',grp:'常用服務',icon:'mail',c:'#e11d48',st:'ok'},
 {id:'s11',name:'行事曆',desc:'今天的行程',url:'https://calendar.google.com',grp:'常用服務',icon:'cal',c:'#e11d48',st:'ok'}
];
