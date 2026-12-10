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
const fixC=c=>COLORS.includes(c)?c:(OLD[c]||COLORS[0]);
const SAMPLE=Array.isArray(window.PORTAL_TILES)?window.PORTAL_TILES:[];
const KEY='portal.tiles.v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
const clone=a=>JSON.parse(JSON.stringify(a));
let tiles=load(),editing=false,cur=null,pickIcon='link',pickC=COLORS[0];
const $=id=>document.getElementById(id);
const SEEN='portal.tiles.seen';
// 讀取已存的磚塊；tiles.js 之後新增的預設磚塊（id 沒出現過）會自動補到清單後面，使用者刪掉的不會再跑回來。
function load(){let v=null,seen=null;try{v=JSON.parse(localStorage.getItem(KEY))}catch(e){}try{seen=JSON.parse(localStorage.getItem(SEEN))}catch(e){}
 const ids=SAMPLE.map(t=>t.id);try{localStorage.setItem(SEEN,JSON.stringify(ids.concat(Array.isArray(seen)?seen.filter(i=>!ids.includes(i)):[])))}catch(e){}
 if(!Array.isArray(v))return clone(SAMPLE);
 if(!Array.isArray(seen))seen=v.map(t=>t.id);
 const add=SAMPLE.filter(t=>!seen.includes(t.id)&&!v.some(x=>x.id===t.id));
 if(add.length){v=v.concat(clone(add));try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}
 return v.map(t=>Object.assign(t,{c:fixC(t.c)}))}
function save(){try{localStorage.setItem(KEY,JSON.stringify(tiles))}catch(e){}}
function svg(k){return '<svg viewBox="0 0 24 24">'+(ICONS[k]||ICONS.link)+'</svg>'}
function groups(list){const g=[];list.forEach(t=>{if(!g.includes(t.grp))g.push(t.grp)});return g}
function render(){
 const q=$('q').value.trim().toLowerCase();
 const list=tiles.filter(t=>!q||(t.name+' '+t.desc+' '+t.grp).toLowerCase().includes(q));
 const gs=groups(list);
 let h=gs.map(g=>{
  const its=list.filter(t=>t.grp===g);
  return '<section class="grp"><div class="gh"><h2>'+esc(g)+'</h2><span>'+its.length+' 項</span></div><div class="grid">'+its.map(tile).join('')+(editing?'<button class="add" type="button" data-add="'+esc(g)+'">＋ 新增到「'+esc(g)+'」</button>':'')+'</div></section>';
 }).join('');
 if(!list.length)h='<p class="empty">'+(q?'找不到「'+esc(q)+'」相關的項目':'還沒有任何磚塊，按「編輯版面」再「新增磚塊」開始')+'</p>';
 $('board').innerHTML=h;
 const b=tiles.filter(t=>t.st==='build').length,n=tiles.filter(t=>!safeUrl(t.url)).length;
 $('meta').textContent=tiles.length+' 個項目 · '+groups(tiles).length+' 個分類'+(b?' · '+b+' 個建置中':'')+(n?' · '+n+' 個尚未設定連結':'');
}
function tile(t){
 const u=safeUrl(t.url);
 const cs=' style="--c:'+esc(t.c)+'"';
 const inner='<span class="ic">'+svg(t.icon)+'</span><b>'+esc(t.name)+'</b><p>'+esc(t.desc)+'</p>'+
  (t.st==='build'?'<span class="tag b">建置中</span>':(!u?'<span class="tag n">尚未設定連結</span>':''));
 if(editing)return '<div class="tile"'+cs+'>'+inner+'<div class="tools"><button type="button" data-edit="'+esc(t.id)+'">編輯</button><button type="button" data-up="'+esc(t.id)+'" aria-label="往前移">←</button><button type="button" data-down="'+esc(t.id)+'" aria-label="往後移">→</button></div></div>';
 if(u)return '<a class="tile"'+cs+' href="'+esc(u)+'" target="_blank" rel="noopener">'+inner+'</a>';
 return '<a class="tile"'+cs+' href="#" data-edit="'+esc(t.id)+'" title="尚未設定連結，點一下設定">'+inner+'</a>';
}
function openForm(t,grp){
 cur=t||null;
 $('dlgT').textContent=t?'編輯磚塊':'新增磚塊';
 $('fName').value=t?t.name:'';$('fDesc').value=t?t.desc:'';$('fUrl').value=t?t.url:'';
 $('fGrp').value=t?t.grp:(grp||groups(tiles)[0]||'');$('fSt').value=t?t.st:'ok';
 pickIcon=t?t.icon:'link';pickC=t?t.c:COLORS[0];
 $('fDel').hidden=!t;
 $('grpList').innerHTML=groups(tiles).map(g=>'<option value="'+esc(g)+'">').join('');
 drawPick();$('dlg').showModal();
}
function drawPick(){
 $('fIcons').innerHTML=Object.keys(ICONS).map(k=>'<button type="button" data-ic="'+k+'" class="'+(k===pickIcon?'on':'')+'" aria-label="'+k+'">'+svg(k)+'</button>').join('');
 $('fSw').innerHTML=COLORS.map(c=>'<button type="button" data-c="'+c+'" style="--c:'+c+'" class="'+(c===pickC?'on':'')+'" aria-label="顏色 '+c+'"></button>').join('');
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
$('fIcons').addEventListener('click',e=>{const b=e.target.closest('[data-ic]');if(b){pickIcon=b.dataset.ic;drawPick()}});
$('fSw').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){pickC=b.dataset.c;drawPick()}});
$('fCancel').onclick=()=>$('dlg').close();
$('fDel').onclick=()=>{if(cur){tiles=tiles.filter(t=>t!==cur);save();render()}$('dlg').close()};
$('frm').addEventListener('submit',e=>{
 e.preventDefault();
 const v={name:$('fName').value.trim(),desc:$('fDesc').value.trim(),url:$('fUrl').value.trim(),grp:$('fGrp').value.trim()||'未分類',icon:pickIcon,c:pickC,st:$('fSt').value};
 if(!v.name)return;
 if(cur)Object.assign(cur,v);else tiles.push(Object.assign({id:'t'+Date.now().toString(36)},v));
 save();render();$('dlg').close();
});
$('ioBtn').onclick=()=>{$('ioTxt').value=JSON.stringify(tiles,null,1);$('ioMsg').textContent='';$('io').showModal()};
$('ioClose').onclick=()=>$('io').close();
$('ioCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('ioTxt').value);$('ioMsg').textContent='已複製'}catch(e){$('ioTxt').select();$('ioMsg').textContent='無法自動複製，內容已選取，請手動複製'}};
$('ioApply').onclick=()=>{try{const v=JSON.parse($('ioTxt').value);if(!Array.isArray(v))throw 0;tiles=v.filter(t=>t&&t.name).map((t,i)=>({id:String(t.id||'i'+i),name:String(t.name),desc:String(t.desc||''),url:String(t.url||''),grp:String(t.grp||'未分類'),icon:ICONS[t.icon]?t.icon:'link',c:fixC(t.c),st:t.st==='build'?'build':'ok'}));save();render();$('ioMsg').textContent='已套用 '+tiles.length+' 個項目'}catch(e){$('ioMsg').textContent='格式不正確，請貼上從這裡複製出來的內容'}};
tick();setInterval(tick,15000);render();
}
