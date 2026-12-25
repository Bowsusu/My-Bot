// 首頁的互動邏輯：時鐘、搜尋、編輯版面、匯出匯入。
{
const ICONS={
 flow:'<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M7.5 6H14a3 3 0 0 1 3 3v6.5"/><path d="m14.5 13 2.5 2.5 2.5-2.5"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 chart:'<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4"/><path d="M12 16V8"/><path d="M16 16v-6"/>',
 doc:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
 folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 cal:'<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
 bot:'<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4v4"/><circle cx="9.5" cy="13.5" r="1"/><circle cx="14.5" cy="13.5" r="1"/>',
 db:'<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6"/><path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
 note:'<path d="M5 4h10l4 4v12H5z"/><path d="M9 10h6M9 14h6"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
};
const COLORS=['#2563eb','#e11d48','#16a34a','#f59e0b','#7c3aed','#52525b'];
const OLD={'#8fd3ff':'#2563eb','#ff5c8a':'#e11d48','#7ee0b5':'#16a34a','#ffd166':'#f59e0b','#c3a6ff':'#7c3aed','#ffffff':'#52525b'};
// 顏色：6 個預設以外也可自訂，但只收 #rrggbb（寫進頁面前一律重新驗證，防止塞入其他 CSS/HTML）。
const hex2=n=>('0'+Math.round(+n).toString(16)).slice(-2);
// 使用者輸入：#rrggbb、#rgb、「37, 99, 235」、rgb(37,99,235)、全形逗號或空白分隔；其他一律 null
function normC(v){v=String(v??'').trim();let m=/^#?([0-9a-f]{6})$/i.exec(v);if(m)return '#'+m[1].toLowerCase();
 m=/^#?([0-9a-f]{3})$/i.exec(v);if(m)return '#'+m[1].split('').map(c=>c+c).join('').toLowerCase();
 m=/^(?:rgb\s*\(\s*)?(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*\)?$/i.exec(v);
 if(m&&+m[1]<256&&+m[2]<256&&+m[3]<256)return '#'+hex2(m[1])+hex2(m[2])+hex2(m[3]);return null}
const ok6=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/.test(c);
const fixC=c=>OLD[c]||(ok6(c)?c:(normC(c)||COLORS[0]));
function lum(h){return [1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
// 磚塊的顏色變數：--c 主色、--ci 實心底上的圖示色（自動黑/白）、--ct 平常的圖示色（太淺或太深時依淺色/深色模式調整，維持看得清楚）
function cvars(c){c=fixC(c);const L=lum(c);
 const ct=L>.45?'light-dark(color-mix(in srgb,'+c+' 55%,#000),'+c+')':(L<.03?'light-dark('+c+',color-mix(in srgb,'+c+' 50%,#fff))':c);
 return '--c:'+c+';--ci:'+(L>.4?'#111':'#fff')+';--ct:'+ct}
// Emoji：讓使用者自己輸入，只留第一個 emoji（含膚色、旗子、組合字），不是 emoji 的字一律不收。
const EMO_RE=/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3#*0-9\u{E0020}-\u{E007F}])+$/u;
const EMO_HAS=/\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
function normEmo(v){v=String(v??'').trim();if(!v)return '';
 let g=v;try{if(window.Intl&&Intl.Segmenter)g=[...new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(v)][0].segment}catch(e){}
 return g.length<=16&&EMO_RE.test(g)&&EMO_HAS.test(g)?g:''}
const EMOS=['📅','⏰','📊','📁','📝','📧','🤖','⚙️','🔗','🏠','💼','🏢','🧾','💰','🚗','✈️','🗺️','🔔','✅','⭐','🔒','🖥️','📱','☕'];
const SAMPLE=Array.isArray(window.PORTAL_TILES)?window.PORTAL_TILES:[];
const KEY='portal.tiles.v1';
const DEF={};SAMPLE.forEach(t=>{if(t&&t.id)DEF[t.id]=t});
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
const clone=a=>JSON.parse(JSON.stringify(a));
const SEEN='portal.tiles.seen';  // 一定要放在 load() 之前：放後面的話 load() 讀寫會出錯，刪掉的磚塊每次重新整理都被補回
const MIG='portal.tiles.migrated';  // 單次資料升級紀錄，一樣要在 load() 之前
let tiles=load(),editing=false,cur=null,pickIcon='link',pickEmo='',pickC=COLORS[0],icMode='line';
const $=id=>document.getElementById(id);
// 讀取已存的磚塊；tiles.js 之後新增的預設磚塊（id 沒出現過）會自動補到清單後面，使用者刪掉的不會再跑回來。
// 已有自訂清單、但還沒有「看過哪些」紀錄的裝置：第一次只把目前的預設磚塊全部記成看過，不補任何磚塊（分不出是新的還是刪掉的）。
// 舊裝置股票磚塊（id==='stocks'）若仍連 /apps/stocks/long/，只自動升級一次成 /apps/stocks/，之後使用者自訂的連結不再改寫。
function load(){let v=null,seen=null,mig=null;try{v=JSON.parse(localStorage.getItem(KEY))}catch(e){}try{seen=JSON.parse(localStorage.getItem(SEEN))}catch(e){}try{mig=JSON.parse(localStorage.getItem(MIG))}catch(e){}
 const ids=SAMPLE.map(t=>t.id);try{localStorage.setItem(SEEN,JSON.stringify(ids.concat(Array.isArray(seen)?seen.filter(i=>!ids.includes(i)):[])))}catch(e){}
 const mlist=Array.isArray(mig)?mig:[];
 const needStocks=!mlist.includes('stocks-overview');
 if(needStocks){try{localStorage.setItem(MIG,JSON.stringify(mlist.concat('stocks-overview')))}catch(e){}}
 if(!Array.isArray(v))return clone(SAMPLE);
 if(!Array.isArray(seen))seen=ids;
 let changed=false;
 if(needStocks){v.forEach(t=>{if(t&&t.id==='stocks'&&typeof t.url==='string'&&/^https?:\/\/[^/]+\/apps\/stocks\/long\/?$/i.test(t.url.trim())){t.url=t.url.trim().replace(/\/long\/?$/i,'/');changed=true}})}
 const add=SAMPLE.filter(t=>!seen.includes(t.id)&&!v.some(x=>x.id===t.id));
 if(add.length){v=v.concat(clone(add));changed=true}
 if(changed){try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}
 return v.map(fixT)}
// 舊資料相容：沒有 emo 就用線條圖示；沒有 nt（是否另開新分頁）就維持原本的另開新分頁。
// 預設磚塊之後才接上網址（例如「排程任務」）：已存的那份網址還是空的才補上，使用者自己填過的不動。
function fixT(t){const d=DEF[t.id];if(d&&!safeUrl(t.url)&&safeUrl(d.url)){t.url=d.url;if(d.nt===false)t.nt=false}
 return Object.assign(t,{c:fixC(t.c),emo:normEmo(t.emo),nt:t.nt!==false})}
// 隱藏：使用者在編輯視窗勾過就照使用者的；沒勾過就照 tiles.js 的 hide。只影響顯示，顏色、排序、資料都保留。
const hidden=t=>typeof t.hide==='boolean'?t.hide:!!(DEF[t.id]&&DEF[t.id].hide===true);
function save(){try{localStorage.setItem(KEY,JSON.stringify(tiles))}catch(e){}}
function svg(k){return '<svg viewBox="0 0 24 24">'+(ICONS[k]||ICONS.link)+'</svg>'}
function icon(t){const e=normEmo(t.emo);return e?'<span class="ic emo">'+esc(e)+'</span>':'<span class="ic">'+svg(t.icon)+'</span>'}
function groups(list){const g=[];list.forEach(t=>{if(!g.includes(t.grp))g.push(t.grp)});return g}
function render(){
 const q=$('q').value.trim().toLowerCase();
 const list=tiles.filter(t=>(editing||!hidden(t))&&(!q||(t.name+' '+t.desc+' '+t.grp).toLowerCase().includes(q)));
 const gs=groups(list);
 let h=gs.map(g=>{
  const its=list.filter(t=>t.grp===g);
  return '<section class="grp"><div class="gh"><h2>'+esc(g)+'</h2><span>'+its.length+' 項</span></div><div class="grid">'+its.map(tile).join('')+(editing?'<button class="add" type="button" data-add="'+esc(g)+'">＋ 新增到「'+esc(g)+'」</button>':'')+'</div></section>';
 }).join('');
 if(!list.length)h='<p class="empty">'+(q?'找不到「'+esc(q)+'」相關的項目':'還沒有任何磚塊，按「編輯版面」再「新增磚塊」開始')+'</p>';
 $('board').innerHTML=h;
 const vis=tiles.filter(t=>!hidden(t)),hid=tiles.length-vis.length;
 const b=vis.filter(t=>t.st==='build').length,n=vis.filter(t=>!safeUrl(t.url)).length;
 $('meta').textContent=vis.length+' 個項目 · '+groups(vis).length+' 個分類'+(b?' · '+b+' 個建置中':'')+(n?' · '+n+' 個尚未設定連結':'')+(hid?' · '+hid+' 個已隱藏'+(editing?'':'（編輯版面看得到）'):'');
}
function tile(t){
 const u=safeUrl(t.url);
 const cs=' data-id="'+esc(t.id)+'" style="'+esc(cvars(t.c))+'"';
 const inner=icon(t)+'<b>'+esc(t.name)+'</b><p>'+esc(t.desc)+'</p>'+
  (hidden(t)?'<span class="tag h">已隱藏</span>':t.st==='build'?'<span class="tag b">建置中</span>':(!u?'<span class="tag n">尚未設定連結</span>':''));
 if(editing)return '<div class="tile'+(hidden(t)?' hid':'')+'"'+cs+'>'+inner+'<div class="tools"><button type="button" data-edit="'+esc(t.id)+'">編輯</button><button type="button" data-up="'+esc(t.id)+'" aria-label="往前移">←</button><button type="button" data-down="'+esc(t.id)+'" aria-label="往後移">→</button></div></div>';
 if(u)return '<a class="tile"'+cs+' href="'+esc(u)+'"'+(t.nt===false?'':' target="_blank" rel="noopener"')+'>'+inner+'</a>';
 return '<a class="tile"'+cs+' href="#" data-edit="'+esc(t.id)+'" title="尚未設定連結，點一下設定">'+inner+'</a>';
}
function openForm(t,grp){
 cur=t||null;
 $('dlgT').textContent=t?'編輯磚塊':'新增磚塊';
 $('fName').value=t?t.name:'';$('fDesc').value=t?t.desc:'';$('fUrl').value=t?t.url:'';
 $('fGrp').value=t?t.grp:(grp||groups(tiles)[0]||'');$('fSt').value=t?t.st:'ok';
 $('fNt').checked=t?t.nt!==false:true;$('fHide').checked=t?hidden(t):false;
 pickIcon=t&&ICONS[t.icon]?t.icon:'link';pickEmo=t?normEmo(t.emo):'';pickC=t?fixC(t.c):COLORS[0];icMode=pickEmo?'emo':'line';
 $('fEmo').value=pickEmo;$('fEmo').removeAttribute('aria-invalid');$('fHex').value=pickC;$('fHex').removeAttribute('aria-invalid');
 $('fDel').hidden=!t;
 $('grpList').innerHTML=groups(tiles).map(g=>'<option value="'+esc(g)+'">').join('');
 drawPick();$('dlg').showModal();
}
function drawPick(){
 const emo=icMode==='emo';
 document.querySelectorAll('#fMode [data-mode]').forEach(b=>{const on=b.dataset.mode===icMode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 $('fIcons').hidden=emo;$('fEmoBox').hidden=!emo;
 $('fIcons').innerHTML=Object.keys(ICONS).map(k=>'<button type="button" data-ic="'+k+'" class="'+(!pickEmo&&k===pickIcon?'on':'')+'" aria-label="'+k+'">'+svg(k)+'</button>').join('');
 $('fEmos').innerHTML=EMOS.map(e=>'<button type="button" data-emo="'+esc(e)+'" class="'+(e===pickEmo?'on':'')+'" aria-label="emoji '+esc(e)+'">'+esc(e)+'</button>').join('');
 $('fSw').innerHTML=COLORS.map(c=>'<button type="button" data-c="'+c+'" style="--c:'+c+'" class="'+(c===pickC?'on':'')+'" aria-label="顏色 '+c+'"></button>').join('');
 $('fPick').value=pickC;
 const pv=$('fPv');pv.setAttribute('style',cvars(pickC));pv.innerHTML=icon({emo:pickEmo,icon:pickIcon});
}
function move(id,d){const i=tiles.findIndex(t=>t.id===id);if(i<0)return;const g=tiles[i].grp;let j=i+d;while(j>=0&&j<tiles.length&&tiles[j].grp!==g)j+=d;if(j<0||j>=tiles.length)return;[tiles[i],tiles[j]]=[tiles[j],tiles[i]];save();render()}
function setEdit(v){editing=v;$('editBtn').textContent=v?'完成編輯':'編輯版面';$('editBtn').classList.toggle('on',v);['addBtn','ioBtn','resetBtn'].forEach(i=>$(i).hidden=!v);render()}
function tick(){const d=new Date();$('time').textContent=d.toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false});$('date').textContent=d.toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}

$('q').addEventListener('input',render);
document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement.tagName!=='INPUT'&&document.activeElement.tagName!=='TEXTAREA'&&!document.querySelector('dialog[open]')){e.preventDefault();$('q').focus()}if(e.key==='Escape'&&document.activeElement===$('q')){$('q').value='';render()}});
$('editBtn').onclick=()=>setEdit(!editing);
$('addBtn').onclick=()=>openForm(null);
$('resetBtn').onclick=e=>{const b=e.currentTarget;if(!b.dataset.arm){b.dataset.arm=1;b.textContent='再按一次確認還原';setTimeout(()=>{delete b.dataset.arm;b.textContent='還原範例'},4000);return}delete b.dataset.arm;b.textContent='還原範例';tiles=clone(SAMPLE);save();render()};
$('board').addEventListener('click',e=>{
 const b=e.target.closest('[data-edit],[data-up],[data-down],[data-add]');if(!b)return;
 e.preventDefault();
 if(b.dataset.edit)openForm(tiles.find(t=>t.id===b.dataset.edit));
 else if(b.dataset.up)move(b.dataset.up,-1);
 else if(b.dataset.down)move(b.dataset.down,1);
 else if(b.dataset.add!==undefined)openForm(null,b.dataset.add);
});
$('fIcons').addEventListener('click',e=>{const b=e.target.closest('[data-ic]');if(b){pickIcon=b.dataset.ic;pickEmo='';$('fEmo').value='';drawPick()}});
$('fMode').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(!b)return;icMode=b.dataset.mode;if(icMode==='emo')setTimeout(()=>$('fEmo').focus(),0);drawPick()});
$('fEmos').addEventListener('click',e=>{const b=e.target.closest('[data-emo]');if(b){pickEmo=normEmo(b.dataset.emo);$('fEmo').value=pickEmo;$('fEmo').removeAttribute('aria-invalid');drawPick()}});
$('fEmo').addEventListener('input',e=>{const raw=e.target.value.trim(),v=normEmo(raw);if(raw&&!v){e.target.setAttribute('aria-invalid','true');return}
 e.target.removeAttribute('aria-invalid');pickEmo=v;drawPick()});
$('fEmo').addEventListener('change',e=>{e.target.value=pickEmo;e.target.removeAttribute('aria-invalid')});
$('fSw').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){pickC=b.dataset.c;$('fHex').value=pickC;$('fHex').removeAttribute('aria-invalid');drawPick()}});
$('fPick').addEventListener('input',e=>{const c=normC(e.target.value);if(c){pickC=c;$('fHex').value=c;$('fHex').removeAttribute('aria-invalid');drawPick()}});
$('fHex').addEventListener('input',e=>{const c=normC(e.target.value);if(!c){e.target.setAttribute('aria-invalid','true');return}e.target.removeAttribute('aria-invalid');pickC=c;drawPick()});
$('fCancel').onclick=()=>$('dlg').close();
$('fDel').onclick=()=>{if(cur){tiles=tiles.filter(t=>t!==cur);save();render()}$('dlg').close()};
$('frm').addEventListener('submit',e=>{
 e.preventDefault();
 const v={name:$('fName').value.trim(),desc:$('fDesc').value.trim(),url:$('fUrl').value.trim(),grp:$('fGrp').value.trim()||'未分類',icon:pickIcon,emo:pickEmo,c:fixC(pickC),nt:$('fNt').checked,hide:$('fHide').checked,st:$('fSt').value};
 if(!v.name)return;
 if(cur)Object.assign(cur,v);else tiles.push(Object.assign({id:'t'+Date.now().toString(36)},v));
 save();render();$('dlg').close();
});
$('ioBtn').onclick=()=>{$('ioTxt').value=JSON.stringify(tiles,null,1);$('ioMsg').textContent='';$('io').showModal()};
$('ioClose').onclick=()=>$('io').close();
$('ioCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('ioTxt').value);$('ioMsg').textContent='已複製'}catch(e){$('ioTxt').select();$('ioMsg').textContent='無法自動複製，內容已選取，請手動複製'}};
$('ioApply').onclick=()=>{try{const v=JSON.parse($('ioTxt').value);if(!Array.isArray(v))throw 0;tiles=v.filter(t=>t&&t.name).map((t,i)=>({id:String(t.id||'i'+i),name:String(t.name),desc:String(t.desc||''),url:String(t.url||''),grp:String(t.grp||'未分類'),icon:ICONS[t.icon]?t.icon:'link',emo:normEmo(t.emo),c:fixC(t.c),nt:t.nt!==false,...(typeof t.hide==='boolean'?{hide:t.hide}:{}),st:t.st==='build'?'build':'ok'}));save();render();$('ioMsg').textContent='已套用 '+tiles.length+' 個項目'}catch(e){$('ioMsg').textContent='格式不正確，請貼上從這裡複製出來的內容'}};
tick();setInterval(tick,15000);render();
}
