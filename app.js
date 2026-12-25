'use strict';
/* Cutout Animator
   A recording is stored as movement data plus audio clips rather than as video:
     scene.take = { dur, tracks:{itemId:[[t,x,y,s,r,flip,tilt],…]}, voices:[{assetId,t}], fx:[{t,ref}] }
   That keeps a finished scene editable, keeps toolbars out of the picture, works on iPads
   (which can't capture the screen from a web page), and lets export render every frame exactly. */
(() => {
const $=id=>document.getElementById(id);
const W=1280,H=720,MX=300,MY=90,VW=W+MX*2,VH=H+MY*2;
const uid=()=>Math.random().toString(36).slice(2,10);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const fmt=t=>{ t=Math.max(0,t); return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'); };

const PRESETS={
  sky:{name:'Sky',stops:['#6ec3f0','#d8f1fb'],ground:'#7fc06a'},
  sea:{name:'Under the sea',stops:['#1b8fb5','#063a5c'],ground:'#d9c58c'},
  night:{name:'Night',stops:['#0d1440','#32407e'],ground:'#1a2a24',stars:true},
  sunset:{name:'Sunset',stops:['#f2795a','#fcd37a'],ground:'#5a3b4f'},
  grass:{name:'Field',stops:['#bfe7f7','#eff9fd'],ground:'#63a84d',high:true},
  paper:{name:'Paper',stops:['#fbf6e8','#f2e9d2']},
};

let project,undoStack=[],redoStack=[],curId,selId=null,mode='setup',tab='cast';
const imgs=new Map(),hitMaps=new Map();
const blankScene=n=>({id:uid(),pads:[],name:'Scene '+n,backdrop:{type:'preset',id:'sky'},ambience:null,music:null,items:[],take:null});
const newProject=()=>({version:1,name:'My animation',assets:{},cast:[],backdrops:[],pads:[],scenes:[blankScene(1)],mix:{voice:1,ambience:.4,music:.3,fx:.9},wobble:true}); // starting levels: background and music sit under the voice; each scene can be tuned in Preview
const cur=()=>project.scenes.find(s=>s.id===curId)||project.scenes[0];
const sel=()=>cur().items.find(i=>i.id===selId)||null;

function toast(m,ms=3200){ const t=$('toast'); t.textContent=m; t.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>t.hidden=true,ms); }
function ask(title,msg,buttons,input){ return new Promise(res=>{ $('askTitle').textContent=title; $('askMsg').textContent=msg||''; const inp=$('askInput'); inp.hidden=input===undefined; inp.value=input||'';
  const box=$('askBtns'); box.innerHTML=''; box.classList.toggle('tiles',buttons.some(x=>/\btile\b/.test(x[2]||''))); for(const [label,val,cls] of buttons){ const b=document.createElement('button'); if(cls&&/\btile\b/.test(cls)){ const i=label.indexOf(' '),ic=document.createElement('span'),tx=document.createElement('span'); ic.className='ic'; ic.textContent=label.slice(0,i); tx.textContent=label.slice(i+1); b.append(ic,tx); } else b.textContent=label; if(cls) b.className=cls; b.onclick=()=>{ $('askDlg').close(); res(val==='__input'?inp.value:val); }; box.append(b); }
  $('askDlg').oncancel=()=>res(null); $('askDlg').showModal(); if(input!==undefined) inp.focus(); }); }

/* ---------- undo & autosave ---------- */
const snap=()=>JSON.stringify({scenes:project.scenes,cast:project.cast,backdrops:project.backdrops,pads:project.pads,mix:project.mix,shadows:project.shadows!==false});
function checkpoint(){ undoStack.push(snap()); if(undoStack.length>40) undoStack.shift(); redoStack=[]; undoBtns(); }
function restoreSnap(s){ Object.assign(project,JSON.parse(s)); if(project.shadows===true) delete project.shadows; if(!project.scenes.find(x=>x.id===curId)) curId=project.scenes[0].id; selId=null; refreshAll(); dirty(); }
function undo(){ if(mode!=='setup'||!undoStack.length) return; redoStack.push(snap()); restoreSnap(undoStack.pop()); undoBtns(); }
function redo(){ if(mode!=='setup'||!redoStack.length) return; undoStack.push(snap()); restoreSnap(redoStack.pop()); undoBtns(); }
function undoBtns(){ $('undoBtn').disabled=!undoStack.length; $('redoBtn').disabled=!redoStack.length; document.querySelector('.railUndo').disabled=!undoStack.length; document.querySelector('.railRedo').disabled=!redoStack.length; }
/* Phone panels: the rail slides one panel over the stage at a time. */
const DRAWER={cast:'Cutouts',back:'Backdrop',sound:'Sounds',scenes:'Scenes'};
function drawer(k){ const b=document.body; if(!k||b.dataset.drawer===k){ delete b.dataset.drawer; } else { b.dataset.drawer=k; if(k!=='scenes'){ const t=document.querySelector(`.tabs [data-tab=${k}]`); if(t&&!t.classList.contains('on')) t.click(); document.querySelector('#side .drawerTitle').textContent=DRAWER[k]; } }
  $('scrim').hidden=!b.dataset.drawer; document.querySelectorAll('#rail [data-open]').forEach(x=>{ const on=x.dataset.open===b.dataset.drawer; x.classList.toggle('on',on); x.setAttribute('aria-pressed',on); }); if(b.dataset.drawer!=='sound') stopLibPreview(); }
let saveT,thumbT;
function dirty(){ clearTimeout(saveT); saveT=setTimeout(autosave,1200); clearTimeout(thumbT); thumbT=setTimeout(renderScenes,250); }
/* One connection to storage, kept open (opening one for every read made the project list and opening slow on iPads).
   If the browser closes it (it can, when the app has been in the background), the next call opens a fresh one. */
let dbP=null;
const DB=()=>dbP||(dbP=new Promise((res,rej)=>{ const r=indexedDB.open('cutout-animator',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv');
  r.onsuccess=()=>{ const d=r.result; d.onclose=()=>{ dbP=null; }; d.onversionchange=()=>{ d.close(); dbP=null; }; res(d); }; r.onerror=()=>{ dbP=null; rej(r.error); }; r.onblocked=()=>{}; }));
/* ---------- My projects: every project lives in this browser's storage ----------
   'p:<pid>' holds a whole project (pictures and sounds included), 'm:<pid>' a small summary for the list (name, when,
   a little picture), and 'last' which one was open. Backups (.cutz files) are still the way to keep work safe or move it
   to another device. An empty new project isn't stored until something is added to it. */
const kv=async(fn,mode='readonly')=>{ for(let tries=0;;tries++){ let d; try{ d=await DB(); }catch(e){ if(tries<2){ await new Promise(r=>setTimeout(r,200)); continue; } throw e; }
    let t; try{ t=d.transaction('kv',mode); }catch(e){ dbP=null; if(tries<2) continue; throw e; } // the connection had closed: open a new one
    return await new Promise((res,rej)=>{ const st=t.objectStore('kv'); let out; const r=fn(st); if(r) r.onsuccess=()=>{ out=r.result; }; t.oncomplete=()=>res(out); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error); }); } };
const newPid=()=>'P'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const hasStuff=p=>!!(p.cast?.length||p.pads?.length||p.backdrops?.length||p.scenes?.some(s=>s.take||s.items?.length||s.backdrop?.type==='asset'));
/* The list of projects: every summary read in one go. */
async function listProjects(){ try{ const ms=(await kv(st=>st.getAll(IDBKeyRange.bound('m:','m:\uffff'))))||[]; return ms.filter(m=>m&&m.pid).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)); }catch(e){ console.warn(e); return []; } }
async function loadStored(pid){ try{ return await kv(st=>st.get('p:'+pid)); }catch(_){ return null; } }
function projThumb(p){ try{ const s=p.scenes.find(x=>x.items?.length||x.backdrop?.type==='asset')||p.scenes[0],c=document.createElement('canvas'); c.width=240; c.height=135; drawThumb(c,s); return c.toDataURL('image/jpeg',.7); }catch(_){ return ''; } }
let stored=new Set(); // project ids known to be in storage
/* Saves the project that is open at the moment it is called. The record is built straight away, before storage is
   opened, so a save that is still finishing can never write the next project (after switching) under this one's name;
   and saves run one after another, so an older one can't land on top of a newer one. */
let saveChain=Promise.resolve();
function autosave(){ clearTimeout(saveT); const job=saveChain.then(saveNow,saveNow); saveChain=job.catch(()=>{}); return job; }
async function saveNow(){ if(mode!=='setup') return dirty(); if(!project.pid) project.pid=newPid(); const pid=project.pid; if(!stored.has(pid)&&!hasStuff(project)&&unnamed(project.name)) return;
  try{ const now=Date.now(),meta={pid,name:project.name,savedAt:now,scenes:project.scenes.length,thumb:projThumb(project)},rec={...project,assets:cleanAssets(project.assets),scenes:project.scenes,savedAt:now,curId};
    await kv(st=>{ st.put(rec,'p:'+pid); st.put(meta,'m:'+pid); st.put(pid,'last'); },'readwrite'); stored.add(pid); }
  catch(e){ console.warn('autosave',e); if(e&&/quota/i.test(e.name+e.message)) toast('This iPad is running out of space for projects. Back up and delete some old ones in 📁 My projects.',8000); } }
/* Switch projects: the one open now is saved first, then the other is read in (pictures and sounds checked as on Carry on). */
/* If some pictures or sounds can't be read (iPads sometimes can't, just after waking or opening the app), say so plainly
   and offer to try again or reload the app straight back into this project, rather than opening it with gaps. */
const plural=(n,one,many)=>n+' '+(n===1?one:many);
/* First time: Try again or Reload. Once one of those has been tried and it still fails, "Use anyway" appears too, to open
   the project without the missing pieces so it can be fixed (put back or replace them). */
async function loadTrouble(name,n,total,tried){ hideUpdating(); const what=plural(n,'picture or sound','pictures or sounds')+' (out of '+total+')';
  return tried
    ? ask('⚠️ Some of “'+name+'” still won\'t load',what+" still couldn't be read. You can try once more, or use the project anyway and fix it: the missing cutouts, backdrops or sounds will be blank or silent, so add them again or swap in new ones.",[['✏️ Use anyway','carry'],['🔄 Reload the app','reload'],['🔁 Try again','again','primary']])
    : ask('⚠️ Some of “'+name+'” didn\'t load',what+" couldn't be read from this device's storage. This usually happens just after the iPad wakes up, and trying again normally fixes it. Nothing has been lost yet.",[['🔄 Reload the app','reload'],['🔁 Try again','again','primary']]); }
function reloadInto(pid){ try{ sessionStorage.setItem('ca-resume',pid); sessionStorage.setItem('ca-retried',pid); }catch(_){} location.reload(); }
async function openStored(pid){ if(mode!=='setup'||opening) return false; if(project.pid===pid) return true; opening=true; try{ return await openStored1(pid); } finally{ opening=false; } }
async function openStored1(pid){
  try{ await autosave(); }catch(_){}
  let retried=false; try{ retried=sessionStorage.getItem('ca-retried')===pid; sessionStorage.removeItem('ca-retried'); }catch(_){} // came back from Reload the app
  for(let tries=0;;tries++){ busy('Opening your project…',tries?'Trying again…':'',0); let p,missing,failed;
    try{ busyPct(.05); p=await loadStored(pid); if(!p){ hideUpdating(); toast("That project couldn't be found.",3000); return false; } busyPct(.12);
      missing=await settleBlobs(p,f=>busyPct(.12+.38*f)); }catch(e){ hideUpdating(); throw e; }
    if(missing){ const total=Object.keys(p.assets||{}).length,v=await loadTrouble(p.name,missing,total,retried||tries>0);
      if(v==='again'){ await new Promise(r=>setTimeout(r,600)); continue; } if(v==='reload'){ reloadInto(pid); return false; } if(!v) return false; busy('Opening your project…','',.5); }
    failed=await adopt(p,f=>busyPct(.5+.48*f));
    let picTries=retried||tries>0?1:0;
    while(failed.length){ const v=await loadTrouble(p.name,failed.length,Object.keys(p.assets||{}).length,picTries++>0);
      if(v==='reload'){ reloadInto(pid); return false; } if(v!=='again') break;
      busy('Opening your project…','Trying again…',0); const again=failed; failed=[]; let k=0; for(const a of again){ try{ await loadImg(a); }catch(_){ failed.push(a); } busyPct(++k/again.length); } }
    break; }
  busyDone(); stored.add(pid); undoStack=[]; redoStack=[]; undoBtns(); refreshAll(); renderScenes(); $('toast').hidden=true;
  try{ await kv(st=>st.put(pid,'last'),'readwrite'); }catch(_){}
  startPick=false; toast('Opened “'+project.name+'”',1800); return true; }
/* Every new project is named straight away, so it can be found again (and isn't named later after the next child). */
async function askNewName(canCancel,back){ for(;;){ const inp=$('askInput'); inp.maxLength=60; inp.placeholder='e.g. Mia – The Kite in the Tree';
    const p=ask('Name your new project','Put your name and the name of your story, so you can find it again.',[...(canCancel?[['Cancel',null]]:[]),...(back?[['📁 Back to my projects','__back']]:[]),['✓ Start','__input','primary']],'');
    if(!canCancel) $('askDlg').oncancel=e=>e.preventDefault(); // a name is needed: Escape doesn't skip it
    const ok=$('askBtns').querySelector('.primary'),check=()=>{ ok.disabled=unnamed(inp.value); }; check();
    inp.oninput=check; inp.onkeydown=e=>{ if(e.key==='Enter'&&!ok.disabled){ e.preventDefault(); ok.click(); } };
    const v=await p; inp.oninput=inp.onkeydown=null; inp.placeholder='';
    if(v==='__back') return v; if(v!=null&&!unnamed(v)) return v.trim().slice(0,60); if(canCancel) return null; } }
async function newStoredProject(){ const name=await askNewName(true); if(!name) return false; await autosave(); const p=newProject(); p.name=name; await adopt(p); undoStack=[]; redoStack=[]; undoBtns(); refreshAll(); renderScenes(); await autosave(); toast('“'+name+'” started.',2000); return true; }
const ago=t=>{ if(!t) return ''; const d=new Date(t),now=new Date(),same=d.toDateString()===now.toDateString(),y=new Date(now-864e5).toDateString()===d.toDateString(),tm=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}); return same?'Today '+tm:y?'Yesterday '+tm:d.toLocaleDateString([],{day:'numeric',month:'short',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'}); };
let startPick=false; // at start-up nothing is open yet, so the list can't just be closed
async function showProjects(start){ if(start) startPick=true; await autosave(); const list=await listProjects(),box=$('projList'); box.innerHTML='';
  $('projClose').hidden=startPick; $('projDlg').oncancel=e=>{ if(startPick) e.preventDefault(); };
  if(!list.length){ const p=document.createElement('p'); p.className='hint'; p.textContent="No projects yet. Tap ＋ New project to start one, or open a backup file (.cutz) you've saved before."; box.append(p); }
  for(const m of list){ const c=document.createElement('div'),cur=m.pid===project.pid; c.className='projCard btn'+(cur?' cur':''); c.tabIndex=0; c.setAttribute('role','button'); c.setAttribute('aria-label','Open '+m.name);
    if(m.thumb){ const im=new Image(); im.src=m.thumb; im.alt=''; c.append(im); } else { const d=document.createElement('div'); d.className='noPic'; d.textContent='🎬'; c.append(d); }
    const b=document.createElement('b'); b.textContent=m.name||'Untitled'; const sm=document.createElement('small'); sm.textContent=ago(m.savedAt)+(m.scenes?' · '+m.scenes+' scene'+(m.scenes>1?'s':''):''); c.append(b,sm);
    if(cur){ const n=document.createElement('span'); n.className='now'; n.textContent='Open now'; c.append(n); }
    const more=document.createElement('button'); more.className='projMore'; more.textContent='⋯'; more.setAttribute('aria-label','More for '+m.name); more.onclick=e=>{ e.stopPropagation(); projMenu(m); }; c.append(more);
    const go=async()=>{ if(cur){ $('projDlg').close(); return; } $('projDlg').close(); await openStored(m.pid); };
    c.onclick=go; c.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } }; box.append(c); }
  if(!$('projDlg').open) $('projDlg').showModal(); }
async function projMenu(m){ const v=await ask(m.name||'Project',ago(m.savedAt),[['✏️ Rename','ren'],['⧉ Make a copy','copy'],['💾 Backup project','backup','primary'],['🗑 Delete','del','danger'],['Cancel',null]]);
  if(v==='ren'){ const inp=$('askInput'); inp.maxLength=60; const n=await ask('Rename project','',[['Cancel',null],['OK','__input','primary']],m.name||''); if(!n||!n.trim()) return showProjects();
    if(m.pid===project.pid){ project.name=n.trim(); $('projName').value=project.name; await autosave(); } else { const p=await loadStored(m.pid); if(p){ p.name=n.trim(); await kv(st=>{ st.put(p,'p:'+m.pid); st.put({...m,name:p.name},'m:'+m.pid); },'readwrite'); } } return showProjects(); }
  if(v==='copy'){ if(m.pid===project.pid) await autosave(); const p=await loadStored(m.pid); if(!p) return; const pid=newPid(),name=(p.name||'Project')+' (copy)'; p.pid=pid; p.name=name;
    await kv(st=>{ st.put(p,'p:'+pid); st.put({...m,pid,name,savedAt:Date.now()},'m:'+pid); },'readwrite'); stored.add(pid); toast('Copy made: '+name,2500); return showProjects(); }
  if(v==='backup'){ $('projDlg').close(); if(await openStored(m.pid)) saveProject(); return; }
  if(v==='del'){ const ok=await ask('Delete “'+(m.name||'this project')+'”?','It will be gone from this device for good, unless you have a backup file of it.',[['Cancel',null],['Delete',1,'danger']]); if(!ok) return showProjects();
    if(m.pid===project.pid){ // deleting the open one: swap in a blank project first (so nothing saves the old one back), then pick from the list
      clearTimeout(saveT); await adopt(newProject()); project.pid=newPid(); undoStack=[]; redoStack=[]; undoBtns(); refreshAll(); renderScenes(); await deleteStored(m.pid); toast('Deleted.',1500); return showProjects(true); }
    await deleteStored(m.pid); toast('Deleted.',1500); return showProjects(); }
  return showProjects(); }
/* ---------- staying up to date ----------
   iPads keep a tab open for days and bring it back from memory without reloading, so the check made when the page
   loads isn't enough. It also checks every 10 minutes and whenever the app comes back on screen. When the site has a
   newer version: if the app has just come back on screen and nothing is happening, it saves and reloads at once, back
   into the same project; otherwise a small "Update" button appears, so nobody loses a recording or a half-finished step. */
/* A clear "please wait" popup with a progress meter, for opening projects and backups (and updates). */
function busy(title,msg,pct){ $('updTitle').textContent=title; $('updMsg').textContent=msg||'Please wait. Don\'t tap anything for a moment.'; if(pct==null){ $('updFill').style.width=''; $('updPct').textContent=''; showUpdating(true); } else { showUpdating(false); busyPct(pct); } }
function busyPct(f){ const p=Math.max(0,Math.min(100,Math.round(f*100))); $('updFill').style.width=p+'%'; $('updPct').textContent=p+'%'; $('updOverlay').classList.remove('indet'); }
function busyDone(){ busyPct(1); setTimeout(hideUpdating,250); }
let newVer=null;
/* The "Updating…" cover: shown from the moment an update starts until the new version has finished saving itself for
   offline use (counted from the files kept so far), so nothing is tapped half-way. It gives up waiting after a minute,
   or straight away with no internet, so it can never trap anyone. */
// shown in the top layer (a popover), so it sits above any open window such as My projects
function showUpdating(indet){ const o=$('updOverlay'); o.hidden=false; o.classList.toggle('indet',!!indet); document.documentElement.classList.add('updating'); try{ if(o.showPopover&&!o.matches(':popover-open')) o.showPopover(); }catch(_){} }
function hideUpdating(){ const o=$('updOverlay'); o.hidden=true; document.documentElement.classList.remove('updating'); try{ if(o.hidePopover&&o.matches(':popover-open')) o.hidePopover(); }catch(_){} }
async function keptCount(){ try{ const c=await caches.open('ca-'+window.APP_VERSION); return (await c.keys()).length; }catch(_){ return 0; } }
async function filesTotal(){ try{ const j=await (await fetch('version.json?'+Date.now(),{cache:'no-store'})).json(); return j.files||0; }catch(_){ return 0; } }
async function followOfflineCopy(){ if(!('serviceWorker' in navigator)||!window.caches) return hideUpdating();
  let updating=false; try{ updating=sessionStorage.getItem('ca-updating')==='1'; sessionStorage.removeItem('ca-updating'); }catch(_){}
  const total=navigator.onLine?await filesTotal():0, have=await keptCount();
  if(!total||have>=total*.97){ if(updating&&total) { $('updFill').style.width='100%'; await new Promise(r=>setTimeout(r,300)); } return hideUpdating(); }
  const first=!updating&&!navigator.serviceWorker.controller; // first ever visit: a small bar, nothing blocked
  if(updating){ showUpdating(false); $('updTitle').textContent='Updating Cutout Animator…'; } else if(first) $('offBar').hidden=false; else return hideUpdating();
  const t0=Date.now();
  for(;;){ await new Promise(r=>setTimeout(r,400)); const n=await keptCount(),pc=Math.min(100,Math.round(100*n/total));
    $('updFill').style.width=$('offFill').style.width=pc+'%'; $('updPct').textContent=pc+'%'; $('offMsg').textContent='Saving for offline use… '+pc+'%';
    if(n>=total*.97||Date.now()-t0>60000||!navigator.onLine) break; }
  $('offMsg').textContent='✓ Ready to use offline'; setTimeout(()=>{ $('offBar').hidden=true; },2500); hideUpdating(); }
async function checkUpdate(resumed){ if(newVer&&!resumed) return; try{ const r=await fetch('version.json?'+Date.now(),{cache:'no-store'}); if(!r.ok) return; const j=await r.json();
    if(!j.v||j.v===window.APP_VERSION) return; newVer=j.v; }catch(_){ return; }
  const idle=mode==='setup'&&!document.querySelector('dialog[open]:not(#projDlg)');
  if(resumed&&idle) applyUpdate(); else { $('updBar').hidden=false; } }
async function applyUpdate(){ if(mode!=='setup'){ toast('Finish recording or previewing first, then tap Update.',3000); return; }
  $('updBar').hidden=true; showUpdating(true); try{ await autosave(); if(stored.has(project.pid)) sessionStorage.setItem('ca-resume',project.pid); sessionStorage.setItem('ca-updating','1'); }catch(_){}
  const u=new URL(location.href); u.searchParams.set('v',newVer||Date.now()); location.replace(u); }
function watchUpdates(){ $('updBtn').onclick=applyUpdate; setInterval(()=>checkUpdate(false),10*60e3);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) checkUpdate(true); });
  addEventListener('pageshow',e=>{ if(e.persisted) checkUpdate(true); }); addEventListener('focus',()=>checkUpdate(true)); }
async function deleteStored(pid){ await kv(st=>{ st.delete('p:'+pid); st.delete('m:'+pid); },'readwrite'); stored.delete(pid); }
/* The one project kept before there was a list: move it in. */
async function migrateOld(){ try{ const old=await kv(st=>st.get('auto')); if(!old) return; if(hasStuff(old)){ old.pid=old.pid||newPid(); const meta={pid:old.pid,name:old.name,savedAt:old.savedAt||Date.now(),scenes:old.scenes.length,thumb:''}; await kv(st=>{ st.put(old,'p:'+old.pid); st.put(meta,'m:'+old.pid); st.put(old.pid,'last'); st.delete('auto'); },'readwrite'); } else await kv(st=>st.delete('auto'),'readwrite'); }catch(e){ console.warn('migrate',e); } }
/* Assets carry page-only extras (like __u, a blob: link that dies on reload); keep those out of saves. */
const cleanAssets=A=>Object.fromEntries(Object.entries(A).map(([k,a])=>[k,Object.fromEntries(Object.entries(a).filter(([f])=>!f.startsWith('__')))]));
/* Safari sometimes hands back pictures and sounds from its storage that can't be read yet, just after the page opens
   (they work a moment later, or after a reload). So when carrying on, each one is read into memory straight away; any that
   fail are tried again, and then read afresh from storage, before the project is used. Returns how many are still missing. */
async function settleBlobs(p,onStep){ const bad=()=>Object.values(p.assets||{}).filter(a=>a.blob&&!a.__ok);
  const readAll=async list=>{ let k=0; for(const a of list){ if(onStep) onStep(++k/list.length); for(let t=0;t<3&&!a.__ok;t++){ try{ const buf=await a.blob.arrayBuffer(); if(!buf.byteLength) throw 0; a.blob=new Blob([buf],{type:a.blob.type}); a.__ok=1; }catch(_){ await new Promise(r=>setTimeout(r,150*(t+1))); } } } };
  await readAll(bad());
  for(let round=0;round<2&&bad().length;round++){ await new Promise(r=>setTimeout(r,400)); const again=await loadAuto(p.pid); if(!again||!again.assets) break;
    for(const a of bad()){ const b=again.assets[a.id]; if(b&&b.blob) a.blob=b.blob; } await readAll(bad()); }
  const left=bad().length; for(const a of Object.values(p.assets||{})) delete a.__ok; return left; }
async function loadAuto(pid){ return pid?loadStored(pid):null; }

/* ---------- assets ---------- */
/* Pictures load reliably: Safari's image decode() sometimes fails for no reason (more often with many pictures at once,
   as when carrying on a project), and a failed picture used to stay missing until the page was reloaded. Now each one
   waits for its ordinary load, tries up to four times, and anything still missing is fetched again the moment the stage
   or a thumbnail needs it (see pic). */
const loadingImgs=new Map(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function loadImg(a){
  if(imgs.has(a.id)) return imgs.get(a.id); if(loadingImgs.has(a.id)) return loadingImgs.get(a.id);
  const p=loadPicture(a.blob);
  loadingImgs.set(a.id,p); let im; try{ im=await p; } finally{ loadingImgs.delete(a.id); } imgs.set(a.id,im);
  if(a.kind==='cutout'){ const k=Math.min(1,256/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas'); c.width=Math.max(1,im.naturalWidth*k|0); c.height=Math.max(1,im.naturalHeight*k|0);
    const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0,c.width,c.height); const D=g.getImageData(0,0,c.width,c.height).data,al=new Uint8Array(c.width*c.height); for(let i=0;i<al.length;i++) al[i]=D[i*4+3]; hitMaps.set(a.id,{w:c.width,h:c.height,a:al}); }
  return im;
}
// The picture for an asset, for drawing. If it isn't loaded yet (or failed earlier), start loading it; the stage redraws every
// frame, so it appears as soon as it's ready, and the scene thumbnails are redrawn then too.
const picWait=new Set();
function pic(id){ const im=imgs.get(id); if(im) return im; const a=project.assets[id]; if(!a||a.kind==='audio'||!a.blob||picWait.has(id)) return null;
  picWait.add(id); loadImg(a).then(()=>{ clearTimeout(thumbT); thumbT=setTimeout(renderScenes,200); }).catch(()=>{}).finally(()=>setTimeout(()=>picWait.delete(id),1500)); return null; }
function addAsset(kind,blob,name,w,h){ const a={id:uid(),kind,blob,name,w,h}; project.assets[a.id]=a; return a; }
/* A cutout keeps the bit of photo it was cut from (a.src = {id, box, gain}), so ✏️ can fix it later and Add can bring back what was cut off. */
async function keepSource(a,info){ if(!info||!info.src) return; try{ const c=info.src,blob=await new Promise(r=>c.toBlob(r,info.png?'image/png':'image/jpeg',.85)); if(!blob) return;
  const s=addAsset('source',blob,'Photo for '+(a.name||'cutout'),c.width,c.height); a.src={id:s.id,box:info.box.map(v=>Math.round(v*100)/100),gain:info.gain||1}; }catch(e){ console.warn('source',e); } }
async function editCutout(id){ if(mode!=='setup') return; const a=project.assets[id]; if(!a) return; let im,si=null,S=a.src&&project.assets[a.src.id];
  try{ im=await loadImg(a); if(S) si=await loadPicture(S.blob); }
  catch(_){ if(!im){ toast("This cutout couldn't be opened. Try again in a moment.",4000); return; } S=null; } // no photo after all: edit the cutout itself
  let c=document.createElement('canvas'),box,gain=1;
  if(S&&si){ c.width=si.naturalWidth; c.height=si.naturalHeight; c.getContext('2d').drawImage(si,0,0); if(si.__url) URL.revokeObjectURL(si.__url); box=a.src.box; gain=a.src.gain||1; }
  else { c.width=im.naturalWidth; c.height=im.naturalHeight; c.getContext('2d').drawImage(im,0,0); box=[0,0,c.width,c.height]; } // no photo kept (older or library cutouts): it can be trimmed, and what's trimmed can be added back later
  Cut.edit(c,cut=>applyFix(a,cut,box),null,{mask:im,box,gain,opacity:a.opacity??1}); }
/* Swap in the fixed cutout everywhere it's used, without anything jumping: the picture may have grown or shrunk,
   so each copy is moved and resized to keep the drawing exactly where it was, in every recorded frame too. */
async function applyFix(a,cut,box0){ checkpoint(); const ob=box0.map(v=>v*cut.k),nb=cut.box,im=imgs.get(a.id),ow=im?im.naturalWidth:a.w;
  const b=addAsset('cutout',cut.blob,a.name,cut.w,cut.h); if(a.mine) b.mine=a.mine; if(cut.opacity<.999) b.opacity=Math.round(cut.opacity*100)/100; await keepSource(b,cut); await loadImg(b);
  const rOld=ow/ob[2],rNew=cut.w/nb[2],rho=rOld/rNew,dx=((nb[0]+nb[2]/2)-(ob[0]+ob[2]/2))*rOld,dy=((nb[1]+nb[3]/2)-(ob[1]+ob[3]/2))*rOld;
  const move=q=>{ const t=(q.r||0)+(q.tilt||0),fl=q.flip?-1:1,ox=fl*q.s*dx,oy=q.s*dy; q.x+=ox*Math.cos(t)-oy*Math.sin(t); q.y+=ox*Math.sin(t)+oy*Math.cos(t); q.s*=rho; };
  const moveF=f=>{ const q={x:f[1],y:f[2],s:f[3],r:f[4],flip:!!f[5],tilt:f[6]||0}; move(q); f[1]=r3(q.x); f[2]=r3(q.y); f[3]=r3(q.s); };
  const kid=q=>{ q.x=(q.x-dx)/rho; q.y=(q.y-dy)/rho; q.s/=rho; },kidF=f=>{ f[1]=r3((f[1]-dx)/rho); f[2]=r3((f[2]-dy)/rho); f[3]=r3(f[3]/rho); };
  for(const s of project.scenes) for(const it of s.items){ if(it.assetId!==a.id) continue; it.assetId=b.id; move(it); (s.take&&s.take.tracks[it.id]||[]).forEach(moveF);
    for(const o of s.items) if(o.link===it.id){ kid(o); (s.take&&s.take.tracks[o.id]||[]).forEach(kidF); } }
  project.cast=project.cast.map(x=>x===a.id?b.id:x); refreshAll(); dirty(); toast('Cutout fixed. Undo puts the old one back.'); }
function placeCutout(a){ const k=Math.min(420/a.h,520/a.w,1.4), s=cur(), n=s.items.length;
  const it={id:uid(),assetId:a.id,x:W/2+[0,-300,300,-150,150][n%5],y:H*.58+((n%3)-1)*30,s:k,r:0,flip:false,anim:(project.scenes.flatMap(q=>q.items).find(i=>i.assetId===a.id&&i.anim)||{}).anim||null,fixed:!!(project.scenes.flatMap(q=>q.items).find(i=>i.assetId===a.id)||{}).fixed};
  { const prev=project.scenes.flatMap(q=>q.items).find(i=>i.assetId===a.id); it.edge=prev?!!prev.edge:true; if(!prev){ if(a.anim) it.anim=a.anim; if(a.scenery) it.fixed=true; } } // a library piece's own starting movement // paper edge on by default; a cutout used before keeps its choice
  s.items.push(it); selId=it.id; return it; }

/* ---------- drawing ---------- */
function drawBackdrop(c,b){
  if(b.type==='color'){ c.fillStyle=b.color; c.fillRect(0,0,W,H); return; }
  if(b.type==='asset'){ const a=project.assets[b.id], im=a&&pic(a.id); if(im){ const k=Math.max(W/im.naturalWidth,H/im.naturalHeight), w=im.naturalWidth*k, h=im.naturalHeight*k; c.drawImage(im,(W-w)/2,(H-h)/2,w,h); return; } c.fillStyle='#ddd'; c.fillRect(0,0,W,H); return; }
  const p=PRESETS[b.id]||PRESETS.sky, g=c.createLinearGradient(0,0,0,H); g.addColorStop(0,p.stops[0]); g.addColorStop(1,p.stops[1]); c.fillStyle=g; c.fillRect(0,0,W,H);
  if(p.stars){ c.fillStyle='#fff'; for(let i=0;i<70;i++){ const x=(i*347)%W,y=(i*193)%(H*.7); c.fillRect(x,y,i%5?2:4,i%5?2:4); } c.beginPath(); c.arc(1050,120,50,0,7); c.fillStyle='#fdf6c9'; c.fill(); }
  if(p.ground){ const y=H*(p.high?.5:.8); c.fillStyle=p.ground; c.beginPath(); c.moveTo(0,y); for(let x=0;x<=W;x+=40) c.lineTo(x,y+Math.sin(x/170)*16+Math.sin(x/61)*5); c.lineTo(W,H); c.lineTo(0,H); c.closePath(); c.fill(); }
}
/* Alive cutouts sway as a pure function of time, so preview, recording, playback and export all match,
   and the setting can be changed after recording. */
function animAt(it,h,t){ let n=0; for(const ch of it.id) n=(n*31+ch.charCodeAt(0))%9973; const f=n/9973*6.283,a=clamp(h/300,.4,1.6),none={x:0,y:0,r:0,s:1};
  switch(it.anim){
    case 'sway': return {x:0,y:0,r:.028*Math.sin(.61*t+f)+.009*Math.sin(1.47*t+4*f),s:1,sy:1+.016*Math.sin(1.7*t+2*f),feet:true}; // rocks and breathes from the feet, which barely move
    case 'hop': { const S=Math.sin(2.8*t+f),q=.08*Math.max(0,1-Math.abs(S)/.22); return {x:0,y:-a*34*Math.abs(S),r:.04*S,s:1,sx:1+q*.6,sy:1-q,feet:true}; } // squashes a little as it lands
    case 'float': return {x:a*7*Math.sin(.6*t+f),y:a*14*Math.sin(1.15*t+f),r:.06*Math.sin(.9*t+2*f),s:1};
    case 'spin': return {x:0,y:0,r:1.5*t,s:1};
    default: return none; } }
/* ---------- transforms: one matrix per cutout, so a cutout stuck to another follows it ----------
   A stuck cutout's x, y, s and r are measured in its master's own picture, not on the stage. */
const I6=[1,0,0,1,0,0];
const mmul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
const mT=(x,y)=>[1,0,0,1,x,y],mR=t=>{ const c=Math.cos(t),s=Math.sin(t); return [c,s,-s,c,0,0]; },mS=(x,y)=>[x,0,0,y,0,0];
const minv=m=>{ const d=(m[0]*m[3]-m[1]*m[2])||1e-9; return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d]; };
const mapp=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const mlin=(m,x,y)=>[m[0]*x+m[2]*y,m[1]*x+m[3]*y];
const mdet=m=>m[0]*m[3]-m[1]*m[2];
function mdecomp(m){ const s=Math.hypot(m[2],m[3]),r=Math.atan2(-m[2],m[3]); return {x:m[4],y:m[5],s,r,flip:(m[0]*Math.cos(r)+m[1]*Math.sin(r))<0}; }
const ANIM0={x:0,y:0,r:0,s:1};
function localMat(it,p,im,t,w){ const h0=im?im.naturalHeight:0,fl=p.flip?-1:1,v=t==null?ANIM0:animAt(it,h0*p.s,t);
  let m=v.feet?[mT(p.x+v.x,p.y+v.y),mR(p.r+(p.tilt||0)),mS(fl*p.s,p.s),mT(0,h0/2),mR(v.r),mS(v.sx||1,v.sy||1),mT(0,-h0/2)].reduce(mmul)
              :[mT(p.x+v.x,p.y+v.y),mR(p.r+(p.tilt||0)+v.r),mS(fl*p.s*v.s,p.s*v.s)].reduce(mmul);
  if(w&&(w.r||w.q)) m=[m,mT(0,h0/2),mR(w.r*fl),mS(1+w.q*.6,1-w.q),mT(0,-h0/2)].reduce(mmul); // paper wobble and squash, from the feet
  return m; }
/* Paper wobble: when a cutout stops, starts or changes direction quickly it tips and squashes a little, then settles,
   like a paper puppet on a stick. It's worked out from where the cutout was over the last moment (at(t) gives [x, y]),
   so a recording plays back and exports with exactly the same wobble. Gentle moves don't wobble at all. */
const WOB={w:2*Math.PI*2.6,z:.24,win:.9,h:1/60,dead:4000,gr:.0008,gq:.0005,rMax:.045,qMax:.03};
function wobbleSim(at,t){ const {w,z,win,h,dead,gr,gq}=WOB,n=Math.round(win/h),dz=a=>Math.abs(a)<dead?0:Math.sign(a)*(Math.abs(a)-dead);
  let P=at(t-win-h),Q=at(t-win); if(!P||!Q) return null; let vx=(Q[0]-P[0])/h,vy=(Q[1]-P[1])/h,r=0,rv=0,q=0,qv=0,moved=false; P=Q;
  for(let k=n-1;k>=0;k--){ const R=at(t-k*h); if(!R) continue; const sx=(R[0]-P[0])/h,sy=(R[1]-P[1])/h,e=Math.min(1,h/.05),nx=vx+(sx-vx)*e,ny=vy+(sy-vy)*e,ax=dz((nx-vx)/h),ay=dz((ny-vy)/h); vx=nx; vy=ny; P=R;
    if(ax||ay) moved=true; rv+=(-w*w*r-2*z*w*rv-gr*ax)*h; r+=rv*h; qv+=(-w*w*q-2*z*w*qv+gq*(-ay+.35*Math.abs(ax)))*h; q+=qv*h; }
  if(!moved&&Math.abs(r)<.002&&Math.abs(q)<.002) return null; const {rMax,qMax}=WOB; return {r:rMax*Math.tanh(r/rMax),q:q>0?qMax*Math.tanh(q/qMax):.6*qMax*Math.tanh(q/(.6*qMax))}; } // gently limited: at most about 2.5° of tip and 3% squash
const wobbleOff=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
/* For a recording: wobble for each cutout at scene time t, from its recorded path. */
const takeWobble=(poseFn,t)=>wobbleOff()?null:it=>it.link||it.fixed?null:wobbleSim(tt=>{ const q=poseFn(it,tt); return [q.x,q.y]; },t);
/* While setting up and recording: from where the cutouts have actually been, kept for about a second. */
const wobHist=new Map();
function liveWobble(scene){ if(wobbleOff()) return null; const now=performance.now()/1000;
  for(const it of scene.items){ if(it.link) continue; const p=poseNow(it); let hs=wobHist.get(it.id); if(!hs) wobHist.set(it.id,hs=[]); hs.push([now,p.x,p.y]); while(hs.length>2&&hs[1][0]<now-1.2) hs.shift(); }
  const at=hs=>tt=>{ if(tt<=hs[0][0]) return [hs[0][1],hs[0][2]]; for(let i=hs.length-1;i>0;i--){ const A=hs[i-1],B=hs[i]; if(tt>=A[0]){ if(tt>=B[0]) return [B[1],B[2]]; const k=(tt-A[0])/((B[0]-A[0])||1); return [A[1]+(B[1]-A[1])*k,A[2]+(B[2]-A[2])*k]; } } return [hs[0][1],hs[0][2]]; };
  return it=>{ if(it.link) return null; const hs=wobHist.get(it.id); return hs&&hs.length>1?wobbleSim(at(hs),now):null; }; }
function sceneMats(scene,poseOf,t,anim=true,wob=null){ const by=new Map(scene.items.map(i=>[i.id,i])),out=new Map();
  const get=(it,depth)=>{ let r=out.get(it.id); if(r) return r; const im=pic(it.assetId),p=poseOf(it),par=it.link&&depth<16?by.get(it.link):null,P=par?get(par,depth+1).m:I6;
    r={it,p,P,im,m:mmul(P,localMat(it,p,im,anim?t:null,wob&&anim?wob(it):null))}; out.set(it.id,r); return r; };
  for(const it of scene.items) get(it,0); return out; }
/* See-through cutouts (ghosts, windows, a house you can see inside): set with the 👻 slider when cutting out or fixing. */
const opacityOf=it=>{ const a=it&&project.assets[it.assetId]; return a&&a.opacity!=null?a.opacity:1; };
function drawWith(c,e){ if(!e||!e.im) return; const m=e.m,w=e.im.naturalWidth,h=e.im.naturalHeight; c.save(); c.globalAlpha*=opacityOf(e.it); c.transform(m[0],m[1],m[2],m[3],m[4],m[5]);
  const E=e.it&&e.it.edge?paperEdge(e.im):null; if(E) c.drawImage(E.c,-w/2-E.pad,-h/2-E.pad); else c.drawImage(e.im,-w/2,-h/2,w,h); c.restore(); }
/* "Paper edge": a solid white paper border, as if the drawing was cut out with scissors a little way outside the lines:
   one continuous cut line made of straight snips with a few gentle curves, never gaps or holes (the paper inside is solid).
   It sits on the backdrop with a soft shadow. Made once per picture and kept.
   How: the drawing's outline, pushed out a little, is traced as a closed shape for each separate piece, simplified into
   straight cuts (never coming closer to the drawing than about half the border), and some cuts get a slight outward curve. */
const edges=new WeakMap();
function paperEdge(im){ let E=edges.get(im); if(E) return E; const w=im.naturalWidth,h=im.naturalHeight; if(!w||!h||!im.complete) return null;
  const r=Math.round(clamp(Math.max(w,h)*.024,5,34)),pad=r+Math.ceil(r*.6)+4,W2=w+2*pad,H2=h+2*pad;
  // the drawing's shape, grown by r, at a working size for tracing
  const sil=document.createElement('canvas'); sil.width=W2; sil.height=H2; const g=sil.getContext('2d'); g.drawImage(im,pad,pad,w,h); g.globalCompositeOperation='source-in'; g.fillStyle='#fff'; g.fillRect(0,0,W2,H2);
  const sc=Math.min(1,420/Math.max(W2,H2)),mw=Math.max(3,Math.ceil(W2*sc)),mh=Math.max(3,Math.ceil(H2*sc)),rs=r*sc;   // grown and traced at a small working size: quick, and the cut doesn't need more detail
  const small=document.createElement('canvas'); small.width=mw; small.height=mh; small.getContext('2d').drawImage(sil,0,0,mw,mh);
  const mc=document.createElement('canvas'); mc.width=mw; mc.height=mh; const mx=mc.getContext('2d',{willReadFrequently:true}),n=Math.max(16,Math.round(rs*2.2));
  mx.drawImage(small,0,0); for(const f of [1,.66,.33]) for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; mx.drawImage(small,Math.cos(a)*rs*f,Math.sin(a)*rs*f); }
  const A=mx.getImageData(0,0,mw,mh).data,M=new Uint8Array(mw*mh); for(let i=0;i<M.length;i++) M[i]=A[i*4+3]>90?1:0;
  let seed=(w*73856093^h*19349663)>>>0; const rnd=()=>((seed=Math.imul(seed^seed>>>15,2246822519)+0x9e3779b9>>>0)/4294967296);
  // each separate piece: trace its outside edge (holes inside are left as paper)
  const lab=new Int32Array(mw*mh),D8=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]],fg=(x,y)=>x>=0&&y>=0&&x<mw&&y<mh&&M[y*mw+x]===1,loops=[]; let nl=0;
  for(let p0=0;p0<M.length;p0++){ if(!M[p0]||lab[p0]) continue; nl++; const st=[p0]; lab[p0]=nl; let area=0; while(st.length){ const p=st.pop(); area++; const x=p%mw,y=(p/mw)|0; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const q=(y+dy)*mw+x+dx; if(fg(x+dx,y+dy)&&!lab[q]){ lab[q]=nl; st.push(q); } } }
    const sx=p0%mw,sy=(p0/mw)|0,pts=[[sx,sy]]; let x=sx,y=sy,d=4,guard=mw*mh*4; // Moore tracing, starting from the top-left pixel (its left neighbour is outside)
    do{ let k=1,found=false; for(;k<=8;k++){ const nd=(d+k)%8; if(fg(x+D8[nd][0],y+D8[nd][1])){ const bx=x+D8[(nd+7)%8][0],by=y+D8[(nd+7)%8][1]; x+=D8[nd][0]; y+=D8[nd][1]; d=D8.findIndex(v=>v[0]===bx-x&&v[1]===by-y); found=true; break; } }
      if(!found) break; pts.push([x,y]); } while((x!==sx||y!==sy)&&--guard>0);
    if(pts.length>=3) loops.push(pts); }
  // simplify into straight cuts (Ramer-Douglas-Peucker), staying within tol of the grown outline
  const tol=Math.max(1,r*.4*sc),rdp=(P)=>{ if(P.length<3) return P; let md=0,mi=0; const [ax,ay]=P[0],[bx,by]=P[P.length-1],L=Math.hypot(bx-ax,by-ay)||1;
    for(let i=1;i<P.length-1;i++){ const dd=Math.abs((by-ay)*P[i][0]-(bx-ax)*P[i][1]+bx*ay-by*ax)/L; if(dd>md){ md=dd; mi=i; } }
    return md>tol?[...rdp(P.slice(0,mi+1)).slice(0,-1),...rdp(P.slice(mi))]:[P[0],P[P.length-1]]; };
  const out=document.createElement('canvas'); out.width=W2; out.height=H2; const oc=out.getContext('2d'); oc.fillStyle='#fff'; oc.beginPath();
  for(const L of loops){ let far=0,fd=0; for(let i=1;i<L.length;i++){ const dd=Math.hypot(L[i][0]-L[0][0],L[i][1]-L[0][1]); if(dd>fd){ fd=dd; far=i; } }
    const P=[...rdp(L.slice(0,far+1)).slice(0,-1),...rdp([...L.slice(far),L[0]]).slice(0,-1)].map(([x,y])=>[(x+.5)/sc,(y+.5)/sc]); if(P.length<3) continue;
    let ar=0; for(let i=0;i<P.length;i++){ const a=P[i],b=P[(i+1)%P.length]; ar+=a[0]*b[1]-b[0]*a[1]; } const sgn=ar>0?1:-1; // which side is outside
    oc.moveTo(P[0][0],P[0][1]);
    for(let i=0;i<P.length;i++){ const a=P[i],b=P[(i+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
      if(len>r*1.4&&rnd()<.35){ const bow=len*(.06+rnd()*.08),nx=-dy/len*sgn,ny=dx/len*sgn; oc.quadraticCurveTo((a[0]+b[0])/2-nx*bow,(a[1]+b[1])/2-ny*bow,b[0],b[1]); } // a gentle curve, bulging outwards
      else oc.lineTo(b[0],b[1]); }                                                                                                                                 // a straight snip
    oc.closePath(); }
  oc.fill('nonzero'); oc.drawImage(sil,0,0); // never trims into the drawing itself
  const c=document.createElement('canvas'); c.width=W2; c.height=H2; const cc=c.getContext('2d');
  cc.save(); cc.shadowColor='rgba(0,0,0,.2)'; cc.shadowBlur=Math.max(1.5,r*.18); cc.drawImage(out,0,0); cc.restore(); // just a faint rim, so white paper still shows on a pale backdrop; the drop shadow does the rest
  cc.drawImage(out,0,0); cc.drawImage(im,pad,pad,w,h); E={c,pad}; edges.set(im,E); return E; }
/* Drop shadow: a soft shadow just behind each cutout, as if the puppet is held a little in front of the backdrop.
   The blurred shape is made once per picture; it always falls down and to the right on the stage, whichever way the cutout is turned. */
const shadowsOn=()=>true; // always on (older projects may still say shadows:false)
const shades=new WeakMap();
function shadowOf(im){ let S=shades.get(im); if(S) return S; const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height; if(!w||!h||im.complete===false) return null;
  const b=clamp(Math.max(w,h)*.018,3,22),pad=Math.ceil(b*2.5),c=document.createElement('canvas'); c.width=w+2*pad; c.height=h+2*pad; const g=c.getContext('2d'),far=c.width+w+50;
  g.shadowColor='rgba(25,15,5,.38)'; g.shadowBlur=b; g.shadowOffsetX=far; g.drawImage(im,pad-far,pad,w,h); S={c,pad}; shades.set(im,S); return S; }
// With a paper edge on, the shadow is cast by the paper (edge and all), so it shows beyond the white border instead of hiding under it.
function drawShadow(c,e){ if(!e||!e.im) return; const E=e.it&&e.it.edge?paperEdge(e.im):null,src=E?E.c:e.im,S=shadowOf(src); if(!S) return; const m=e.m,w=src.width||src.naturalWidth,h=src.height||src.naturalHeight,size=Math.max(w,h)*Math.sqrt(Math.abs(mdet(m))),pin=e.it&&e.it.fixed,d=(5+6*Math.min(1,size/500))*(pin?.5:1);
  c.save(); c.globalAlpha=(pin?.6:1)*opacityOf(e.it); c.translate(d*.65,d); c.transform(m[0],m[1],m[2],m[3],m[4],m[5]); c.drawImage(S.c,-w/2-S.pad,-h/2-S.pad); c.restore(); }
function cornersOf(e){ if(!e||!e.im) return null; const w=e.im.naturalWidth/2,h=e.im.naturalHeight/2,A=(x,y)=>mapp(e.m,x,y); return {tl:A(-w,-h),tr:A(w,-h),br:A(w,h),bl:A(-w,h)}; }
function drawScene(c,scene,poseOf,t=0,mats,o={}){ mats=mats||sceneMats(scene,poseOf,t,true,o.wob); c.save(); c.beginPath(); c.rect(0,0,W,H); c.clip(); const sp=!!scene.shadow;
  if(sp){ // shadow puppets: a lamp-lit screen, faint scenery, and the cutouts as soft-edged shadows
    const b=scene.backdrop; StageFX.screen(c,W,H,t,JSON.stringify(b),g=>{ drawBackdrop(g,b); return b.type!=='asset'||!!pic(b.id); });
    for(const it of scene.items){ const e=mats.get(it.id); if(!e||!e.im) continue; const S=StageFX.silhouette(e.im); if(!S) continue; const m=e.m,w=e.im.naturalWidth,h=e.im.naturalHeight; c.save(); c.globalAlpha*=opacityOf(it); c.transform(m[0],m[1],m[2],m[3],m[4],m[5]); c.drawImage(S.c,-w/2-S.pad,-h/2-S.pad); c.restore(); } }
  else { drawBackdrop(c,scene.backdrop); const sh=shadowsOn(); for(const it of scene.items){ const e=mats.get(it.id); if(sh) drawShadow(c,e); drawWith(c,e); } }
  StageFX.water(c,W,H,scene.sea,t,sp);
  if(o.wx) Weather.draw(c,scene.wx,o.wx.events,o.wx.t,W,H,sp,o.wx.dens||1);
  if(!sp&&scene.tod>.01){ const lights=[]; for(const it of scene.items){ if(!it.light) continue; const e=mats.get(it.id); if(!e||!e.im) continue; const [x,y]=mapp(e.m,0,0),sz=Math.max(e.im.naturalWidth,e.im.naturalHeight)*Math.sqrt(Math.abs(mdet(e.m))); lights.push({x,y,R:clamp(sz*1.7,150,460)}); }
    StageFX.daylight(c,W,H,scene.tod,scene.sea!=null?scene.sea*H:H,lights); }
  c.restore(); }
/* The weather to draw right now: what the scene starts with, plus the taps made while recording. */
function weatherNow(scene){ if(mode==='rec'&&rec) return {t:recTime(),events:wxEvents()}; if(mode==='play'&&playing) return {t:playing.t,events:playing.scene.take&&playing.scene.take.wx}; return {t:nowT(),events:null}; }
const wxEvents=()=>rec?(rec.layer&&rec.scene.take&&rec.scene.take.wx||[]).concat(rec.wx):[];
const loopOn=it=>!!(it.loop&&it.loop.on);
function loopPose(it,t){ if(!loopOn(it)) return it; const F=it.loop.frames,D=it.loop.dur,T=((t%D)+D)%D; let a=0,b=F.length-1; while(b-a>1){ const m=(a+b)>>1; if(F[m][0]<=T) a=m; else b=m; } const A=F[a],B=F[b],k=clamp((T-A[0])/((B[0]-A[0])||1),0,1),L=i=>A[i]+(B[i]-A[i])*k;
  return {x:it.x+L(1),y:it.y+L(2),s:it.s*L(3),r:it.r+L(4),flip:it.flip,tilt:0}; }
/* Preview runs past the end of the recording: a cutout with a taught move carries on looping from where the recording left it. */
function previewPose(it,take,t){ const f=take&&take.tracks[it.id]; if(!f||!f.length||!loopOn(it)||t<=f[f.length-1][0]) return poseAt(it,take,t);
  const l=f[f.length-1],a=loopPose(it,l[0]),b=loopPose(it,t); return {x:l[1]+b.x-a.x,y:l[2]+b.y-a.y,s:l[3]*b.s/(a.s||1),r:l[4]+b.r-a.r,flip:!!l[5],tilt:0}; }
/* The part of a recording that goes in the video: take.cut = {a, b} trims the start and end (set on the Preview timeline). */
function clipOf(s){ const T=s&&s.take; if(!T) return {a:0,b:0,len:0}; let a=clamp(T.cut&&T.cut.a||0,0,T.dur),b=clamp(T.cut&&T.cut.b!=null?T.cut.b:T.dur,a,T.dur);
  if(T.cut&&b-a<Math.min(MIN_CUT,T.dur)){ delete T.cut; a=0; b=T.dur; } // a trim that left (almost) nothing: undo it, so the scene can be seen and trimmed again
  return {a,b,len:b-a}; }
const MIN_CUT=.5; // the shortest a trimmed scene can be
// A scene goes in the video only if it has a recording that lasts a moment.
const inVideo=s=>!!(s&&s.take&&clipOf(s).len>=.1);
function poseAt(it,take,t){
  const f=take&&take.tracks[it.id]; if(!f||!f.length||t<f[0][0]) return loopPose(it,t);
  const l=f[f.length-1]; if(t>=l[0]) return {x:l[1],y:l[2],s:l[3],r:l[4],flip:!!l[5],tilt:l[6]};
  let a=0,b=f.length-1; while(b-a>1){ const m=(a+b)>>1; if(f[m][0]<=t) a=m; else b=m; }
  const A=f[a],B=f[b],k=(t-A[0])/((B[0]-A[0])||1),L=i=>A[i]+(B[i]-A[i])*k;
  return {x:L(1),y:L(2),s:L(3),r:L(4),flip:!!A[5],tilt:L(6)};
}

const cv=$('stage'),ctx=cv.getContext('2d'); let vs=1,dpr=1;
/* Automatic quality: if frames take too long (a slow phone or laptop with lots of effects on), draw the stage a little
   less sharp until it runs smoothly, and sharpen again when there's room. Only the screen changes: videos are always full quality. */
const perf={q:1,ft:[],t:0};
function perfFrame(dt){ if(document.hidden||dt>.25) return; const f=perf.ft; f.push(dt); if(f.length<45) return; const avg=f.reduce((a,b)=>a+b,0)/f.length; f.length=0;
  const base=Math.min(2.5,devicePixelRatio||1),min=Math.min(1,.75/base*1.0001);
  if(avg>.03&&perf.q>min){ perf.q=Math.max(min,perf.q*.8); resize(); } else if(avg<.0175&&perf.q<1&&++perf.t>3){ perf.t=0; perf.q=Math.min(1,perf.q*1.12); resize(); } }
function resize(){ if(playing&&playing.preview&&playing.scene.take&&!$("trimBar").hidden) { const sc=playing.scene; requestAnimationFrame(()=>trimWave(sc)); } const wr=$('stageWrap'),cs=getComputedStyle(wr),b={width:wr.clientWidth,height:wr.clientHeight-parseFloat(cs.paddingTop)}; if(!b.width||b.height<=0) return; dpr=Math.min(2.5,devicePixelRatio||1)*perf.q; const k=Math.min(b.width/VW,b.height/VH),cw=Math.floor(VW*k),ch=Math.floor(VH*k);
  cv.style.width=cw+'px'; cv.style.height=ch+'px'; cv.width=Math.floor(cw*dpr); cv.height=Math.floor(ch*dpr); vs=cv.width/VW; if($('todSlider').paint) paintSliders(); }
new ResizeObserver(resize).observe($('stageWrap'));
function poseNow(it){ if(mode==='rec') return live.get(it.id)||it; if(mode==='play'&&playing) return playing.preview?previewPose(it,playing.scene.take,playing.t):poseAt(it,playing.scene.take,playing.t); return it; } // taught moves only play when playing or recording; setup shows their path instead (drawPaths)
function nowT(){ const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches; return mode==='rec'&&rec?recTime():playing?playing.t:reduce?0:performance.now()/1000; }
function matsNow(){ return sceneMats(playing?playing.scene:cur(),poseNow,nowT()); }
const centreOf=e=>mapp(e.m,0,0);
/* Two sliders beside the stage, for setting up a scene (not while recording):
   left ☀️/🌙 moves the sun across the sky and down into night; right 🌊 sets the sea level (all the way down: no sea). */
function sliderWire(){
  const mk=(id,get,set,text)=>{ const el=$(id),th=el.querySelector('.vsThumb'),tr=el.querySelector('.vsTrack'); let drag=null;
    const at=e=>{ const r=tr.getBoundingClientRect(); return clamp((e.clientY-r.top)/r.height,0,1); };
    /* Only the knob moves it, and it moves from where it was (no jumping): a finger landing on the track, e.g. while
       reaching for a cutout waiting off stage, goes straight through to the stage underneath. */
    let y0=0,v0=0; void at;
    th.addEventListener('pointerdown',e=>{ if(mode!=='setup') return; e.preventDefault(); e.stopPropagation(); checkpoint(); drag=e.pointerId; y0=e.clientY; v0=get(); try{ th.setPointerCapture(e.pointerId); }catch(_){} el.classList.add('grab'); });
    th.addEventListener('pointermove',e=>{ if(drag!==e.pointerId) return; set(clamp(v0+(e.clientY-y0)/tr.getBoundingClientRect().height,0,1)); paintSliders(); });
    const up=e=>{ if(drag!==e.pointerId) return; drag=null; el.classList.remove('grab'); dirty(); }; th.addEventListener('pointerup',up); th.addEventListener('pointercancel',up);
    el.addEventListener('keydown',e=>{ const k={ArrowUp:-.05,ArrowDown:.05,PageUp:-.2,PageDown:.2,Home:-1,End:1}[e.key]; if(k==null||mode!=='setup') return; e.preventDefault(); checkpoint(); set(clamp(get()+k,0,1)); paintSliders(); dirty(); });
    el.paint=()=>{ const v=get(); th.style.top=(v*100)+'%'; el.setAttribute('aria-valuenow',Math.round(v*100)); el.setAttribute('aria-valuetext',text(v)); }; };
  mk('todSlider',()=>cur().tod||0,v=>{ const s=cur(); if(v<.01) delete s.tod; else s.tod=Math.round(v*1000)/1000; },
     v=>v<.05?'Daytime':v<.45?'Afternoon':v<.62?'Sunset':v<.76?'Dusk':'Night');
  mk('seaSlider',()=>cur().sea??1,v=>{ const s=cur(); if(v>.97) delete s.sea; else s.sea=Math.round(Math.max(.06,v)*1000)/1000; },v=>v>.97?'No sea':'Sea level '+Math.round((1-v)*100)+'% up the stage');
}
function paintSliders(){ const on=mode==='setup',s=cur(); for(const id of ['todSlider','seaSlider']){ const el=$(id); el.hidden=!on||(id==='todSlider'&&!!s.shadow); if(!el.hidden&&el.paint) el.paint(); }
  const r=cv.getBoundingClientRect(),wr=$('stageWrap').getBoundingClientRect(),k=r.width/VW,left=r.left-wr.left+MX*k,top=r.top-wr.top+MY*k,h=H*k;
  const put=(el,x)=>{ el.style.left=x+'px'; el.style.top=top+'px'; el.style.height=h+'px'; }; put($('todSlider'),left-46); put($('seaSlider'),left+W*k+10);
  if(mode==='play'&&playing&&playing.preview&&$('mixCol').children.length&&(mixSpace().w>=2*46)!==!$('mixCol').hidden) trimShow(); else placeMix(); } // moves with the stage when the window changes size
function render(){
  const scene=playing?playing.scene:cur(),px=1/vs*dpr;
  ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle='#2d2730'; ctx.fillRect(0,0,cv.width,cv.height);
  ctx.setTransform(vs,0,0,vs,MX*vs,MY*vs); ctx.imageSmoothingQuality='high';
  if(mode!=='play'){ ctx.fillStyle='#ffffff38'; ctx.font='800 26px "Nunito",sans-serif'; ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText('OFF STAGE',-MX/2,-MY+14); ctx.fillText('OFF STAGE',W+MX/2,-MY+14); }
  const T=nowT(),wob=mode==='play'&&playing?takeWobble((it,tt)=>playing.preview?previewPose(it,playing.scene.take,tt):poseAt(it,playing.scene.take,tt),playing.t):liveWobble(scene),mats=sceneMats(scene,poseNow,T,true,wob);
  drawScene(ctx,scene,poseNow,T,mats,{wx:{...weatherNow(scene),dens:perf.q<.75?.55:1}}); // a slow device shows fewer drops on screen (never in the video)
  if(mode==='setup'&&scene.sea!=null){ const y=scene.sea*H; ctx.save(); ctx.setLineDash([14*px,8*px]); ctx.lineWidth=3*px; ctx.strokeStyle='#2f8fe0'; ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); ctx.restore(); } // sea level guide: setup only, never in the video
  // Off-stage "wings": cutouts stay visible here for the performer, but the video crops them out.
  ctx.save(); ctx.globalAlpha=.55; for(const it of scene.items){ const e=mats.get(it.id),c=cornersOf(e); if(!c) continue; const xs=[c.tl[0],c.tr[0],c.br[0],c.bl[0]],ys=[c.tl[1],c.tr[1],c.br[1],c.bl[1]];
    if(Math.min(...xs)<0||Math.max(...xs)>W||Math.min(...ys)<0||Math.max(...ys)>H){ ctx.save(); ctx.beginPath(); ctx.rect(-MX,-MY,VW,VH); ctx.rect(0,0,W,H); ctx.clip('evenodd'); drawWith(ctx,e); ctx.restore(); } } ctx.restore();
  ctx.strokeStyle=mode==='rec'?'#ff4a33':'#fff'; ctx.lineWidth=(mode==='rec'?5:2)/vs*dpr; if(playing&&playing.over){ ctx.strokeStyle='#8a8580'; ctx.lineWidth=5/vs*dpr; ctx.setLineDash([16/vs*dpr,10/vs*dpr]); } ctx.strokeRect(0,0,W,H); ctx.setLineDash([]);
  const badge=(x,y,ch,fill)=>{ ctx.beginPath(); ctx.arc(x,y,15*px,0,7); ctx.fillStyle=fill||'#fffaf0'; ctx.fill(); ctx.lineWidth=2*px; ctx.strokeStyle='#2a2320'; ctx.stroke(); ctx.fillStyle='#2a2320'; ctx.fillText(ch,x,y+1*px); };
  if(mode==='setup'){ ctx.font=`${Math.round(20*px)}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    for(const s of scene.items){ if(!s.fixed) continue; const c=cornersOf(mats.get(s.id)); if(!c) continue; badge(Math.min(c.tl[0],c.tr[0],c.br[0],c.bl[0])+14*px,Math.min(c.tl[1],c.tr[1],c.br[1],c.bl[1])+14*px,'📌'); }
    // links: shown only for the selected cutout and whatever it is stuck to, to keep the stage tidy
    for(const s of scene.items){ if(!s.link||(s.id!==selId&&s.link!==selId)) continue; const e=mats.get(s.id),f=mats.get(s.link); if(!e||!f) continue; const a=centreOf(e),b=centreOf(f);
      ctx.setLineDash([10*px,7*px]); ctx.lineWidth=4*px; ctx.strokeStyle='#2a2320'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.lineWidth=2*px; ctx.strokeStyle='#ffe08a'; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(a[0],a[1],7*px,0,7); ctx.fillStyle='#ffe08a'; ctx.fill(); ctx.stroke(); }
    if(linkPick){ ctx.font=`${Math.round(24*px)}px sans-serif`; for(const o of linkCands()){ const e=mats.get(o.id); if(!e) continue; const [x,y]=centreOf(e); ctx.beginPath(); ctx.arc(x,y,28*px,0,7); ctx.fillStyle='#ffe08a'; ctx.fill(); ctx.lineWidth=3*px; ctx.strokeStyle='#2a2320'; ctx.stroke(); ctx.fillStyle='#2a2320'; ctx.fillText('🔗',x,y+1*px); } } }
  if((mode==='setup'||mode==='rec'||mode==='count')&&!linkPick){ ctx.font=`${Math.round(22*px)}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; const held=new Set([...grabs.values()].filter(g=>g.group).map(g=>g.id));
    for(const s of scene.items){ if(!scene.items.some(o=>o.link===s.id)||(mode!=='setup'&&s.fixed)) continue; const e=mats.get(s.id); if(!e) continue; const [x,y]=centreOf(e),on=held.has(s.id); ctx.beginPath(); ctx.arc(x,y,(on?26:22)*px,0,7); ctx.fillStyle=on?'#fff3c4':'#ffe08aee'; ctx.fill(); ctx.lineWidth=3*px; ctx.strokeStyle='#2a2320'; ctx.stroke(); ctx.fillStyle='#2a2320'; ctx.fillText('🔗',x,y+1*px); } }
  drawPaths(scene,mats,px); drawTrail(mats,px);
  for(const it of activeItems()){ const e=mats.get(it.id),c=cornersOf(e); if(!c) continue; ctx.setLineDash([8*px,6*px]); ctx.lineWidth=2*px; ctx.strokeStyle='#fff'; ctx.beginPath(); ctx.moveTo(...c.tl); ctx.lineTo(...c.tr); ctx.lineTo(...c.br); ctx.lineTo(...c.bl); ctx.closePath(); ctx.stroke(); ctx.strokeStyle='#000'; ctx.lineDashOffset=8*px; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset=0;
    if(!linkPick&&!(mode==='rec'&&it.fixed)){ const [hx,hy]=handlePos(e,c,px); ctx.beginPath(); ctx.moveTo(...c.tr); ctx.lineTo(hx,hy); ctx.lineWidth=4*px; ctx.strokeStyle='#2a2320aa'; ctx.stroke(); ctx.lineWidth=2*px; ctx.strokeStyle='#fff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx,hy,11*px,0,7); ctx.fillStyle='#0b6e6e'; ctx.fill(); ctx.lineWidth=2.5*px; ctx.strokeStyle='#fff'; ctx.stroke(); } }
}
/* Boxes and turn/resize handles show on the selected cutout and on every cutout a finger is moving. */
function activeItems(){ if(mode==='play') return []; const ids=new Set([...grabs.values()].map(g=>g.id)); if(selId) ids.add(selId); return cur().items.filter(i=>ids.has(i.id)); }
/* The handle sits a little way out from the top-right corner, so it doesn't cover a small cutout and fingers don't catch it by accident. */
function handlePos(e,c,px){ const [cx,cy]=centreOf(e),vx=c.tr[0]-cx,vy=c.tr[1]-cy,L=Math.hypot(vx,vy)||1; return [c.tr[0]+vx/L*26*px,c.tr[1]+vy/L*26*px]; }

/* In setup, cutouts with a taught move stand still (so they're easy to grab) and show the path they'll follow. */
function drawPaths(scene,mats,px){
  if(mode!=='setup'||teach&&teach.active) return; ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round';
  for(const it of scene.items){ if(!loopOn(it)) continue; const e=mats.get(it.id); if(!e) continue; const P=e.P||I6,on=it.id===selId,F=it.loop.frames;
    const pts=F.map(f=>{ const q=loopPose(it,f[0]); return mapp(P,q.x,q.y); }); if(pts.length<2) continue;
    ctx.beginPath(); ctx.moveTo(...pts[0]); for(const q of pts) ctx.lineTo(...q); ctx.closePath();
    ctx.globalAlpha=on?1:.55; ctx.setLineDash([]); ctx.lineWidth=(on?8:6)*px; ctx.strokeStyle='#2a232077'; ctx.stroke();
    ctx.setLineDash([.1,(on?12:14)*px]); ctx.lineWidth=(on?6:4)*px; ctx.strokeStyle='#ffe08a'; ctx.stroke(); ctx.setLineDash([]);
    const [x,y]=pts[0]; ctx.beginPath(); ctx.arc(x,y,(on?9:7)*px,0,7); ctx.fillStyle='#fffaf0'; ctx.fill(); ctx.lineWidth=2.5*px; ctx.strokeStyle='#2a2320'; ctx.stroke();
    // a small arrowhead partway along, so the direction is clear
    const k=Math.min(pts.length-1,Math.max(2,pts.length/4|0)),[ax,ay]=pts[k],[bx,by]=pts[k-2],ang=Math.atan2(ay-by,ax-bx),r=(on?14:11)*px;
    ctx.beginPath(); ctx.moveTo(ax+Math.cos(ang)*r,ay+Math.sin(ang)*r); ctx.lineTo(ax+Math.cos(ang+2.5)*r,ay+Math.sin(ang+2.5)*r); ctx.lineTo(ax+Math.cos(ang-2.5)*r,ay+Math.sin(ang-2.5)*r); ctx.closePath(); ctx.fillStyle='#ffe08a'; ctx.fill(); ctx.lineWidth=2*px; ctx.stroke(); }
  ctx.restore();
}
/* While teaching a move: a faint copy where it started, a dotted trail of where it has been,
   and a start ring that turns green when it's back home, so the loop joins up smoothly. */
function drawTrail(mats,px){
  if(!teach||!teach.active||mode!=='setup') return; const e=mats.get(teach.id); if(!e) return; const c=centreOf(e);
  if(!teach.ghost){ teach.ghost=e; teach.trail=[c]; }
  const T=teach.trail,L=T[T.length-1]; if(Math.hypot(c[0]-L[0],c[1]-L[1])>3) T.push(c);
  ctx.save(); ctx.globalAlpha=.28; drawWith(ctx,teach.ghost); ctx.restore();
  ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); ctx.moveTo(...T[0]); for(const q of T) ctx.lineTo(...q); ctx.lineTo(...c);
  ctx.lineWidth=9*px; ctx.strokeStyle='#2a232088'; ctx.stroke(); ctx.setLineDash([.1,12*px]); ctx.lineWidth=6*px; ctx.strokeStyle='#ffe08a'; ctx.stroke(); ctx.setLineDash([]);
  const s=T[0],gone=T.some(q=>Math.hypot(q[0]-s[0],q[1]-s[1])>60),home=gone&&Math.hypot(c[0]-s[0],c[1]-s[1])<40;
  ctx.beginPath(); ctx.arc(s[0],s[1],(home?24:18)*px,0,7); ctx.fillStyle=home?'#2a9d4a':'#fffaf0'; ctx.fill(); ctx.lineWidth=3*px; ctx.strokeStyle='#2a2320'; ctx.stroke();
  ctx.font=`900 ${Math.round(15*px)}px "Nunito",sans-serif`; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.lineWidth=4*px; ctx.strokeStyle='#2a2320'; ctx.strokeText(home?'Let go!':'Start',s[0],s[1]-(home?28:22)*px); ctx.fillStyle='#fff'; ctx.fillText(home?'Let go!':'Start',s[0],s[1]-(home?28:22)*px);
  ctx.beginPath(); ctx.arc(c[0],c[1],7*px,0,7); ctx.fillStyle='#ffe08a'; ctx.fill(); ctx.lineWidth=2.5*px; ctx.stroke(); ctx.restore();
}

/* ---------- pointer control: every finger moves its own cutout ---------- */
const live=new Map(); let rec=null; const grabs=new Map();
const world=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*VW-MX,(e.clientY-r.top)/r.height*VH-MY]; };
/* Scenery can't be grabbed while recording, so taps go through to the cutouts behind it.
   While setting up, movable cutouts are picked first and scenery only if nothing else is there. */
let hitGroup=false;
/* Taps go through the see-through gaps in a cutout (between an arm and a body, say) to whatever is behind.
   First look for a cutout drawn right under the finger; only if there's none, allow a near miss. */
const cssPx=()=>dpr/vs; // stage units per screen pixel
function hit(x,y,touch){ hitGroup=false; const mats=matsNow(); for(const tol of [0,(touch?14:7)*cssPx(),Infinity]){ /* Infinity: anywhere in its box, if nothing else is there */ const it=hitAny(x,y,false,mats,tol)||(mode==='setup'?hitAny(x,y,true,mats,tol):null); if(it) return it; } return null; }
function pixelHit(e,x,y,tol=0){ if(!e||!e.im) return false; const sc=Math.hypot(e.m[2],e.m[3])||.01,[lx,ly]=mapp(minv(e.m),x,y),w=e.im.naturalWidth,h=e.im.naturalHeight;
  if(tol===Infinity){ const [lx,ly]=mapp(minv(e.m),x,y); return Math.abs(lx)<=e.im.naturalWidth/2&&Math.abs(ly)<=e.im.naturalHeight/2; }
  let ti=tol/sc; if(e.it&&e.it.edge) ti+=clamp(Math.max(w,h)*.024,5,34); // the paper edge is part of what you see
  if(Math.abs(lx)>w/2+ti||Math.abs(ly)>h/2+ti) return false; const hm=hitMaps.get(e.it.assetId); if(!hm) return true;
  const u=(lx/w+.5)*hm.w|0,v=(ly/h+.5)*hm.h|0,r=Math.min(10,Math.ceil(ti*hm.w/w)),on=(X,Y)=>X>=0&&Y>=0&&X<hm.w&&Y<hm.h&&hm.a[Y*hm.w+X]>40;
  if(r<=0) return on(u,v); for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++){ if(a*a+b*b<=r*r+1&&on(u+a,v+b)) return true; } return false; }
function movableMaster(it){ let p=it,n=0; while(p&&p.link&&n++<16){ p=cur().items.find(i=>i.id===p.link); if(p&&!p.fixed) return p; } return null; }
function hitAny(x,y,scenery,mats,tol){
  const items=cur().items; for(let i=items.length-1;i>=0;i--){ const it=items[i]; if(!pixelHit(mats.get(it.id),x,y,tol)) continue;
    if(scenery){ if(it.fixed) return it; continue; }
    if(!it.fixed) return it;
    } // pinned cutouts can't be grabbed while recording: the tap goes through to what's behind
  return null;
}
function target(it){ if(mode==='rec'){ touchRec(it); return live.get(it.id); } return it; }
function touchRec(it){ if(rec&&rec.layer&&!rec.over[it.id]) rec.over[it.id]=recTime(); }
function parentMat(it){ if(!it.link) return I6; const e=matsNow().get(it.id); return e?e.P:I6; }
function centreW(it,p){ return mapp(parentMat(it),p.x,p.y); }
function placeCentre(it,p,wx,wy){ const [x,y]=mapp(minv(parentMat(it)),wx,wy); p.x=x; p.y=y; }
const turnSign=it=>mdet(parentMat(it))<0?-1:1;
/* Moving a master on its own: the cutouts stuck to it stay where they are on the stage.
   (Grab the 🔗 circle in its middle to take them along.) */
function keepKids(it,change){ const sc=cur(),kids=sc.items.filter(o=>o.link===it.id); if(!kids.length){ change(); return; }
  const before=sceneMats(sc,poseNow,0,false),Wk=kids.map(k=>before.get(k.id).m); change();
  const e=sceneMats(sc,poseNow,0,false).get(it.id); if(!e) return; const Pi=minv(e.m);
  kids.forEach((k,i)=>{ if([...grabs.values()].some(g=>g.id===k.id)) return; const q=target(k),d=mdecomp(mmul(Pi,Wk[i])); q.x=d.x; q.y=d.y; q.s=d.s; q.r=d.r-(q.tilt||0); q.flip=d.flip; }); }
const hasKids=it=>cur().items.some(o=>o.link===it.id);
function chainAt(x,y,touch){ if(mode!=='setup'&&mode!=='rec') return null; const mats=matsNow(),items=cur().items,R=(touch?34:26)/vs*dpr; for(let i=items.length-1;i>=0;i--){ const it=items[i]; if(!hasKids(it)||(mode==='rec'&&it.fixed)) continue; const e=mats.get(it.id); if(!e) continue; const [cx,cy]=centreOf(e); if(Math.hypot(x-cx,y-cy)<R) return it; } return null; }
const groupGrab=id=>[...grabs.values()].some(g=>g.id===id&&g.group);
function clampFor(it,p){ if(it.link) p.s=clamp(p.s,.005,60); else clampPose(p); }
function clampPose(p){ p.x=clamp(p.x,-MX+20,W+MX-20); p.y=clamp(p.y,-MY+20,H+MY-20); p.s=clamp(p.s,.03,8); }
let setupMoved=false,teach=null,linkPick=null;
const nameOf=it=>(project.assets[it.assetId]||{}).name||'it';
function isAbove(anc,o){ let p=o,n=0; const sc=cur(); while(p&&p.link&&n++<16){ if(p.link===anc.id) return true; p=sc.items.find(i=>i.id===p.link); } return false; } // is o stuck (directly or not) to anc?
const linkCands=()=>{ const it=cur().items.find(i=>i.id===(linkPick&&linkPick.id)); return it?cur().items.filter(o=>o.id!==it.id&&!isAbove(it,o)):[]; };
function showHint(t){ $('teachHint').textContent=t; $('teachHint').hidden=!t; }
function linkCancel(){ linkPick=null; showHint(''); }
function linkStart(){ const it=sel(); if(!it||mode!=='setup') return; if(teach){ teach=null; }
  if(it.link){ checkpoint(); relink(cur(),it,null); updateItemBar(); dirty(); toast('Unstuck. '+nameOf(it)+' moves on its own again.',2200); return; }
  if(linkPick){ linkCancel(); return; } linkPick={id:it.id}; if(!linkCands().length){ linkCancel(); toast('Add another cutout first, so this one has something to stick to.'); return; }
  showHint('Tap what '+nameOf(it)+' should stick to'); }
function pickLink(x,y){ const child=cur().items.find(i=>i.id===linkPick.id),mats=matsNow(),cands=linkCands(); let best=null,bd=40/vs*dpr;
  for(const o of cands){ const e=mats.get(o.id); if(!e) continue; const [cx,cy]=centreOf(e),d=Math.hypot(x-cx,y-cy); if(d<bd){ bd=d; best=o; } }
  if(!best) for(let i=cur().items.length-1;i>=0;i--){ const o=cur().items[i]; if(cands.includes(o)&&pixelHit(mats.get(o.id),x,y,8*cssPx())){ best=o; break; } }
  linkCancel(); if(!best||!child) return; checkpoint(); relink(cur(),child,best.id); selId=child.id; updateItemBar(); dirty();
  toast(nameOf(child)+' is stuck to '+nameOf(best)+'. Drag the 🔗 in the middle of '+nameOf(best)+' to move them together.',3600); }
/* Change what a cutout is stuck to without it jumping: its pose, recorded movement and taught move are
   converted from the old master's space to the new one's. */
function relink(scene,it,to){
  const base=sceneMats(scene,i=>i,0,false),oldP=base.get(it.id).P,newP=to?base.get(to).m:I6,im=imgs.get(it.assetId),conv=(P0,P1,q)=>{ const w=mmul(P0,localMat(it,{...q,tilt:0},im,null)),d=mdecomp(mmul(minv(P1),w)); return {x:d.x,y:d.y,s:d.s,r:d.r,flip:d.flip}; };
  Object.assign(it,conv(oldP,newP,it));
  if(it.loop&&it.loop.frames){ const flipR=Math.sign(mdet(oldP))*Math.sign(mdet(newP)),L=mmul(minv(newP),oldP); it.loop.frames=it.loop.frames.map(f=>{ const [dx,dy]=mlin(L,f[1],f[2]); return [f[0],r3(dx),r3(dy),f[3],r3(f[4]*flipR)]; }); }
  const tr=scene.take&&scene.take.tracks[it.id];
  if(tr) scene.take.tracks[it.id]=tr.map(f=>{ const ms=sceneMats(scene,i=>poseAt(i,scene.take,f[0]),f[0],false),P0=ms.get(it.id).P,P1=to?ms.get(to).m:I6,q=conv(P0,P1,{x:f[1],y:f[2],s:f[3],r:f[4],flip:!!f[5]}); return [f[0],r3(q.x),r3(q.y),r3(q.s),r3(q.r),q.flip?1:0,f[6]]; });
  if(to) it.link=to; else delete it.link;
}
function unstickFrom(scene,ids){ for(const o of scene.items) if(o.link&&ids.includes(o.link)&&!ids.includes(o.id)){ const m=scene.items.find(i=>i.id===o.link); relink(scene,o,m&&m.link&&!ids.includes(m.link)?m.link:null); } }
function teachStart(){ const it=sel(); if(!it) return; linkCancel(); if(teach){ teach=null; showHint(''); return; } teach={id:it.id,active:false}; showHint('Drag it the way it should move. Bring it back to the start, then let go.'); }
function teachTick(now){ if(!teach||!teach.active) return; const it=cur().items.find(i=>i.id===teach.id); if(!it) return; const t=(now-teach.t0)/1000; if(t-teach.lastT<1/30) return; teach.lastT=t; const s=teach.start; teach.frames.push([r3(t),r3(it.x-s.x),r3(it.y-s.y),r3(it.s/s.s),r3(it.r-s.r)]); }
function teachEnd(){ const it=cur().items.find(i=>i.id===teach.id),T=teach; teach=null; $('teachHint').hidden=true; if(!it) return; const s=T.start,F=T.frames; const far=F.reduce((a,f)=>Math.max(a,Math.hypot(f[1],f[2])),0),last=F[F.length-1];
  Object.assign(it,{x:s.x,y:s.y,s:s.s,r:s.r});
  if(!last||last[0]<.25||(far<12&&!F.some(f=>Math.abs(f[3]-1)>.05||Math.abs(f[4])>.1))){ toast('Drag it further to teach a move.'); return; }
  const backT=Math.min(1,.25+Math.hypot(last[1],last[2])/500),dur=r3(last[0]+backT); it.loop={on:true,dur,frames:[[0,0,0,1,0],...F,[dur,0,0,1,0]]}; selId=null; updateItemBar(); dirty(); toast('It will repeat that move. Press Record when you are ready.'); }
function beforeMove(){ if(mode==='setup'&&!setupMoved){ setupMoved=true; checkpoint(); } }
let lastTap={t:0,id:null};
function rebase(id){ // when fingers join or leave a cutout, restart the gesture from its present pose
  const pts=[...grabs.values()].filter(g=>g.id===id&&g.kind==='drag'), it=cur().items.find(i=>i.id===id); if(!it) return; const p=poseNow(it),[cx,cy]=centreW(it,p);
  if(pts.length===1&&pts[0].kind==='drag'){ pts[0].ox=cx-pts[0].x; pts[0].oy=cy-pts[0].y; }
  if(pts.length>=2){ const [a,b]=pts; it.__g={d:Math.hypot(a.x-b.x,a.y-b.y)||1,a:Math.atan2(b.y-a.y,b.x-a.x),s:p.s,r:p.r,cx,cy,mx:(a.x+b.x)/2,my:(a.y+b.y)/2}; }
}
document.addEventListener('pointerdown',()=>{ try{ Sound.wake(60); }catch(_){} },true); // any tap keeps the speakers ready for a minute
cv.addEventListener('pointerdown',e=>{
  if(mode==='play'||mode==='count'){ return; } e.preventDefault(); cv.focus({preventScroll:true}); try{ cv.setPointerCapture(e.pointerId); }catch(_){}
  const [x,y]=world(e); setupMoved=false;
  if(linkPick){ pickLink(x,y); return; }
  if(!teach){ const mats=matsNow(),px=cssPx(),R=(e.pointerType==='touch'?22:15)*px; for(const s of activeItems().reverse()){ if((mode==='rec'&&s.fixed)||[...grabs.values()].some(g=>g.id===s.id)) continue; const m=mats.get(s.id),c=cornersOf(m); if(!c) continue; const [hx,hy]=handlePos(m,c,px); if(Math.hypot(x-hx,y-hy)<R){ selId=s.id; updateItemBar(); const p=poseNow(s),[cx,cy]=centreW(s,p); grabs.set(e.pointerId,{id:s.id,kind:'handle',x,y,d0:Math.hypot(x-cx,y-cy)||1,a0:Math.atan2(y-cy,x-cx),s0:p.s,r0:p.r,moved:true}); return; } } }
  const ch=!teach&&chainAt(x,y,e.pointerType==='touch');
  if(ch){ selId=ch.id; updateItemBar(); grabs.set(e.pointerId,{id:ch.id,kind:'drag',group:true,x,y,sx:x,sy:y,t:performance.now(),moved:false,ox:0,oy:0}); rebase(ch.id); return; }
  let it=hit(x,y,e.pointerType==='touch');
  if(!it&&mode==='setup'&&grabs.size===1){ const g=[...grabs.values()][0]; it=cur().items.find(i=>i.id===g.id)||null; }
  if(!it){ if(!grabs.size){ selId=null; updateItemBar(); } return; }
  if(teach&&it.id!==teach.id) return;
  selId=it.id; updateItemBar(); if(teach&&!teach.active&&mode==='setup'){ checkpoint(); setupMoved=true; Object.assign(teach,{active:true,t0:performance.now(),lastT:-1,frames:[],start:{x:it.x,y:it.y,s:it.s,r:it.r}}); }
  grabs.set(e.pointerId,{id:it.id,kind:'drag',group:hitGroup,x,y,sx:x,sy:y,t:performance.now(),moved:false,ox:0,oy:0}); rebase(it.id);
});
cv.addEventListener('pointermove',e=>{
  const g=grabs.get(e.pointerId); if(!g) return; e.preventDefault(); const [x,y]=world(e); g.x=x; g.y=y;
  const it=cur().items.find(i=>i.id===g.id); if(!it) return;
  if(g.kind==='handle'){ beforeMove(); keepKids(it,()=>{ const p=target(it),[cx,cy]=centreW(it,p); p.s=g.s0*Math.hypot(x-cx,y-cy)/g.d0; p.r=g.r0+(Math.atan2(y-cy,x-cx)-g.a0)*turnSign(it); clampFor(it,p); }); dirtyIf(); return; }
  if(!g.moved&&Math.hypot(x-g.sx,y-g.sy)>4) g.moved=true; if(!g.moved) return;
  const pts=[...grabs.values()].filter(q=>q.id===g.id&&q.kind==='drag'); beforeMove();
  const move=()=>{ const p=target(it);
    if(pts.length>=2&&it.__g){ const [a,b]=pts,G=it.__g; p.s=G.s*Math.hypot(a.x-b.x,a.y-b.y)/G.d; p.r=G.r+(Math.atan2(b.y-a.y,b.x-a.x)-G.a)*turnSign(it); placeCentre(it,p,G.cx+(a.x+b.x)/2-G.mx,G.cy+(a.y+b.y)/2-G.my); }
    else placeCentre(it,p,x+g.ox,y+g.oy);
    clampFor(it,p); };
  if(groupGrab(it.id)) move(); else keepKids(it,move); dirtyIf();
});
function dirtyIf(){ if(mode==='setup') dirty(); }
function endPtr(e){
  const g=grabs.get(e.pointerId); if(!g) return; grabs.delete(e.pointerId); rebase(g.id); if(teach&&teach.active&&teach.id===g.id&&![...grabs.values()].some(q=>q.id===g.id)){ teachEnd(); return; }
  if(g.kind==='drag'&&!g.moved&&performance.now()-g.t<320){ const n=performance.now(); if(lastTap.id===g.id&&n-lastTap.t<340){ flip(); lastTap={t:0,id:null}; } else lastTap={t:n,id:g.id}; }
}
cv.addEventListener('pointerup',endPtr); cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('wheel',e=>{ if(mode==='play'||mode==='count') return; const [x,y]=world(e),it=hit(x,y,false)||sel(); if(!it) return; e.preventDefault(); selId=it.id; updateItemBar(); if(mode==='setup'&&!cv.__wheel){ checkpoint(); cv.__wheel=setTimeout(()=>cv.__wheel=0,500); } keepKids(it,()=>{ const p=target(it); if(e.shiftKey) p.r+=e.deltaY*.0025; else p.s=clamp(p.s*Math.exp(-e.deltaY*.0012),.005,60); }); dirtyIf(); },{passive:false});

function flip(){ const it=sel(); if(!it) return; if(mode==='setup') checkpoint(); keepKids(it,()=>{ const p=target(it); p.flip=!p.flip; }); dirtyIf(); }

/* ---------- recording ---------- */
const recTime=()=>Sound.audioCtx().currentTime-rec.t0;
let micSilent=false,stopAudio=null,voiceWanted=true,micOK=false,rafId=0,lastTick=0;
async function preload(scene){ const assets=project.assets,map=new Map(); for(const r of Sound.refsFor(scene)){ try{ map.set(r,await Sound.buffer(r,assets)); }catch(e){ console.warn('sound',r,e); } } return r=>map.get(r)||null; }
function mixNow(){ return project.mix; }
/* While the microphone is recording, the background sound and music stay silent, so they can't play through the
   speakers and get picked up on the voice track. They are still part of the scene: Preview and the video mix them in. */
const recMix=()=>micOK?{...project.mix,ambience:0,music:0}:project.mix;
let stopPreview=()=>{}; // set up with the Sounds tab's ▶ buttons
/* Cancel before the recording starts: Cancel (where Stop will be), a tap on the countdown, or Esc. Nothing is recorded. */
let countCancel=false,countWake=null;
function askCancelCount(){ if(mode!=='count') return; countCancel=true; if(countWake) countWake(); }
function cancelCount(){ Sound.micDiscard(); micOK=false; mode='setup'; if(!keepMic()){ Sound.micStop(); micUI(); } setLive(false); refreshAll(); toast('Recording cancelled.',1500); }
async function startRecording(layer,again,noVoice){
  if(mode!=='setup') return; const scene=cur();
  if(scene.take&&!layer&&!again){ const v=await ask('Scene '+(project.scenes.indexOf(scene)+1)+' already has a recording','Add to it: the scene plays while you move another cutout or add more voice. Replace it: start this scene again. You can Undo either one.',[['Cancel',null],['＋ Add to it','add','primary'],['Replace it','y','danger']]); if(!v) return; if(v==='add') layer=true; }
  if(!scene.items.length&&!layer&&!again){ const v=await ask('Nothing on stage yet','Add a cutout first, or record anyway to narrate over just the backdrop.',[['Go back',null],['Record anyway',1,'primary']]); if(!v) return; }
  stopPreview(); Sound.audioCtx(); Sound.wake(36000); selId=layer?selId:null; updateItemBar(); // speakers stay awake for the whole recording
  voiceWanted=$('voiceOn').checked&&!noVoice; micOK=false;
  micHold=0; micPaused=false; clearTimeout(micBackT);
  if(voiceWanted){ micOK=await micReadyForRec(); if(micOK===null){ refreshAll(); return; } }
  else if(Sound.mic.stream){ Sound.micStop(); micUI(); } // no voice wanted: free the microphone so Windows doesn't mute the sounds
  mode='count'; setLive(true); $('countdown').hidden=false;
  if(micOK&&(scene.ambience||scene.music)) toast('Music and background sounds are off while you record, so they stay off your voice. Preview and the video include them.',4200);
  if(micOK){ await Sound.micReady(); Sound.micCollect(); } // listen from the countdown on, so the voice is there from the very first moment
  countCancel=false; $('stopBtn').lastChild.textContent=' Cancel'; $('stopBtn').querySelector('.sq').hidden=true; $('stopBtn').classList.add('cancel'); $('countdown').classList.add('canCancel');
  const buf=await preload(scene); for(const r of scenePads(scene)) Sound.buffer(r,project.assets).catch(()=>{});
  for(const n of [3,2,1]){ if(countCancel) break; $('countdown').innerHTML=n+(micOK?'<span class="shh">🤫 Shh! Total silence…</span>':'')+'<small>Tap to cancel</small>'; await new Promise(r=>{ countWake=r; setTimeout(r,700); }); }
  countWake=null; $('stopBtn').classList.remove('cancel'); $('countdown').classList.remove('canCancel'); $('countdown').hidden=true;
  if(countCancel||mode!=='count'){ cancelCount(); return; }
  /* The countdown doubles as a microphone test, so a dead microphone is caught before any animating, not after:
     a working one always picks up a little room noise, even when nobody is talking. */
  /* ...and the silent countdown is also a sample of the room's background noise, used for noise removal. A sample the
     teacher recorded on purpose (Audio settings) is kept instead. */
  if(micOK){ const P=Sound.micNoise(); if(P&&!(project.noise&&project.noise.manual)){ P.when=Date.now(); P.auto=true; project.noise=P; Sound.setNoise(P); } }
  if(micOK){ const pk=Sound.micPeek(); if(!pk.n||pk.peak<.0002){ Sound.micDiscard(); micOK=false; Sound.micStop(); mode='setup'; setLive(false); $('stopBtn').lastChild.textContent=' Stop'; $('stopBtn').querySelector('.sq').hidden=false; refreshAll(); micUI();
      const v=await ask("🎤 The microphone isn't picking anything up",'It is switched on but hearing nothing, not even the room. Check nothing is covering it, and that no other app (a call, FaceTime, Siri or a recording app) is using it. On an iPad, check Settings › Apps › Safari (or Chrome) › Microphone is allowed.',[['Cancel',null],['Record without voice','no'],['Try again','again','primary']]);
      if(v==='again') startRecording(layer,true); else if(v==='no') startRecording(layer,true,true); return; } }
  $('stopBtn').lastChild.textContent=' Stop'; $('stopBtn').querySelector('.sq').hidden=false; beginTake(scene,layer,buf);
}
function beginTake(scene,layer,buf){
  const c=Sound.audioCtx(); live.clear();
  for(const it of scene.items){ const p=layer?poseAt(it,scene.take,0):it; live.set(it.id,{x:p.x,y:p.y,s:p.s,r:p.r,flip:!!p.flip,tilt:p.tilt||0}); }
  const t0=c.currentTime+.04; console.info('Recording started. Sound: '+c.state+', delay to speakers about '+Math.round(((c.outputLatency||0)+(c.baseLatency||0))*1000)+' ms');
  rec={scene,layer:!!layer,t0,tracks:{},last:{},over:{},loopS:{},fx:[],wx:[],prevT:0,lastPush:{},vel:{}};
  for(const [id,p] of live) rec.last[id]={...p};
  stopAudio=Sound.schedule(c,Sound.master(c),scene,t0,buf,recMix(),{dur:Infinity,withTake:!!layer});
  if(micOK&&!Sound.micCollecting()) Sound.micCollect();
  mode='rec'; $('nextSceneBtn').hidden=!nextOpen();
}
const nextOpen=()=>{ const i=project.scenes.indexOf(cur()),n=project.scenes[i+1]; return !!(n&&!n.take)&&!rec?.layer; };
function sample(t,dt){
  for(const it of rec.scene.items){
    const p=live.get(it.id); if(!p) continue; const id=it.id;
    if(rec.layer&&!rec.over[id]&&(rec.scene.take.tracks[id]||!loopOn(it))){ const q=poseAt(it,rec.scene.take,t); Object.assign(p,{x:q.x,y:q.y,s:q.s,r:q.r,flip:!!q.flip,tilt:q.tilt||0}); rec.last[id]={...p}; rec.prevT=t; continue; }
    if(loopOn(it)){ // the loop pauses while held, then glides back to where it was grabbed and carries on
      const st=rec.loopS[id]||(rec.loopS[id]={clock:t}), held=[...grabs.values()].some(g=>g.id===id);
      if(held){ if(!st.held){ st.held=true; st.back=st.glide?st.glide.to:{x:p.x,y:p.y,s:p.s,r:p.r}; st.glide=null; } }
      else if(st.held){ st.held=false; st.glide={t:0,from:{x:p.x,y:p.y,s:p.s,r:p.r},to:st.back}; }
      else if(st.glide){ st.glide.t+=dt/.5; const k=Math.min(1,st.glide.t),e=k*k*(3-2*k),A=st.glide.from,B=st.glide.to; p.x=A.x+(B.x-A.x)*e; p.y=A.y+(B.y-A.y)*e; p.s=A.s+(B.s-A.s)*e; p.r=A.r+(B.r-A.r)*e; if(k>=1) st.glide=null; }
      else { st.clock+=dt; const q=loopPose(it,st.clock); p.x=q.x; p.y=q.y; p.s=q.s; p.r=q.r; }
    }
    const l=rec.last[id];
    { const vx=(p.x-l.x)/Math.max(dt,.001), held=[...grabs.values()].some(g=>g.id===id)||loopOn(it), goal=held?clamp(vx*.00028,-.2,.2):0,lean=()=>{ p.tilt+=(goal-p.tilt)*Math.min(1,dt*11); if(Math.abs(p.tilt)<.001) p.tilt=0; };
      if(p.tilt!==goal&&!groupGrab(id)) keepKids(it,lean); else lean(); } // the lean when dragged mustn't swing the cutouts stuck to it
    const changed=Math.abs(p.x-l.x)>.05||Math.abs(p.y-l.y)>.05||Math.abs(p.s-l.s)>.0005||Math.abs(p.r-l.r)>.0005||p.flip!==l.flip||Math.abs(p.tilt-l.tilt)>.001;
    if(!changed) continue;
    const tr=rec.tracks[id]||(rec.tracks[id]=[]), lp=rec.lastPush[id]||-1;
    if(t-lp<.024) { continue; }
    if(tr.length===0||t-lp>.09) tr.push(frame(Math.max(0,t-dt),l));   // hold the rest pose right up to this move
    tr.push(frame(t,p)); rec.lastPush[id]=t; rec.last[id]={...p};
  }
}
const r3=n=>Math.round(n*1000)/1000;
const frame=(t,p)=>[r3(t),r3(p.x),r3(p.y),r3(p.s),r3(p.r),p.flip?1:0,r3(p.tilt)];
function finishTake(){ Sound.wake(60,true);
  if(!rec) return; const t=recTime(), scene=rec.scene;
  sample(t,1/60);
  for(const it of scene.items){ const tr=rec.tracks[it.id],p=live.get(it.id); if(tr&&p&&Math.abs(tr[tr.length-1][1]-p.x)+Math.abs(tr[tr.length-1][2]-p.y)>.05) tr.push(frame(t,p)); }
  checkpoint();
  let voice=null; micSilent=false; if(micOK){ const b=Sound.micTake(rec.t0+Sound.inLag()); /* the microphone's own delay taken off, so the voice lines up with the movement */ micSilent=t>1.5&&(!b||Sound.mic.heard<.0005); if(Sound.mic.lateBy>.05) console.warn('Microphone started '+Sound.mic.lateBy.toFixed(2)+'s late; padded with silence'); if(b){ const a=addAsset('audio',b,'Voice '+new Date().toLocaleTimeString()); voice={assetId:a.id,t:0}; } }
  if(rec.layer&&scene.take){
    const old=scene.take, tracks={...old.tracks};
    for(const id of Object.keys(rec.tracks)){ const T=rec.over[id]??0; tracks[id]=(old.tracks[id]||[]).filter(f=>f[0]<T).concat(rec.tracks[id]); }
    scene.take={dur:Math.max(old.dur,t),tracks,voices:[...(old.voices||[]),...(voice?[voice]:[])],fx:[...(old.fx||[]),...rec.fx].sort((a,b)=>a.t-b.t),wx:[...(old.wx||[]),...rec.wx].sort((a,b)=>a.t-b.t)};
  } else scene.take={dur:t,tracks:rec.tracks,voices:voice?[voice]:[],fx:rec.fx,wx:rec.wx};
  if(stopAudio){ stopAudio(); stopAudio=null; }
  grabs.clear(); rec=null; live.clear();
}
async function stopRecording(){ if(mode==='count') return; if(mode!=='rec') return; const layer=rec&&rec.layer,t=recTime(); finishTake(); micOK=false; mode='setup'; if(!keepMic()){ Sound.micStop(); micUI(); } else if(!Sound.mic.stream) micOn(); setLive(false); refreshAll(); dirty();
  if(!layer&&t<2){ // a very short recording is usually an accidental tap on Stop
    const v=await ask('That was only '+Math.max(.1,t).toFixed(1)+' seconds','The video of this scene would be that short too.',[['Keep it','keep'],['Try again','again','primary']]);
    if(v==='again'&&mode==='setup'){ undo(); startRecording(false,true); return; } }
  if(micSilent){ micSilent=false; // the microphone was open but gave nothing but silence
    await ask('🎤 No sound came from the microphone','The movements were saved, but the voice recording is silent. Check nothing is covering the microphone and no other app (a call, FaceTime, Siri) is using it, and see if the level meter moves when you talk. Then tap Redo, or Add to it, to record the voice again.',[['OK',1,'primary']]); }
  toast('Recorded! Press Preview to watch it.'); }
async function nextScene(){ if(mode!=='rec'||!nextOpen()) return; const i=project.scenes.indexOf(cur()); finishTake(); const n=project.scenes[i+1]; curId=n.id; selId=null; mode='count'; const buf=await preload(n); renderScenes(); showScript(); renderPads(); beginTake(n,false,buf); }
function showScript(){ const s=cur(),a=(mode==='rec'||mode==='count')&&s.script&&project.assets[s.script],v=$('scriptView'); v.hidden=!a; if(a){ if(!a.__u) a.__u=URL.createObjectURL(a.blob); $('scriptImg').src=a.__u; } }
function setLive(on){ if(on) drawer(null); if(!on){ $('mixCol').hidden=true; $('mixRow').hidden=true; } if($('todSlider').paint) setTimeout(paintSliders); document.body.classList.toggle('live',on); document.body.classList.toggle('pv',on&&mode==='play'); showScript(); renderPads(); $('transport').hidden=on; $('recBar').hidden=!on; $('stopBtn').querySelector('.sq').hidden=false; $('stopBtn').lastChild.textContent=' Stop'; $('timer').hidden=false; $('micLevelWrap').hidden=!micOK; $('nextSceneBtn').hidden=true; $('playAllBtn').hidden=!(on&&mode==='play'&&playPreview&&project.scenes.filter(inVideo).length>1); $('timer').textContent='0:00'; resize(); }

/* ---------- live microphone meter and picker ---------- */
function micPref(v){ try{ if(v===undefined) return localStorage.getItem('ca-mic')||''; localStorage.setItem('ca-mic',v); }catch(_){ return ''; } }
function paintMeter(){ const l=Sound.mic.stream?Sound.mic.level:0, pct=l>.002?clamp((20*Math.log10(l)+50)/50,0,1)*100:0; document.querySelectorAll('.micBar').forEach(b=>{ b.style.width=pct+'%'; b.classList.toggle('hot',l>.92); }); }
function micUI(msg){ const on=!!Sound.mic.stream||micPaused,want=$('voiceOn').checked; $('micMeter').hidden=!on; $('micEnable').hidden=on||!want||!!msg||!keepMic(); $('micMeter').classList.toggle('paused',micPaused); $('micMeter').title=micPaused?'Microphone paused while a sound plays':''; $('micMsg').hidden=!msg; $('micMsg').textContent=msg||''; if(!on) $('micSel').hidden=true; }
async function micList(){ if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices) return; const ds=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId!=='default'&&d.deviceId!=='communications'), active=Sound.mic.stream&&Sound.mic.stream.getAudioTracks()[0]?.getSettings().deviceId;
  for(const s of [$('micSel'),$('sfxMicSel')]){ s.innerHTML=''; ds.forEach((d,i)=>{ const o=document.createElement('option'); o.value=d.deviceId; o.textContent=d.label||'Microphone '+(i+1); s.append(o); }); if(active&&ds.some(d=>d.deviceId===active)) s.value=active; }
  $('micSel').hidden=!Sound.mic.stream||ds.length<2; $('sfxMicWrap').hidden=!Sound.mic.stream||!ds.length; }
/* Before recording a voice, make sure the microphone really works: open it, and if it's missing, blocked or has gone
   quiet (iPads can drop it after a call, Siri or another app), try once more, then say so plainly and let the user
   choose: try again, record without a voice, or cancel. Returns true, false (no voice) or null (cancelled). */
const micLive=()=>{ const t=Sound.mic.stream&&Sound.mic.stream.getAudioTracks()[0]; return !!t&&t.readyState==='live'&&!t.muted&&t.enabled; };
async function micReadyForRec(){
  for(;;){ let why=''; try{ if(Sound.mic.stream&&!micLive()) Sound.micStop(); await Sound.micStart(micPref()); }catch(e){ why=e&&e.name; }
    if(!micLive()){ Sound.micStop(); await new Promise(r=>setTimeout(r,300)); try{ await Sound.micStart(micPref()); }catch(e){ why=e&&e.name; } }
    micUI(); if(micLive()) return true;
    const blocked=why==='NotAllowedError'||why==='SecurityError';
    const v=await ask("🎤 The microphone isn't working",blocked?'This website isn\'t allowed to use the microphone. On an iPad: Settings › Apps › Safari (or Chrome) › Microphone › Allow, then come back and tap Try again.':'No microphone could be found, or another app is using it (a call, FaceTime, Siri or a recording app). Close the other app, then tap Try again.',[['Cancel',null],['Record without voice','no'],['Try again','again','primary']]);
    if(v==='no') return false; if(!v) return null; } }
function noiseInfo(){ const P=project.noise; $('noiseInfo').textContent=!P?'No noise sample yet: one is taken during each recording\'s silent countdown.':P.manual?'✓ Your noise sample is saved with this project'+(P.when?' ('+new Date(P.when).toLocaleDateString()+')':'')+'.':'✓ Using the noise heard in the last recording\'s countdown. Record your own sample to use that instead.'; $('noiseClear').hidden=!(P&&P.manual); }
async function recordNoise(){ if(mode!=='setup') return; const b=$('noiseRec'); b.disabled=true;
  try{ const ok=await micReadyForRec(); if(!ok){ return; } await Sound.micReady(); Sound.micCollect();
    for(const n of [3,2,1]){ b.textContent='🤫 Shh… listening '+n; await new Promise(r=>setTimeout(r,1000)); }
    const raw=Sound.micRaw(); if(!raw||raw.length<Sound.audioCtx().sampleRate){ toast("Nothing came from the microphone. Try again.",3000); return; }
    const pk=raw.reduce((m,v)=>Math.max(m,Math.abs(v)),0); if(pk<.0002){ toast("The microphone heard nothing at all. Check it's working, then try again.",3500); return; }
    const P=Sound.noiseProfile(raw); if(!P){ toast('That was too short. Try again.',2500); return; }
    P.when=Date.now(); P.manual=true; project.noise=P; Sound.setNoise(P); $('denoiseToggle').checked=true; try{ localStorage.setItem('ca-denoise','1'); }catch(_){} Sound.setDenoise(true); noiseInfo(); dirty(); toast('Noise sample saved. Press Preview to hear the difference.',3000); }
  finally{ b.disabled=false; b.textContent='🎙️ Record a noise sample'; if(!keepMic()){ Sound.micStop(); micUI(); } } }
async function micOn(){ if(!$('voiceOn').checked) return; try{ await Sound.micStart(micPref()); micUI(); await micList(); }catch(e){ console.warn(e); micUI(e.name==='NotAllowedError'?'Microphone is blocked in the browser settings':"Can't find a microphone"); } }
/* Holding the microphone open makes Windows treat the browser as a phone call, and many laptops then mute
   or turn down every other sound. The always-on level meter can be switched off in the menu. */
const keepMic=()=>{ try{ return localStorage.getItem('ca-micidle')!=='0'; }catch(_){ return true; } };
/* While setting up, the level meter steps aside whenever a sound is played (previews, test sound, effect
   buttons), so Windows doesn't mute it, then comes back once the sound has finished. */
let micHold=0,micBackT=0,micPaused=false;
function quiet(){ if(mode==='rec'||mode==='count'){ return ()=>{}; } micHold++; clearTimeout(micBackT); if(Sound.mic.stream&&keepMic()&&!$('sfxDlg').open){ Sound.micStop(); micPaused=true; micUI(); } let done=false;
  return ()=>{ if(done) return; done=true; micHold=Math.max(0,micHold-1); if(!micHold&&micPaused){ clearTimeout(micBackT); micBackT=setTimeout(()=>{ if(micHold||mode!=='setup') return; micPaused=false; micOn(); },500); } }; }
const quietFor=sec=>{ const r=quiet(); setTimeout(r,sec*1000+150); };
async function micInit(){ if(!keepMic()){ micUI(); return; } let st='prompt'; try{ st=(await navigator.permissions.query({name:'microphone'})).state; }catch(_){} if(st==='granted') micOn(); else micUI(st==='denied'?'Microphone is blocked in the browser settings':''); }

/* ---------- playback ---------- */
let playing=null,playQueue=[];
let playRel=null,expRel=null;
/* ▶ Preview (one scene): the recording plays once and everything else keeps going until Stop.
   ▶▶ Play all: plays the scenes exactly as the video will. */
let playPreview=false;
async function play(scenes,preview){
  if(mode!=='setup') return; playQueue=preview?[...scenes]:scenes.filter(inVideo); if(!playQueue.length) return; playRel=quiet(); playPreview=!!preview; Sound.audioCtx(); mode='play'; selId=null; updateItemBar(); setLive(true); await playNext();
}
async function playNext(){
  const scene=playQueue.shift(); if(!scene){ stopPlay(); return; }
  curId=scene.id; renderScenes(); const buf=await preload(scene); if(mode!=='play') return; const cl=clipOf(scene);
  playing={scene,t0:0,t:cl.a,preview:playPreview,start:cl.a,end:scene.take?cl.b:0,buf}; playFrom(cl.a);
  trimShow();
}
/* Start the sound (and the clock) from scene time t. Speakers that were asleep get a moment to wake. */
function playFrom(t){ const P=playing; if(!P) return; if(stopAudio){ stopAudio(); stopAudio=null; } const c=Sound.audioCtx(),awake=Sound.wake(36000),at=c.currentTime+(awake?.06:.45);
  stopAudio=Sound.schedule(c,Sound.master(c),P.scene,at,P.buf,mixNow(),{dur:P.preview?Infinity:Math.max(0,P.end-t),withTake:true,from:t}); P.t0=at-t; P.t=t; P.from=t; P.paused=false; trimPaint(); }
// During Preview: preview the tapped scene. During Play all: carry on playing from the tapped scene.
function previewOther(s){ if(stopAudio){ stopAudio(); stopAudio=null; } playing=null; playQueue=playPreview?[s]:project.scenes.slice(project.scenes.indexOf(s)).filter(inVideo); if(!playQueue.length) playQueue=[s]; playNext(); }
function pausePlay(){ const P=playing; if(!P||P.paused) return; if(stopAudio){ stopAudio(); stopAudio=null; } P.paused=true; trimPaint(); }
function stopPlay(){ Sound.wake(60,true); $('timer').classList.remove('note'); if(playRel){ playRel(); playRel=null; } if(stopAudio){ stopAudio(); stopAudio=null; } playing=null; playQueue=[]; mode='setup'; $('trimBar').hidden=true; recBarTo(false); setLive(false); refreshAll(); }

/* ---------- preview timeline: trim the start and end, and boost quiet voices ---------- */
let trimDrag=null,volCk=false;
/* Volume for each scene, set while watching it in Preview: a slider for each kind of sound the scene actually has.
   100% (the middle) is the usual level, up to 200%. Older voice boosts above 200% still play as set. The video uses the same levels. */
const MIXK=[['voice','🎤','Voice',2],['ambience','🌧️','Background',2],['music','🎵','Music',2],['fx','🔊','Effects',2]];
const mixHas=(s,k)=>k==='voice'?!!(s.take&&(s.take.voices||[]).length):k==='fx'?!!(s.take&&(s.take.fx||[]).length):!!s[k];
const mixGet=(s,k)=>k==='voice'?(s.take&&s.take.vol)||1:(s.vol&&s.vol[k]!=null?s.vol[k]:1);
function mixSet(s,k,v){ if(k==='voice'){ if(v===1) delete s.take.vol; else s.take.vol=v; return; } s.vol=s.vol||{}; if(v===1) delete s.vol[k]; else s.vol[k]=v; if(!Object.keys(s.vol).length) delete s.vol; }
/* The sliders stand upright in the dark space to the right of the stage, one per kind of sound, so they're easy to drag
   and cover nothing. Where that space is too narrow for them side by side they go two by two; on a very narrow screen
   (a phone) they lie flat in the row under the timeline instead. */
function mixSpace(){ const r=cv.getBoundingClientRect(),wr=$('stageWrap').getBoundingClientRect(),k=r.width/VW; return {k,w:wr.right-(r.left+(MX+W)*k)-18}; }
function placeMix(){ const col=$('mixCol'),n=col.children.length; if(!n||col.hidden) return;
  const r=cv.getBoundingClientRect(),wr=$('stageWrap').getBoundingClientRect(),k=r.width/VW,left=r.left-wr.left+(MX+W)*k+10,w=mixSpace().w;
  // as tall as the stage, or taller where there's dark space above and below it (an upright iPad), stopping above the timeline
  const tb=$('trimBar'),floor=(!tb.hidden?tb.getBoundingClientRect().top-wr.top:wr.height)-10,sTop=r.top-wr.top+MY*k,sH=H*k,want=Math.max(sH,Math.min(wr.height*.7,floor-18));
  let top=sTop+sH/2-want/2; top=Math.max(8,Math.min(top,floor-want)); const h=Math.min(want,floor-top);
  const cols=w>=n*44?n:Math.min(n,2),rows=Math.ceil(n/cols); col.style.left=left+'px'; col.style.top=top+'px'; col.style.height=h+'px'; col.style.width=Math.min(w,cols*56)+'px';
  col.style.gridTemplateColumns=`repeat(${cols},minmax(0,1fr))`; col.style.gridTemplateRows=`repeat(${rows},minmax(0,1fr))`; }
function mixRow(s){ const sp=mixSpace(),vert=sp.w>=2*46,row=vert?$('mixCol'):$('mixRow'); $('mixCol').innerHTML=''; $('mixRow').innerHTML=''; $('mixCol').hidden=$('mixRow').hidden=true;
  row.classList.toggle('vert',vert);
  for(const [k,icon,name,max] of MIXK){ if(!mixHas(s,k)) continue;
    const l=document.createElement('label'); l.className='mixK'; l.title=name+' volume for this scene'; const v=mixGet(s,k),val=document.createElement('b'),pct=x=>Math.round(x*100)+'%';
    const r=document.createElement('input'); r.type='range'; r.min=0; r.max=max; r.step=.05; r.value=v; r.setAttribute('aria-label',name+' volume'); val.textContent=pct(v);
    r.oninput=()=>{ if(!volCk){ checkpoint(); volCk=true; } const x=+r.value; mixSet(s,k,x); val.textContent=pct(x); if(stopAudio&&stopAudio.setLevel) stopAudio.setLevel(k,x); dirty(); };
    r.onchange=()=>{ volCk=false; };
    l.innerHTML=`<span class="mixIcon" aria-hidden="true">${icon}</span><span class="lab2">${name}</span>`; l.append(r,val); row.append(l); }
  row.hidden=!row.children.length; if(vert) placeMix(); return row.children.length; }
/* In Preview, Stop, the timer and Play all sit at the left of the timeline bar instead of on a line of their own
   under the stage, so the stage gets that room. They go back to their usual place for recording and Play all. */
let recHome=null;
function recBarTo(pv){ const rb=$('recBar'); if(!recHome) recHome={parent:rb.parentNode,next:rb.nextSibling};
  if(pv&&matchMedia('(max-height:520px) and (orientation:landscape)').matches) pv=false; /* a phone on its side keeps them in the column on the right */
  if(pv){ if(rb.parentNode!==$('trimBar')) $('trimBar').prepend(rb); } else if(rb.parentNode!==recHome.parent) recHome.parent.insertBefore(rb,recHome.next);
  rb.classList.toggle('inTrim',pv); }
function trimShow(){ const P=playing; volCk=false; const pv=!!(P&&P.preview),n=pv?mixRow(P.scene):0,take=!!(pv&&P.scene.take),on=pv;
  recBarTo(pv); if(!pv) $('mixCol').hidden=true;
  $('trimBar').hidden=!on; $('trimPlay').hidden=$('trimMain').hidden=!take; if(take){ trimPaint(); trimWave(P.scene); } placeMix(); }
/* A faint picture of the scene's sound (voices and sound-effect buttons) along the trimmer, so the ends can be put
   just before the first word or just after the last one by eye as well as by ear. Worked out once per recording. */
const waveCache=new Map();
async function waveOf(scene){ const T=scene.take,d=T.dur||1,key=scene.id+'|'+d+'|'+(T.voices||[]).map(v=>v.assetId+'@'+v.t).join()+'|'+(T.fx||[]).length;
  if(waveCache.has(key)) return waveCache.get(key);
  const N=480,env=new Float32Array(N),add=(b,t0,w)=>{ if(!b) return; const ch=b.getChannelData(0),sr=b.sampleRate,step=Math.max(1,sr/2000|0);
    for(let i=0;i<ch.length;i+=step){ const k=Math.floor((t0+i/sr)/d*N); if(k<0) continue; if(k>=N) break; const v=Math.abs(ch[i])*w; if(v>env[k]) env[k]=v; } };
  for(const v of T.voices||[]){ try{ add(await Sound.buffer('asset:'+v.assetId,project.assets),v.t||0,1); }catch(_){} }
  for(const f of T.fx||[]){ try{ add(await Sound.buffer(f.ref,project.assets),f.t||0,.6); }catch(_){} }
  let pk=0; for(const v of env) if(v>pk) pk=v; if(pk>0) for(let i=0;i<N;i++) env[i]=Math.min(1,Math.sqrt(env[i]/pk)); /* square root: quiet words still show */
  const out=pk>0?env:null; waveCache.set(key,out); return out; }
async function trimWave(scene){ const cv=$('trimWave'); let env=null; try{ env=await waveOf(scene); }catch(_){}
  if(!playing||playing.scene!==scene) return; const tr=$('trimTrack'),w=tr.clientWidth,h=tr.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
  cv.width=Math.max(1,w*dpr|0); cv.height=Math.max(1,h*dpr|0); const g=cv.getContext('2d'); g.clearRect(0,0,cv.width,cv.height); cv.hidden=!env; if(!env) return;
  const bars=Math.max(20,Math.floor(w/3)),bw=cv.width/bars,mid=cv.height/2; g.fillStyle='rgba(42,35,32,.42)';
  for(let i=0;i<bars;i++){ let v=0; const a=Math.floor(i/bars*env.length),b=Math.floor((i+1)/bars*env.length); for(let k=a;k<Math.max(b,a+1);k++) v=Math.max(v,env[k]); const bh=Math.max(dpr,v*(cv.height-4*dpr)); g.fillRect(i*bw+bw*.2,mid-bh/2,bw*.6,bh); } }
function trimPaint(){ const P=playing; if(!P||!P.scene.take||$('trimBar').hidden) return; const T=P.scene.take,d=T.dur||1,cl=clipOf(P.scene),pc=v=>clamp(v/d,0,1)*100+'%';
  $('trimKeep').style.left=pc(cl.a); $('trimKeep').style.width=(cl.len/d*100)+'%'; $('trimIn').style.left=pc(cl.a); $('trimOut').style.left=pc(cl.b); $('trimHead').style.left=pc(Math.min(P.t,d));
  const cut=cl.a>0||cl.b<T.dur; $('trimInfo').textContent=(cut?'✂ Video: '+fmt(cl.a)+' to '+fmt(cl.b)+' ('+(cl.len<10?cl.len.toFixed(1)+' seconds':fmt(cl.len))+' long)':'Video: the whole '+fmt(T.dur)+'. Drag the yellow ends to cut the start or end off.');
  const pb=$('trimPlay'); pb.textContent=P.paused?'▶':'❚❚'; pb.setAttribute('aria-label',P.paused?'Play':'Pause'); }
function setCut(a,b){ const T=playing.scene.take,d=T.dur; a=clamp(a,0,d); b=clamp(b,0,d); const g=Math.min(MIN_CUT,d); if(b-a<g){ if(a+g<=d) b=a+g; else { b=d; a=d-g; } } if(a<.05) a=0; if(b>d-.05) b=d; if(a<=0&&b>=d) delete T.cut; else T.cut={a:r3(a),b:r3(b)}; dirty(); }
function trimWire(){
  const track=$('trimTrack'),tAt=e=>{ const r=track.getBoundingClientRect(),x=e.clientX+(trimDrag&&trimDrag.dx||0); return clamp((x-r.left)/r.width,0,1)*(playing?playing.scene.take.dur:0); };
  const down=(e,kind)=>{ if(!playing||!playing.preview) return; e.preventDefault(); e.stopPropagation(); try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(_){} if(kind!=='seek') checkpoint();
    // grab a handle anywhere on it: the cut stays where it was and moves with the finger, rather than jumping to it
    const was=playing.paused; pausePlay(); const r=track.getBoundingClientRect(),cl=clipOf(playing.scene),d=playing.scene.take.dur||1,at=v=>r.left+v/d*r.width;
    trimDrag={kind,id:e.pointerId,was,dx:kind==='in'?at(cl.a)-e.clientX:kind==='out'?at(cl.b)-e.clientX:0}; move(e); };
  const move=e=>{ if(!trimDrag||e.pointerId!==trimDrag.id||!playing) return; const t=tAt(e),cl=clipOf(playing.scene),gap=Math.min(MIN_CUT,playing.scene.take.dur);
    if(trimDrag.kind==='in'){ setCut(Math.min(t,cl.b-gap),cl.b); playing.t=clipOf(playing.scene).a; }
    else if(trimDrag.kind==='out'){ setCut(cl.a,Math.max(t,cl.a+gap)); playing.t=clipOf(playing.scene).b; }
    else playing.t=t;
    trimPaint(); };
  const up=e=>{ if(!trimDrag||e.pointerId!==trimDrag.id) return; const D=trimDrag; trimDrag=null; if(!playing) return; const cl=clipOf(playing.scene);
    if(D.kind==='out'){ playFrom(Math.max(cl.a,cl.b-2)); } else if(D.kind==='in') playFrom(cl.a); else if(!D.was) playFrom(playing.t); else trimPaint(); };
  track.addEventListener('pointerdown',e=>down(e,'seek')); $('trimIn').addEventListener('pointerdown',e=>down(e,'in')); $('trimOut').addEventListener('pointerdown',e=>down(e,'out'));
  for(const el of [track,$('trimIn'),$('trimOut')]){ el.addEventListener('pointermove',move); el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up); }
  const key=(which)=>e=>{ if(!playing||!['ArrowLeft','ArrowRight'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); const d=e.key==='ArrowLeft'?-.1:.1,cl=clipOf(playing.scene); checkpoint();
    if(which==='in'){ setCut(Math.min(cl.a+d,cl.b-.5),cl.b); playFrom(clipOf(playing.scene).a); } else { setCut(cl.a,Math.max(cl.b+d,cl.a+.5)); pausePlay(); playing.t=clipOf(playing.scene).b; trimPaint(); } };
  $('trimIn').addEventListener('keydown',key('in')); $('trimOut').addEventListener('keydown',key('out'));
  $('trimPlay').onclick=()=>{ if(!playing) return; if(playing.paused){ const cl=clipOf(playing.scene); playFrom(playing.t>=cl.b-.05||playing.t<cl.a?cl.a:playing.t); } else pausePlay(); };
}

function tick(now){
  if(document.body.dataset.mode!==mode) document.body.dataset.mode=mode; // lets the page style itself for setup, recording, preview…
  rafId=requestAnimationFrame(tick); perfFrame((now-lastTick)/1000||.016); const dt=Math.min(.1,(now-lastTick)/1000||.016); lastTick=now;
  if(mode==='rec'&&rec){ const t=recTime(); if(t>=0){ sample(t,dt); $('timer').textContent=$('recBadgeT').textContent=fmt(t); } }
  paintMeter(); teachTick(now);
  if(mode==='play'&&playing&&playing.preview){ if(!playing.paused&&!trimDrag){ const c=Sound.audioCtx(); playing.t=Math.max(playing.from??0,c.currentTime-playing.t0-Sound.outLag(c)); } /* what is being heard now, not what was just sent to the speakers */ if(!playing.paused&&!trimDrag&&playing.scene.take){ const b=clipOf(playing.scene).b; if(playing.t>=b){ pausePlay(); playing.t=b; } } /* stop at the end trimmer, wherever it has been moved to */ $('timer').textContent=fmt(playing.scene.take?clamp(playing.t-playing.start,0,Math.max(0,playing.end-playing.start)):playing.t); if(!playing.paused) trimPaint(); }
  else if(mode==='play'&&playing){ const c=Sound.audioCtx(); playing.t=Math.max(playing.from??-Infinity,c.currentTime-playing.t0-Sound.outLag(c)); $('timer').textContent=fmt(playing.t-playing.start); if(playing.t>=playing.end&&!playing.ended){ playing.ended=true; stopAudio=null; playNext(); } if(playing&&playing.ended) playing.t=playing.end; }
  render();
}

/* ---------- UI lists ---------- */
/* Hold for a menu (cutouts, backdrop photos, sound buttons): a press of about half a second opens it, so a tap still does
   the usual thing and nothing gets deleted by accident. A mouse right-click or the keyboard's menu key opens it too.
   Touchscreens (Windows especially) turn a long press into a "right-click"; that one is ignored here, because the hold
   has already opened the menu, so the menu never opens twice or pops up in the middle of a drag. */
let lastPtr='mouse'; document.addEventListener('pointerdown',e=>{ lastPtr=e.pointerType||'mouse'; },true);
const realRightClick=e=>(e.pointerType||lastPtr)==='mouse';
/* Drag a thumbnail onto the stage to use it. Tapping does nothing but say so: cutouts and backdrops only change on purpose.
   Mouse: press and move. Touch: slide it sideways towards the stage and it comes straight away, while up and down still scrolls the list. (Where the stage is above or below, as on a phone, rest a finger on it a moment first.) Holding still opens the hold menu (Edit/Delete) as before. A keyboard (Enter) still adds. */
function dragToStage(el,drop,ok=()=>mode==='setup'){ let st=null;
  const end=()=>{ if(!st) return; clearTimeout(st.lift); el.classList.remove('lifted'); if(st.g) st.g.remove(); document.body.classList.remove('dragOut'); $('stageWrap').classList.remove('dropOk'); const d=el.closest('dialog'); if(d) d.classList.remove('dragging'); st=null; };
  const over=e=>{ const r=cv.getBoundingClientRect(); return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom; };
  const begin=e=>{ st.drag=true; try{ el.setPointerCapture(st.id); }catch(_){} el.classList.remove('lifted'); clearTimeout(st.lift); const d=el.closest('dialog'); if(d) d.classList.add('dragging'); document.body.classList.add('dragOut');
    const src=el.querySelector('img,canvas'),g=document.createElement('div'); g.className='dragGhost'; if(src&&src.tagName==='IMG'){ const i=new Image(); i.src=src.currentSrc||src.src; g.append(i); } else if(src){ const c=document.createElement('canvas'); c.width=src.width; c.height=src.height; c.getContext('2d').drawImage(src,0,0); g.append(c); }
    (d||document.body).append(g); st.g=g; };
  const move=e=>{ if(!st||e.pointerId!==st.id) return; const dx=e.clientX-st.x,dy=e.clientY-st.y;
    if(!st.drag){ if(Math.hypot(dx,dy)<(st.touch?8:6)) return;
      if(st.touch&&!st.lifted){ // no waiting when the stage is off to the side: sideways is a drag, up and down scrolls the list
        if(!(st.side&&Math.abs(dx)>Math.abs(dy)*1.2&&Math.sign(dx)===st.side)){ end(); return; } }
      begin(e); }
    st.g.style.transform=`translate(${e.clientX}px,${e.clientY}px)`; $('stageWrap').classList.toggle('dropOk',over(e)); };
  el.addEventListener('pointerdown',e=>{ if(e.button>0||!ok()) return; end(); st={id:e.pointerId,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse',lifted:false,drag:false};
    { const r=cv.getBoundingClientRect(),b=el.getBoundingClientRect(),dx=(r.left+r.right)/2-(b.left+b.right)/2,dy=(r.top+r.bottom)/2-(b.top+b.bottom)/2; st.side=Math.abs(dx)>Math.abs(dy)?Math.sign(dx):0; }
    if(st.touch) st.lift=setTimeout(()=>{ if(st&&!st.drag){ st.lifted=true; el.classList.add('lifted'); try{ el.setPointerCapture(st.id); }catch(_){} } },170); else try{ el.setPointerCapture(e.pointerId); }catch(_){} });
  el.addEventListener('touchmove',e=>{ if(!st) return; if(st.lifted||st.drag){ e.preventDefault(); return; }
    if(st.side){ const t=e.touches[0],dx=t.clientX-st.x,dy=t.clientY-st.y; if(Math.abs(dx)>Math.abs(dy)*1.2&&Math.sign(dx)===st.side) e.preventDefault(); } },{passive:false}); // sideways towards the stage: don't let the page pan // a lifted thumbnail moves, the list doesn't scroll
  el.addEventListener('pointermove',move);
  el.addEventListener('pointerup',e=>{ if(!st||e.pointerId!==st.id) return; const was=st; if(was.drag&&over(e)){ const [x,y]=world(e); end(); drop(x,y); } else { end(); if(!was.drag&&!(Date.now()-(el.__held||0)<1200)) toast('Drag it onto the stage to use it.',1600); } });
  el.addEventListener('pointercancel',end);
  el.addEventListener('click',e=>{ if(e.detail===0&&ok()) drop(W/2,H*.6); }); // Enter or Space on a focused thumbnail
  el.addEventListener('contextmenu',e=>{ if(st&&st.touch) e.preventDefault(); }); }
function holdMenu(el,open,when=()=>mode==='setup'){ let t=0,x0=0,y0=0,fired=0;
  const go=()=>{ if(Date.now()-fired<800) return; fired=Date.now(); el.__held=fired; el.classList.remove('holding'); try{ navigator.vibrate&&navigator.vibrate(15); }catch(_){} open(); };
  const end=()=>{ clearTimeout(t); el.classList.remove('holding'); };
  el.addEventListener('pointerdown',e=>{ if(e.button>0||!when()) return; x0=e.clientX; y0=e.clientY; el.classList.add('holding'); clearTimeout(t); t=setTimeout(go,480); });
  el.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-x0,e.clientY-y0)>10) end(); });
  for(const ev of ['pointerup','pointercancel','pointerleave']) el.addEventListener(ev,end);
  el.addEventListener('click',e=>{ if(Date.now()-fired<800){ e.stopImmediatePropagation(); e.preventDefault(); } },true); // the release after a hold isn't a tap
  el.addEventListener('contextmenu',e=>{ e.preventDefault(); if(when()&&realRightClick(e)) go(); });
  el.addEventListener('keydown',e=>{ if(when()&&(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))){ e.preventDefault(); go(); } }); }
async function cutoutMenu(id){ const a=project.assets[id]; if(!a) return; const v=await ask(a.name||'Cutout','',[['✏️ Edit','edit','primary'],['🗑 Delete','del','danger'],['Cancel',null]]);
  if(v==='edit') editCutout(id); else if(v==='del') deleteCutout(id); }
async function deleteCutout(id){ const used=project.scenes.some(s=>s.items.some(i=>i.assetId===id)); if(used&&!await ask('Remove this cutout?','It will disappear from every scene that uses it. You can Undo.',[['Keep it',null],['Remove',1,'danger']])) return;
  checkpoint(); project.cast=project.cast.filter(c=>c!==id); project.scenes.forEach(s=>{ const gone=s.items.filter(i=>i.assetId===id).map(i=>i.id); unstickFrom(s,gone); s.items=s.items.filter(i=>i.assetId!==id); if(s.take) gone.forEach(g=>delete s.take.tracks[g]); }); selId=null; refreshAll(); dirty(); }
async function backdropMenu(id,after){ const a=project.assets[id]; if(!a) return; const v=await ask(a.name||'Backdrop','',[['✏️ Edit','edit','primary'],['🗑 Delete','del','danger'],['Cancel',null]]); if(v==='edit') return editBackdrop(id,after); if(v!=='del') return;
  const used=project.scenes.filter(s=>s.backdrop.type==='asset'&&s.backdrop.id===id).length; if(used&&!await ask('Remove this backdrop?',(used>1?used+' scenes use':'A scene uses')+' it. They get a plain sky instead. You can Undo.',[['Keep it',null],['Remove',1,'danger']])) return;
  checkpoint(); project.backdrops=project.backdrops.filter(x=>x!==id); project.scenes.forEach(s=>{ if(s.backdrop.id===id) s.backdrop={type:'preset',id:'sky'}; }); refreshAll(); if(after) after(); dirty(); }
/* ---------- backdrop editor: move, zoom (crop), straighten, turn and flip ----------
   It always starts from the original picture (kept as the backdrop's source), so edits can be redone without losing
   quality or anything that was cropped away. The frame is the stage, and the picture always fills it: no gaps. */
let bd=null;
async function editBackdrop(id,after){ if(mode!=='setup') return; const a=project.assets[id]; if(!a) return;
  const S=a.src&&project.assets[a.src.id]||a; let im; try{ im=await loadPicture(S.blob); }catch(_){ toast("This backdrop couldn't be opened. Try again in a moment.",4000); return; }
  bd={a,S,im,after,v:{z:1,x:0,y:0,rot:0,tilt:0,flip:false,...(a.src&&a.src.view||{})},pts:new Map()};
  $('bdZoom').value=bd.v.z; $('bdTilt').value=bd.v.tilt; bdFit(); bdDraw(); $('bdDlg').showModal(); }
function bdGeo(v){ const im=bd.im,odd=v.rot%2,iw=odd?im.naturalHeight:im.naturalWidth,ih=odd?im.naturalWidth:im.naturalHeight,k=Math.max(W/iw,H/ih)*v.z; return {k,ang:(v.rot*90+v.tilt)*Math.PI/180}; }
function bdOk(v){ // does the turned, zoomed picture still cover every corner of the frame?
  const {k,ang}=bdGeo(v),hw=bd.im.naturalWidth*k/2,hh=bd.im.naturalHeight*k/2,c=Math.cos(ang),s=Math.sin(ang);
  for(const [px,py] of [[-W/2,-H/2],[W/2,-H/2],[W/2,H/2],[-W/2,H/2]]){ const dx=px-v.x,dy=py-v.y,u=dx*c+dy*s,w=-dx*s+dy*c; if(Math.abs(u)>hw+.5||Math.abs(w)>hh+.5) return false; } return true; }
function bdFit(){ const v=bd.v; for(let i=0;i<60&&!bdOk(v);i++){ v.x*=.9; v.y*=.9; if(!bdOk(v)) v.z*=1.02; } if(v.z>4) v.z=4; $('bdZoom').value=v.z; }
function bdTry(ch){ const n={...bd.v,...ch}; if(bdOk(n)){ bd.v=n; return true; }
  if('x' in ch||'y' in ch){ const a={...bd.v,x:n.x},b={...bd.v,y:n.y}; if(bdOk(a)) bd.v=a; else if(bdOk(b)) bd.v=b; } return false; } // slide along an edge
function bdRender(c){ const v=bd.v,{k,ang}=bdGeo(v),im=bd.im; c.save(); c.fillStyle='#222'; c.fillRect(0,0,W,H); c.translate(W/2+v.x,H/2+v.y); c.rotate(ang); if(v.flip) c.scale(-1,1); c.drawImage(im,-im.naturalWidth*k/2,-im.naturalHeight*k/2,im.naturalWidth*k,im.naturalHeight*k); c.restore(); }
function bdDraw(){ const c=$('bdCv').getContext('2d'); bdRender(c); c.save(); c.strokeStyle='rgba(255,255,255,.5)'; c.lineWidth=1.5; for(const f of [1/3,2/3]){ c.beginPath(); c.moveTo(W*f,0); c.lineTo(W*f,H); c.moveTo(0,H*f); c.lineTo(W,H*f); c.stroke(); } c.restore(); } // thirds lines help straighten
async function bdSave(){ const {a,S}=bd,cv=document.createElement('canvas'); cv.width=W; cv.height=H; bdRender(cv.getContext('2d'));
  const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9)); checkpoint();
  const b=addAsset('backdrop',blob,a.name,W,H); b.src={id:S.id,view:{...bd.v}}; if(a.libId) b.libId=a.libId; if(a.mine) b.mine=a.mine; await loadImg(b);
  project.backdrops=project.backdrops.map(x=>x===a.id?b.id:x); for(const s of project.scenes) if(s.backdrop.type==='asset'&&s.backdrop.id===a.id) s.backdrop={type:'asset',id:b.id};
  const after=bd.after; $('bdDlg').close(); bd=null; refreshAll(); if(after) after(); dirty(); toast('Backdrop saved.',1500); }
function bdInit(){ const cv=$('bdCv'),toCv=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H]; };
  let pinch=null;
  cv.addEventListener('pointerdown',e=>{ if(!bd) return; cv.setPointerCapture(e.pointerId); bd.pts.set(e.pointerId,toCv(e)); if(bd.pts.size===2){ const [p,q]=[...bd.pts.values()]; pinch={d:Math.hypot(p[0]-q[0],p[1]-q[1]),z:bd.v.z}; } });
  cv.addEventListener('pointermove',e=>{ if(!bd||!bd.pts.has(e.pointerId)) return; const old=bd.pts.get(e.pointerId),p=toCv(e); bd.pts.set(e.pointerId,p);
    if(bd.pts.size===2&&pinch){ const [a,b]=[...bd.pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]); if(!bdTry({z:Math.min(4,Math.max(1,pinch.z*d/pinch.d))})) bdFit(); $('bdZoom').value=bd.v.z; }
    else if(bd.pts.size===1) bdTry({x:bd.v.x+p[0]-old[0],y:bd.v.y+p[1]-old[1]}); bdDraw(); });
  const up=e=>{ if(!bd) return; bd.pts.delete(e.pointerId); if(bd.pts.size<2) pinch=null; }; cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{ if(!bd) return; e.preventDefault(); const z=Math.min(4,Math.max(1,bd.v.z*Math.exp(-e.deltaY*.0015))); if(!bdTry({z})){ bd.v.z=z; bdFit(); } $('bdZoom').value=bd.v.z; bdDraw(); },{passive:false});
  $('bdZoom').oninput=e=>{ const z=+e.target.value; if(!bdTry({z})){ bd.v.z=z; bdFit(); } bdDraw(); };
  $('bdTilt').oninput=e=>{ bd.v.tilt=+e.target.value; bdFit(); bdDraw(); };
  $('bdTurn').onclick=()=>{ bd.v.rot=(bd.v.rot+1)%4; bd.v.x=bd.v.y=0; bdFit(); bdDraw(); };
  $('bdFlip').onclick=()=>{ bd.v.flip=!bd.v.flip; bd.v.x=-bd.v.x; bdDraw(); };
  $('bdReset').onclick=()=>{ bd.v={z:1,x:0,y:0,rot:0,tilt:0,flip:false}; $('bdZoom').value=1; $('bdTilt').value=0; bdDraw(); };
  $('bdCancel').onclick=()=>{ $('bdDlg').close(); }; $('bdSave').onclick=bdSave; $('bdDlg').addEventListener('close',()=>{ bd=null; }); }
async function padMenu(r){ const can=r.startsWith('asset:'),v=await ask(padName(r),'',[...(can?[['✏️ Edit','edit','primary']]:[]),['🙈 Hide on this scene','hide'],['🗑 Delete','del','danger'],['Cancel',null]]);
  if(v==='edit') sfxEdit(r); else if(v==='hide'){ checkpoint(); cur().pads=(cur().pads||[]).filter(q=>q!==r); renderPads(); dirty(); toast('Hidden on this scene. Tick it in the Sounds tab to bring it back.',2200); }
  else if(v==='del'){ checkpoint(); dropSound(r); renderPads(); dirty(); toast('Deleted. Undo brings it back.',1800); } }
function thumbURL(a){ return a.__u||(a.__u=URL.createObjectURL(a.blob)); }
function renderCast(){ const box=$('castList'); box.innerHTML=''; for(const id of project.cast){ const a=project.assets[id]; if(!a) continue; const b=document.createElement('button'); b.className='thumb'; b.dataset.id=id; b.setAttribute('aria-label','Put '+(a.name||'cutout')+' on stage'); const im=new Image(); im.src=thumbURL(a); im.alt=''; b.append(im);
    if(a.opacity!=null&&a.opacity<1){ im.style.opacity=Math.max(.3,a.opacity); const g=document.createElement('span'); g.className='ghost'; g.textContent='👻'; g.title=Math.round((1-a.opacity)*100)+'% see-through'; b.append(g); b.setAttribute('aria-label',b.getAttribute('aria-label')+', '+g.title); }
    b.title='Drag it onto the stage. Hold for Edit and Delete.'; holdMenu(b,()=>cutoutMenu(id));
    dragToStage(b,(x,y)=>{ checkpoint(); const it=placeCutout(a); it.x=x; it.y=y; updateItemBar(); refreshHint(); dirty(); }); box.append(b); } refreshHint(); }
function refreshHint(){} // the empty-stage prompt is gone: the library and ＋ New scene cover it
function renderBack(box=$('backList'),after,pick){ const sc=cur(); box.innerHTML=''; // pick: choosing for a new scene, so a tap chooses
  const add=(label,bd,paint,del)=>{ const b=document.createElement('button'); b.className='thumb'; const same=JSON.stringify(sc.backdrop)===JSON.stringify(bd); b.classList.toggle('on',same); b.setAttribute('aria-pressed',same); paint(b); const l=document.createElement('span'); l.className='lab'; l.textContent=label; b.append(l);
    const use=()=>{ checkpoint(); cur().backdrop=bd; renderBack(); if(after) after(); dirty(); };
    if(pick){ b.onclick=()=>pick(bd); } else { b.title=del?'Drag it onto the stage. Hold to edit or delete it.':'Drag it onto the stage.'; dragToStage(b,use); }
    if(del) holdMenu(b,del,()=>true); box.append(b); };
  for(const id of project.backdrops){ const a=project.assets[id]; if(!a) continue; add(a.name||'Photo',{type:'asset',id},b=>{ const im=new Image(); im.src=thumbURL(a); im.alt=''; b.append(im); },()=>backdropMenu(id,()=>{ if(box!==$('backList')) renderBack(box,after,pick); })); }
  for(const id in PRESETS) add(PRESETS[id].name,{type:'preset',id},b=>{ const c=document.createElement('canvas'); c.width=160;c.height=90; const g=c.getContext('2d'); g.scale(160/W,90/H); drawBackdrop(g,{type:'preset',id}); b.append(c); });
  if(sc.backdrop.type==='color'&&box===$('backList')) $('backColor').value=sc.backdrop.color;
}
function fillSelect(sel,builtin,prefix,val){ sel.innerHTML=''; const o=(v,t)=>{ const e=document.createElement('option'); e.value=v; e.textContent=t; sel.append(e); }; o('','None'); for(const k in builtin) o(prefix+':'+k,builtin[k]); for(const id in project.assets){ const a=project.assets[id]; if(a.kind==='audio'&&a.userSound) o('asset:'+id,a.name); } sel.value=val||''; }
function renderSoundTab(){ const s=cur(); fillSelect($('ambSel'),Sound.AMBIENCE,'syn',s.ambience); fillSelect($('musSel'),Sound.MUSIC,'mus',s.music);
  renderPads(); }
const scenePads=(s=cur())=>(s.pads||[]).filter(r=>project.pads.includes(r));
function padName(r){ const a=project.assets[r.slice(6)]; return a?a.name:'?'; }
/* Weather buttons: before recording they set what the scene starts with; while recording, each tap is recorded. */
function wxOn(k){ const s=cur(); if(mode==='rec'&&rec) return Weather.isOn(s.wx,wxEvents(),recTime(),k); return !!(s.wx&&s.wx.includes(k)); }
function hitWeather(k,b){ const s=cur();
  if(mode==='rec'&&rec){ const on=!wxOn(k); rec.wx.push({t:r3(recTime()),k,on}); }
  else if(mode==='setup'){ checkpoint(); const L=(s.wx||[]).filter(x=>x!==k); if(!(s.wx||[]).includes(k)) L.push(k); if(L.length) s.wx=L; else delete s.wx; dirty(); }
  else return; const on=wxOn(k); b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }
function renderPads(){ const box=$('padRow'); box.innerHTML=''; renderPadList();
  const wg=document.createElement('div'); wg.className='wxRow'; wg.setAttribute('role','group'); wg.setAttribute('aria-label','Weather');
  for(const {k,icon,name} of Weather.KINDS){ const b=document.createElement('button'),on=wxOn(k); b.className='wx'+(on?' on':''); b.setAttribute('aria-pressed',on); b.title=name+(mode==='rec'?': tap to start or stop it':': tap to start the scene with '+name.toLowerCase()); b.innerHTML=`<span aria-hidden="true">${icon}</span><span class="wxName">${name}</span>`;
    b.onpointerdown=e=>{ e.preventDefault(); hitWeather(k,b); }; b.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); hitWeather(k,b); } }; wg.append(b); }
  box.append(wg);
  scenePads().forEach((r,i)=>{ const b=document.createElement('button'); b.className='pad'; b.innerHTML=(i<9?`<kbd>${i+1}</kbd> `:'')+(isMine(r)?'🎤 ':'🔊 '); b.append(padName(r)); b.onpointerdown=e=>{ e.preventDefault(); if(mode!=='setup') hitPad(r); }; b.onclick=()=>{ if(mode==='setup') hitPad(r); }; b.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); hitPad(r); } }; // recording: plays the instant it's touched
    if(mode==='setup'){ b.title='Tap to hear it. Hold for Edit, Hide and Delete.'; holdMenu(b,()=>padMenu(r)); }
    box.append(b); }); box.hidden=mode==='play'; document.querySelectorAll('#sfxLib input').forEach(c=>{ c.checked=project.pads.includes(refForLib(c.value)); }); resize(); }
const refForLib=path=>{ const id=Object.keys(project.assets).find(k=>project.assets[k].libPath===path); return id?'asset:'+id:''; };
const isMine=r=>{ const a=project.assets[r.slice(6)]; return !!(a&&a.mine); };
function renderPadList(){ const box=$('padList'); if(!box) return; box.innerHTML=''; $('padListHead').hidden=!project.pads.length; const on=cur().pads||[];
  project.pads.forEach(r=>{ const row=document.createElement('div'); row.className='padItem'; const l=document.createElement('label'); l.className='check'; const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=on.includes(r); cb.setAttribute('aria-label','Show '+padName(r)+' as a button on this scene'); cb.onchange=()=>{ checkpoint(); const s=cur(); s.pads=(s.pads||[]).filter(x=>x!==r); if(cb.checked) s.pads.push(r); renderPads(); dirty(); };
    const n=document.createElement('span'); n.textContent=(isMine(r)?'🎤 ':'🔊 ')+padName(r); l.append(cb,n);
    const pl=document.createElement('button'); pl.className='small'; pl.textContent='▶'; pl.setAttribute('aria-label','Play '+padName(r)); pl.onclick=()=>hitPad(r);
    row.title='Hold for Edit and Delete'; holdMenu(row,()=>padMenu(r));
    row.append(l,pl); box.append(row); }); }
function dropSound(r){ project.pads=project.pads.filter(x=>x!==r); for(const s of project.scenes) if(s.pads) s.pads=s.pads.filter(x=>x!==r); }
function addSound(r){ if(!project.pads.includes(r)) project.pads.push(r); const s=cur(); s.pads=s.pads||[]; if(!s.pads.includes(r)) s.pads.push(r); }
async function hitPad(r){ const c=Sound.audioCtx(),at=mode==='rec'&&rec?recTime():null; try{ const b=await Sound.buffer(r,project.assets); if(!b) return; const s=c.createBufferSource(),g=c.createGain(); s.buffer=b; g.gain.value=project.mix.fx*mixGet(cur(),'fx'); s.connect(g); g.connect(Sound.master(c)); s.start(); if(at===null) quietFor(b.duration); if(at!==null&&mode==='rec'&&rec) rec.fx.push({t:r3(at),ref:r}); }catch(e){ toast("That sound couldn't be played."); } }
async function libRef(path,nm){ let r=refForLib(path); if(r) return r; const q=await fetch('sounds/'+path.split('/').map(encodeURIComponent).join('/')); if(!q.ok) throw 0; const blob=await q.blob(),a=addAsset('audio',blob,nm||path.split('/').pop().replace(/\.[^.]+$/,'')); a.libPath=path; return 'asset:'+a.id; }
async function renderLibrary(){ const box=$('sfxLib'); if(box.dataset.done) return; box.dataset.done=1;
  try{ const m=await (await fetch('sounds/manifest.json')).json(); for(const cat in m){ const d=document.createElement('details'),s=document.createElement('summary'); s.textContent=cat==='Other'?'More':cat; d.append(s); const w=document.createElement('div'); w.className='libItems'; for(const path of m[cat]){ const nm=path.split('/').pop().replace(/\.[^.]+$/,''),l=document.createElement('label'); l.className='check'; const c=document.createElement('input'); c.type='checkbox'; c.value=path; l.append(c,' '+nm); c.onchange=async()=>{ try{ checkpoint(); if(c.checked){ const r=await libRef(path,nm); addSound(r); hitPad(r); } else dropSound(refForLib(path)); renderPads(); dirty(); }catch(_){ toast("That sound couldn't be loaded."); c.checked=false; } };
      const pv=document.createElement('button'); pv.className='small libPrev'; pv.textContent='▶'; pv.setAttribute('aria-label','Listen to '+nm); pv.onclick=()=>previewLib(path,pv); const row=document.createElement('div'); row.className='libRow'; row.append(pv,l); w.append(row); } d.append(w); box.append(d); } renderPads(); }
  catch(_){ box.innerHTML='<p class="hint">The sound list needs a connection.</p>'; } }
let libPv=null;
function stopLibPreview(){ if(!libPv) return; libPv.rel&&libPv.rel(); try{ libPv.src.stop(); }catch(_){} libPv.btn.textContent='▶'; libPv.btn.setAttribute('aria-label',libPv.btn.getAttribute('aria-label').replace('Stop','Listen to')); libPv=null; }
async function previewLib(path,btn){ const same=libPv&&libPv.btn===btn; stopLibPreview(); if(same) return; const c=Sound.audioCtx(),me={btn,src:null}; libPv=me; btn.textContent='■'; btn.setAttribute('aria-label',btn.getAttribute('aria-label').replace('Listen to','Stop'));
  try{ const q=await fetch('sounds/'+path.split('/').map(encodeURIComponent).join('/')); if(!q.ok) throw 0; const buf=await decodeBlob(await q.blob()); if(libPv!==me) return; const s=c.createBufferSource(); s.buffer=buf; s.connect(Sound.master(c)); s.onended=()=>{ if(libPv===me) stopLibPreview(); }; me.src=s; me.rel=quiet(); s.start(); }catch(_){ if(libPv===me) stopLibPreview(); toast("That sound couldn't be played."); } }
function drawThumb(c,s){ const g=c.getContext('2d'); g.setTransform(c.width/W,0,0,c.height/H,0,0); drawScene(g,s,it=>it); }
function renderScenes(){ if(sd) return; /* don't rebuild the strip under a finger that's dragging it */ const box=$('sceneList'),keep=box.scrollLeft; box.innerHTML=''; project.scenes.forEach((s,i)=>{ const on=s.id===(playing?playing.scene.id:curId),b=document.createElement('button'); b.className='scene'+(on?' on':''); b.dataset.id=s.id; b.title='Hold to move it, or hold and let go for Copy and Delete'; b.setAttribute('aria-label','Scene '+(i+1)+(s.take?', recorded':'')+'. Shift and arrow keys move it; the menu key or Shift F10 opens Copy and Delete.');
    const c=document.createElement('canvas'); c.width=186;c.height=105; drawThumb(c,s); b.append(c); const n=document.createElement('span'); n.className='num'; n.textContent=i+1; b.append(n);
    if(s.take){ const l=document.createElement('span'); l.className='len'; l.textContent=fmt(clipOf(s).len); b.append(l); } /* how long it plays */
    if(s.shadow){ const g=document.createElement('span'); g.className='sp'; g.textContent='🎭'; g.title='Shadow puppets'; b.append(g); b.setAttribute('aria-label',b.getAttribute('aria-label')+' Shadow puppets.'); }
    if(s.stage&&STAGE_NAMES[s.stage]){ const g=document.createElement('span'); g.className='stg'; g.textContent=s.stage==='next'?'Next':STAGE_NAMES[s.stage]; b.append(g); b.setAttribute('aria-label',b.getAttribute('aria-label')+' '+STAGE_NAMES[s.stage]+'.'); }
    if(s.take){ const t=document.createElement('span'); t.className='tick'; const cl=clipOf(s); t.textContent=(cl.len<s.take.dur-.01?'✂ ':'')+fmt(cl.len); b.append(t); }
    b.onclick=()=>{ if(mode==='play'&&playing){ if(s.id!==curId||!playing.preview) previewOther(s); return; } if(mode!=='setup'||sceneDragged) return; const was=curId; curId=s.id; selId=null; refreshAll(); if(was!==s.id&&project.scenes.length>1) dragTip(); };
    b.addEventListener('pointerdown',e=>sceneDown(e,b)); b.oncontextmenu=e=>{ e.preventDefault(); if(mode==='setup'&&realRightClick(e)&&!(sd&&sd.on)) sceneMenu(s); }; // right-click: the scene menu
    b.onkeydown=e=>{ if(mode!=='setup') return; if(e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){ e.preventDefault(); e.stopPropagation(); curId=s.id; moveScene(e.key==='ArrowLeft'?-1:1); $('sceneList').querySelector('.scene.on')?.focus(); } else if(e.key==='Delete'){ e.preventDefault(); e.stopPropagation(); curId=s.id; deleteScene(); } else if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){ e.preventDefault(); sceneMenu(s); } };
    box.append(b); });
  const add=document.createElement('button'); add.id='addScene'; add.innerHTML='<span class="plus" aria-hidden="true">＋</span> New scene'; add.title='Add a new scene'; add.setAttribute('aria-label','Add a new scene'); add.onclick=newScene; box.append(add);
  box.scrollLeft=keep; }
/* A copy goes straight after the original, with everything in it: cutouts, recording, sounds. */
function copyScene(){ if(mode!=='setup') return; checkpoint(); const s=cur(),c=JSON.parse(JSON.stringify(s)),ids=new Map(); c.id=uid();
  for(const it of c.items){ const n=uid(); ids.set(it.id,n); it.id=n; } for(const it of c.items) if(it.link) it.link=ids.get(it.link)||it.link;
  if(c.take){ const tr={}; for(const k in c.take.tracks) tr[ids.get(k)||k]=c.take.tracks[k]; c.take.tracks=tr; }
  const i=project.scenes.indexOf(s); project.scenes.splice(i+1,0,c); curId=c.id; selId=null; refreshAll(); dirty(); toast('Scene '+(i+1)+' copied. The copy is scene '+(i+2)+'.'); dragTip(); }
// Shown a couple of times, so kids find out that scenes can be dragged into a new order.
function dragTip(){ let n=0; try{ n=+localStorage.getItem('ca-dragtip')||0; if(n>=2) return; localStorage.setItem('ca-dragtip',n+1); }catch(_){ if(dragTip.done) return; dragTip.done=1; } setTimeout(()=>toast('Tip: hold a scene to move it, or hold and let go to copy or delete it.',3600),n?0:3700); }
function moveScene(d){ const i=project.scenes.indexOf(cur()),j=i+d; if(j<0||j>=project.scenes.length) return; checkpoint(); const [m]=project.scenes.splice(i,1); project.scenes.splice(j,0,m); renderScenes(); dirty(); }
async function deleteScene(){ if(mode!=='setup') return; if(project.scenes.length<2){ toast('A story needs at least one scene.'); return; } const s=cur(); if((s.take||s.items.length)&&!await ask('Delete scene '+(project.scenes.indexOf(s)+1)+'?',(s.take?'Its recording goes too. ':'')+'You can Undo.',[['Keep it',null],['Delete',1,'danger']])) return; checkpoint(); const i=project.scenes.indexOf(s); project.scenes.splice(i,1); curId=project.scenes[Math.max(0,i-1)].id; selId=null; refreshAll(); dirty(); }
/* Scenes, by holding a thumbnail (mouse or finger): after a short hold it lifts (a little bigger, tilted) and follows you,
   and a line between the thumbnails shows where it will land; let go to drop it there. Hold and let go without moving
   for the scene menu (Copy, Delete). Moving before the hold finishes scrolls the strip, so a swipe still scrolls. */
let sd=null,sceneDragged=false; const HOLD_MS=420;
async function sceneMenu(s){ if(mode!=='setup') return; curId=s.id; selId=null; refreshAll(); const n=project.scenes.indexOf(s)+1;
  const v=await ask('Scene '+n,'',[['⧉ Copy','copy','primary'],['🗑 Delete','del','danger'],['Cancel',null]]);
  if(v==='copy') copyScene(); else if(v==='del') deleteScene(); }
function sceneDown(e,b){ if(mode!=='setup'||e.button>0) return; const box=$('sceneList'),col=getComputedStyle(box).flexDirection.startsWith('column');
  sd={b,id:e.pointerId,x:e.clientX,y:e.clientY,on:false,pan:false,col,scroll0:col?box.scrollTop:box.scrollLeft,moved:false};
  sd.timer=setTimeout(()=>{ if(sd&&!sd.on&&!sd.pan) liftScene(); },HOLD_MS); }
function liftScene(){ sd.on=true; sd.b.classList.add('lifted'); try{ sd.b.setPointerCapture(sd.id); }catch(_){} try{ navigator.vibrate&&navigator.vibrate(15); }catch(_){} }
function dropAt(c){ // where the lifted scene would land: its index among the others, and where to draw the line
  const box=$('sceneList'),others=[...box.querySelectorAll('.scene')].filter(o=>o!==sd.b),R=o=>o.getBoundingClientRect(),mid=o=>sd.col?R(o).top+R(o).height/2:R(o).left+R(o).width/2;
  let k=others.findIndex(o=>c<mid(o)); if(k<0) k=others.length;
  const br=box.getBoundingClientRect(),gap=parseFloat(getComputedStyle(box).gap)||8,a=k<others.length?R(others[k]):null,p=k>0?R(others[k-1]):null;
  const at=sd.col?(a?a.top-gap/2:p.bottom+gap/2)-br.top+box.scrollTop:(a?a.left-gap/2:p.right+gap/2)-br.left+box.scrollLeft;
  return {k,at}; }
function showDropLine(c){ const box=$('sceneList'); let ln=$('dropLine'); if(!ln){ ln=document.createElement('div'); ln.id='dropLine'; ln.setAttribute('aria-hidden','true'); } if(ln.parentNode!==box) box.append(ln);
  const {at}=dropAt(c); ln.classList.toggle('col',sd.col); if(sd.col) ln.style.top=at+'px', ln.style.left=''; else ln.style.left=at+'px', ln.style.top=''; ln.hidden=false; }
function hideDropLine(){ const ln=$('dropLine'); if(ln) ln.remove(); }
window.addEventListener('pointermove',e=>{ if(!sd||e.pointerId!==sd.id) return; const box=$('sceneList'),dx=e.clientX-sd.x,dy=e.clientY-sd.y;
  if(sd.pan){ if(sd.col) box.scrollTop=sd.scroll0-dy; else box.scrollLeft=sd.scroll0-dx; return; } // thumbnails don't let the browser scroll (it fights the drag), so a swipe scrolls them here
  if(!sd.on){ if(Math.hypot(dx,dy)<8) return; clearTimeout(sd.timer); sd.pan=true; return; }
  if(Math.hypot(dx,dy)>=8) sd.moved=true; if(!sd.moved) return;
  const sc=(sd.col?box.scrollTop:box.scrollLeft)-sd.scroll0; sd.b.style.setProperty('--dx',(sd.col?0:dx+sc)+'px'); sd.b.style.setProperty('--dy',(sd.col?dy+sc:0)+'px');
  showDropLine(sd.col?e.clientY:e.clientX);
  const r=box.getBoundingClientRect(),c=sd.col?e.clientY:e.clientX,lo=sd.col?r.top:r.left,hi=sd.col?r.bottom:r.right; // near an end: scroll that way
  if(c<lo+40){ if(sd.col) box.scrollTop-=14; else box.scrollLeft-=14; } else if(c>hi-40){ if(sd.col) box.scrollTop+=14; else box.scrollLeft+=14; } });
const sceneUp=e=>{ if(!sd||e.pointerId!==sd.id) return; clearTimeout(sd.timer); const was=sd;
  if(was.pan){ sd=null; sceneDragged=true; setTimeout(()=>sceneDragged=false,50); return; }
  if(!was.on){ sd=null; return; } // a quick tap: the click picks the scene
  const drop=was.moved&&e.type==='pointerup'?dropAt(was.col?e.clientY:e.clientX):null; sd=null; hideDropLine();
  was.b.classList.remove('lifted'); was.b.style.removeProperty('--dx'); was.b.style.removeProperty('--dy'); sceneDragged=true; setTimeout(()=>sceneDragged=false,50);
  const s=project.scenes.find(x=>x.id===was.b.dataset.id); if(!s) return;
  if(!was.moved){ if(e.type==='pointerup') sceneMenu(s); else renderScenes(); return; } // held and let go without moving: the scene menu
  const from=project.scenes.indexOf(s),order=project.scenes.filter(x=>x!==s); order.splice(drop?drop.k:from,0,s);
  if(order.some((x,i)=>x!==project.scenes[i])){ checkpoint(); project.scenes.splice(0,project.scenes.length,...order); dirty(); }
  curId=s.id; selId=null; refreshAll(); };
window.addEventListener('pointerup',sceneUp); window.addEventListener('pointercancel',sceneUp);
$('sceneList').addEventListener('touchmove',e=>{ if(sd&&sd.on) e.preventDefault(); },{passive:false});
function showCurrentScene(){ const on=$('sceneList').querySelector('.scene.on'); if(on) on.scrollIntoView({block:'nearest',inline:'nearest'}); }
function continueStory(){ if(mode!=='setup') return; checkpoint(); const prev=cur(),end=prev.take?clipOf(prev).b:0,n=blankScene(project.scenes.length+1); n.backdrop={...prev.backdrop}; n.ambience=prev.ambience; n.music=prev.music; for(const k of ['shadow','tod','sea']) if(prev[k]!=null) n[k]=prev[k]; n.pads=[...(prev.pads||[])]; const ids=new Map(prev.items.map(i=>[i.id,uid()])); n.items=prev.items.map(it=>{ const q=poseAt(it,prev.take,end); return {id:ids.get(it.id),...(it.link&&ids.has(it.link)?{link:ids.get(it.link)}:{}),assetId:it.assetId,x:q.x,y:q.y,s:q.s,r:q.r,flip:!!q.flip,anim:it.anim||null,fixed:!!it.fixed,...(it.loop?{loop:JSON.parse(JSON.stringify(it.loop))}:{})}; }); project.scenes.splice(project.scenes.indexOf(prev)+1,0,n); curId=n.id; selId=null; refreshAll(); showCurrentScene(); dirty(); toast('New scene: carry on from where the last one finished.'); }
/* A new scene: from filled-in templates (scanned), or blank, then straight into the library to choose a backdrop and characters. */
async function newScene(){ if(mode!=='setup') return;
  const how=await ask('New scene','How do you want to make it?',[['🏞️ Choose a backdrop','pick','primary tile'],['📷 Take a photo for a new backdrop','photo','tile'],['📄 From filled-in templates','tpl','tile'],['Cancel',null]]);
  if(how==='tpl') return Template.open();
  const bd=how==='pick'?await Library.pickBackdrop():how; if(!bd) return; // closed without choosing: no new scene
  addScene();
  if(bd==='photo'){ Cut.open('backdrop'); $('capDlg').addEventListener('close',castTab,{once:true}); }
  else { cur().backdrop=bd; refreshAll(); showCurrentScene(); dirty(); castTab(); } }
/* Once a new scene has its backdrop, show the cutouts, ready to add characters. */
function castTab(){ const t=document.querySelector('[data-tab=cast]'); if(t&&mode==='setup') t.click(); }
function addScene(){ if(mode!=='setup') return; checkpoint(); const n=blankScene(project.scenes.length+1); if(cur().shadow) n.shadow=true; project.scenes.push(n); curId=n.id; selId=null; refreshAll(); showCurrentScene(); dirty(); }
function updateItemBar(){ const it=sel(); $('itemBar').hidden=!it||mode!=='setup'; if(it){ $('itEdge').classList.toggle('on',!!it.edge); $('itEdge').setAttribute('aria-pressed',!!it.edge); { const L=$('itLight'); L.classList.toggle('on',!!it.light); L.setAttribute('aria-pressed',!!it.light); } { const f=$('itFixed'); f.classList.toggle('on',!!it.fixed); f.setAttribute('aria-pressed',!!it.fixed); const l=$('itLink'),m=it.link&&cur().items.find(i=>i.id===it.link); l.classList.toggle('on',!!m); l.innerHTML=m?'🔗<span class="lab2"> Unstick</span>':'🔗<span class="lab2"> Stick to…</span>'; l.setAttribute('aria-label',m?'Stuck to '+nameOf(m)+'. Press to unstick':'Stick to another cutout'); l.title=m?'Stuck to '+nameOf(m)+'. Press to unstick.':'Make this follow another cutout'; } document.querySelectorAll('[data-anim]').forEach(b=>{ const on=it.anim===b.dataset.anim; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }); const l=$('itLoop'),has=!!it.loop; $('itLoopRedo').hidden=!has; l.innerHTML=has?(it.loop.on?'🔁<span class="lab2"> Move: on</span>':'🔁<span class="lab2"> Move: off</span>'):'🔁<span class="lab2"> Teach a move</span>'; l.classList.toggle('on',has&&it.loop.on); l.setAttribute('aria-label',has?(it.loop.on?'Looping move is on':'Looping move is off'):'Teach a looping move'); } }
function refreshTransport(){ const s=cur(),any=project.scenes.some(x=>x.take); $('playBtn').hidden=false; $('recBtn').lastChild.textContent=s.take?' Redo':' Record'; }
function refreshAll(){ $('projName').value=project.name; { const b=$('shadowScene'),on=!!cur().shadow; b.innerHTML=on?'🖐<span class="lab2"> Stick puppets</span>':'🎭<span class="lab2"> Shadow puppets</span>'; b.title=on?'Switch this scene back to colour stick puppets':'Turn this scene into a shadow puppet show'; b.setAttribute('aria-label',on?'Switch this scene to stick puppets':'Switch this scene to shadow puppets'); } if($('todSlider').paint) paintSliders(); renderCast(); renderBack(); renderSoundTab(); renderScenes(); updateItemBar(); refreshTransport(); refreshHint(); undoBtns(); }

/* ---------- project files ---------- */
const extOf=b=>({'image/png':'png','image/jpeg':'jpg','audio/wav':'wav','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg'}[b.type]||'bin');
const safeName=()=>(project.name||'animation').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_')||'animation';
const APPLE_TOUCH=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
/* Saving or making a video while the project still has the default name asks for a real one first,
   so the files don't all come out as My_animation. OK stays greyed out until the name is changed. */
const DEFAULT_NAME='My animation',unnamed=n=>!String(n||'').trim()||String(n).trim().toLowerCase()===DEFAULT_NAME.toLowerCase();
async function needName(why){ if(!unnamed(project.name)) return true;
  const inp=$('askInput'); inp.maxLength=60; inp.placeholder='e.g. The Kite in the Tree';
  const p=ask('Name your project first','Give your story its own name before you '+why+'. It goes on the file, so you can find it later.',[['Cancel',null],['OK','__input','primary']],'');
  const ok=$('askBtns').querySelector('.primary'),check=()=>{ ok.disabled=unnamed(inp.value); }; check();
  inp.oninput=check; inp.onkeydown=e=>{ if(e.key==='Enter'&&!ok.disabled){ e.preventDefault(); ok.click(); } };
  const v=await p; inp.oninput=inp.onkeydown=null; inp.placeholder='';
  if(v==null||unnamed(v)) return false;
  project.name=v.trim(); $('projName').value=project.name; dirty(); return true; }
function saveDownload(blob,name){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),60000); }
function usedAssets(){ const u=new Set([...project.cast,...project.backdrops,...(project.storyCast||[]).filter(Boolean).map(x=>x.assetId)]); const ref=r=>{ if(r&&r.startsWith('asset:')) u.add(r.slice(6)); }; project.pads.forEach(ref);
  for(const s of project.scenes){ if(s.backdrop.type==='asset') u.add(s.backdrop.id); ref(s.ambience); ref(s.music); s.items.forEach(i=>u.add(i.assetId)); if(s.script) u.add(s.script); if(s.take){ (s.take.voices||[]).forEach(v=>u.add(v.assetId)); (s.take.fx||[]).forEach(f=>ref(f.ref)); } } for(const id of [...u]){ const a=project.assets[id]; if(a&&a.src) u.add(a.src.id); } return u; }
async function buildCutz(){ const z=new JSZip(),meta={},used=usedAssets();
  for(const id of used){ const a=project.assets[id]; if(!a) continue; const file='assets/'+id+'.'+extOf(a.blob); z.file(file,a.blob); meta[id]={...Object.fromEntries(Object.entries(a).filter(([k])=>k!=='blob'&&!k.startsWith('__'))),id,file,type:a.blob.type}; } /* every detail (name, kind, size, animation…), not a fixed list */
  const {assets,...rest}=project; z.file('project.json',JSON.stringify({app:'cutout-animator',...rest,assets:meta}));
  return z.generateAsync({type:'blob',compression:'STORE'}); }
/* 💾 Backup: send it straight to the teacher's Classroom Inbox (or connect first), or keep it in Files. */
async function saveProject(){ if(!await needName('save it')) return;
  const linked=typeof Inbox!=='undefined'&&Inbox.connected();
  const v=await ask('💾 Backup project','Send a backup to your teacher, so they have it even before you make a video, or keep it on this device.',
    [[linked?'📤 Send to my teacher':'🔗 Connect to my teacher','send','primary tile'],['📁 Save to Files','files','tile'],['✕ Not now',null,'tile']]);
  if(v==='send') return openSend('project'); if(v!=='files') return;
  return saveFiles(); }
async function saveFiles(){ toast('Saving…',60000); const blob=await buildCutz(); const d=new Date(),st=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'_'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0');
  const name=safeName()+'_'+st+'.cutz'; toast('',1);
  /* iPads and iPhones: a download link is ignored by Chrome, and Safari tucks it away in Files › Downloads. The share menu's
     Save to Files lets you pick the folder. It needs a fresh tap (packing the project can take a while), hence the button. */
  if(APPLE_TOUCH){ const f=new File([blob],name,{type:'application/zip'}),share=!!(navigator.canShare&&navigator.canShare({files:[f]}));
    const v=await ask('Your backup is ready',share?'Tap Save to Files, then choose a folder (On My iPad, iCloud Drive or Google Drive). To bring it back later (or onto another iPad), open 📁 My projects › Open a backup file.':'Tap Download. It goes to the Files app, in Downloads. To bring it back later (or onto another iPad), open 📁 My projects › Open a backup file.',[['Cancel',null],[share?'📁 Save to Files':'Download','go','primary']]);
    if(!v) return; if(share){ try{ await navigator.share({files:[f]}); toast('Backup saved.'); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
    saveDownload(blob,name); toast('Backup saved to Files › Downloads.',5000); return; }
  saveDownload(blob,name); toast('Backup saved to your downloads. Open it with 📁 My projects › Open a backup file.'); }
/* Opening a project: each step has its own message, so "not a project" only shows when the file really isn't one.
   iPads often hand over a file from iCloud or Google Drive before it has finished downloading, or say it can't be read
   the first time, so reading is retried. A missing picture or sound inside is skipped rather than refusing the project. */
/* A backup with no name inside gets one from its file name (Mia_The_Kite_2026-12-01_0930.cutz → Mia The Kite). */
const nameFromFile=f=>String(f||'').replace(/\.cutz$/i,'').replace(/_\d{4}-\d\d-\d\d_\d{4}$/,'').replace(/[_]+/g,' ').trim().slice(0,60)||'Untitled';
async function readFileBytes(file){ let err=null;
  for(let t=0;t<4;t++){ try{ const buf=file.arrayBuffer?await file.arrayBuffer():await new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error); r.readAsArrayBuffer(file); }); if(buf.byteLength) return buf; err=new Error('empty'); }catch(e){ err=e; } await new Promise(r=>setTimeout(r,400*(t+1))); }
  throw err; }
let opening=false; // one project opens at a time (a double tap used to start two)
async function openProject(file){ if(opening||mode!=='setup') return; opening=true; try{ await openProject1(file); } finally{ opening=false; } }
async function openProject1(file){ busy('Opening the backup…',file.name,0); let stage='read';
  try{ const buf=await readFileBytes(file); busyPct(.12); stage='zip';
    const sig=new Uint8Array(buf,0,4); if(!(sig[0]===0x50&&sig[1]===0x4b)) throw new Error('not a zip');
    const z=await JSZip.loadAsync(buf),pj=z.file('project.json'); busyPct(.2); stage='project'; if(!pj) throw new Error('no project.json');
    const p=JSON.parse(await pj.async('string')); if(p.app&&p.app!=='cutout-animator') throw new Error('other app'); if(!Array.isArray(p.scenes)||!p.scenes.length) throw new Error('no scenes');
    stage='assets'; const metas=p.assets||{}; p.assets={}; let lost=0;
    const ids=Object.keys(metas); let done=0;
    for(const id in metas){ busyPct(.2+.3*(done++/Math.max(1,ids.length))); const m=metas[id],f=m&&m.file&&z.file(m.file); if(!f){ lost++; continue; } try{ const b=await f.async('arraybuffer'); p.assets[id]={...m,blob:new Blob([b],{type:m.type||''})}; }catch(e){ console.warn(e); lost++; } }
    stage='adopt'; p.cast=p.cast||[]; p.backdrops=p.backdrops||[]; p.name=String(p.name||'').trim()||nameFromFile(file.name); await autosave(); p.pid=newPid(); // a backup comes in as its own project in My projects
    const bad=await adopt(p,f=>busyPct(.5+.48*f)); lost+=bad.length; busyDone(); startPick=false; if($('projDlg').open) $('projDlg').close(); undoStack=[]; redoStack=[]; undoBtns(); refreshAll(); renderScenes(); await autosave();
    if(lost){ hideUpdating(); await ask('⚠️ Part of this backup is missing',`“${p.name}” opened, but ${plural(lost,'picture or sound','pictures or sounds')} inside the backup file couldn't be read, so they're left out. The file may be damaged, or it didn't finish saving. If you have another copy of the backup, try opening that one.`,[['OK',1,'primary']]); } else toast('Opened '+p.name,2500); }
  catch(e){ hideUpdating(); console.warn('Open project failed at',stage,e);
    const msg=stage==='read'?`Couldn't read "${file.name}". If it's in iCloud Drive or Google Drive, open the Files app and tap it once so it downloads, then try again.`
      :stage==='zip'?`"${file.name}" isn't a Cutout Animator project file (.cutz), or it's damaged.`
      :stage==='project'?`"${file.name}" is a zip file, but not a Cutout Animator project.`
      :`"${file.name}" is a project, but something in it couldn't be opened (${(e&&e.message)||e}).`;
    toast(msg,9000); } }
async function adopt(p,onPic){ imgs.clear(); hitMaps.clear(); p.assets=cleanAssets(p.assets||{}); p.mix=p.mix||{voice:1,ambience:.5,music:.4,fx:1}; project=p; curId=p.curId&&p.scenes.find(s=>s.id===p.curId)?p.curId:p.scenes[0].id; delete project.curId; delete project.savedAt; Sound.setNoise(project.noise); project.pads=project.pads||[]; for(const s of project.scenes) if(!s.pads) s.pads=[...project.pads]; /* older projects showed every button on every scene */ for(const s of project.scenes) for(const i of s.items) if(i.alive){ i.anim='sway'; delete i.alive; } selId=null; const pics=Object.values(project.assets).filter(a=>a.kind!=='audio'),failed=[]; let n=0; for(const a of pics){ try{ await loadImg(a); }catch(_){ failed.push(a); } if(onPic) onPic(++n/pics.length); } return failed; }

/* ---------- video export ---------- */
async function mixAll(scenes,total){ const sr=48000,off=new OfflineAudioContext(2,Math.max(1,Math.ceil(total*sr)),sr); let at=0; for(const s of scenes){ const buf=await preload(s),cl=clipOf(s); Sound.schedule(off,Sound.master(off),s,at,buf,project.mix,{dur:cl.len,withTake:true,from:cl.a}); at+=cl.len; } return off.startRendering(); }
function frameAt(c,scenes,t,cw){ let a=0; for(const s of scenes){ const cl=clipOf(s); if(t<a+cl.len||s===scenes[scenes.length-1]){ const l=Math.min(t-a,cl.len)+cl.a; c.setTransform(cw/W,0,0,cw/W,0,0); drawScene(c,s,it=>poseAt(it,s.take,l),l,null,{wob:takeWobble((it,tt)=>poseAt(it,s.take,tt),l),wx:{t:l,events:s.take.wx}}); return; } a+=cl.len; } }
/* Timers are throttled in hidden tabs (down to once a minute), so the fast path never waits on one.
   A MessageChannel yield and the encoders' own events keep running at full speed in the background. */
const yieldNow=()=>new Promise(r=>{ const m=new MessageChannel(); m.port1.onmessage=()=>{ m.port1.close(); r(); }; m.port2.postMessage(0); });
const CANCEL=new Error('cancelled'),HIDDEN=new Error('hidden'); let expCancel=false;
const checkCancel=()=>{ if(expCancel) throw CANCEL; };
async function drain(enc,limit,getErr){ // wait for the encoder to catch up: this is what keeps slow computers from running out of memory
  let spins=0;const start=performance.now();
  while(enc.encodeQueueSize>limit){ checkCancel(); if(getErr()) throw getErr();
    if('ondequeue' in enc) await new Promise(r=>{ const m=()=>{ enc.removeEventListener('dequeue',m); clearTimeout(t); r(); },t=setTimeout(m,250); enc.addEventListener('dequeue',m); });
    else await yieldNow();
    if(performance.now()-start>120000) throw new Error('The video encoder stopped responding.'); if(++spins%64===0) await yieldNow(); }
}
async function encodeAudio(buf,choice,ab=128000){ const out=[]; let err=null; const n=buf.numberOfChannels,sr=buf.sampleRate,e=new AudioEncoder({output:(chunk,meta)=>out.push({chunk,meta}),error:x=>err=x}); e.configure({codec:choice.enc,sampleRate:sr,numberOfChannels:n,bitrate:ab,...(choice.mux==='aac'?{aac:{format:'aac'}}:{})});
  const ch=[...Array(n).keys()].map(i=>buf.getChannelData(i)); for(let s=0;s<buf.length;s+=1024){ checkCancel(); if(err) throw err; const len=Math.min(1024,buf.length-s),pl=new Float32Array(len*n); ch.forEach((c,i)=>pl.set(c.subarray(s,s+len),i*len)); const d=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:len,numberOfChannels:n,timestamp:Math.round(s/sr*1e6),data:pl}); try{ e.encode(d); }finally{ d.close(); } await drain(e,10,()=>err); if(s%(1024*64)===0) await yieldNow(); }
  await e.flush(); e.close(); if(err) throw err; if(!out.length) throw new Error('no audio'); return choice.mux==='aac'?fixAac(out,sr,n):out; }
/* Safari's AAC encoder labels its audio wrongly (WebKit bug 302253: wrong audio type and sample rate in the
   decoder description), so players can't decode the sound and the video comes out silent. We know exactly
   what we asked for, so write the description ourselves: AAC-LC, this sample rate, this many channels.
   If an encoder hands back ADTS frames (each with its own 7 or 9 byte header), the headers come off, as MP4 wants bare frames. */
function fixAac(out,sr,n){ const rates=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350],fi=rates.indexOf(sr); if(fi<0) return out;
  const asc=new Uint8Array([(2<<3)|(fi>>1),((fi&1)<<7)|(n<<3)]); let fixed=0;
  const res=out.map(({chunk,meta},i)=>{ const b=new Uint8Array(chunk.byteLength); chunk.copyTo(b); let data=b;
    if(b.length>7&&b[0]===0xFF&&(b[1]&0xF6)===0xF0){ const hl=(b[1]&1)?7:9; data=b.subarray(hl); fixed++; }
    const m=i===0?{...(meta||{}),decoderConfig:{...((meta&&meta.decoderConfig)||{}),codec:'mp4a.40.2',sampleRate:sr,numberOfChannels:n,description:asc}}:meta;
    if(data===b) return {chunk,meta:m};
    return {chunk:new EncodedAudioChunk({type:'key',timestamp:chunk.timestamp,duration:chunk.duration??undefined,data}),meta:m}; });
  window.__aacFix={adts:fixed,asc:[...asc]}; return res; }
async function exportWebCodecs(scenes,total,audio,cw,ch,prog,Q){
  if(typeof VideoEncoder==='undefined'||typeof AudioEncoder==='undefined'||!window.Mp4Muxer) return null;
  const fps=Q.fps,bitrate=Q.vb,ab=Q.ab,key=fps*4; let codec=null,extra={}; // a keyframe every 4 seconds: fewer full pictures, smaller file
  for(const k of ['avc1.640028','avc1.4d0028','avc1.42002a','avc1.42001f']){ for(const x of [{bitrateMode:'variable',latencyMode:'quality'},{}]){ try{ if((await VideoEncoder.isConfigSupported({codec:k,width:cw,height:ch,bitrate,framerate:fps,...x})).supported){ codec=k; extra=x; break; } }catch(_){} } if(codec) break; } if(!codec) return null;
  let ac=null; for(const c of [{enc:'mp4a.40.2',mux:'aac'},{enc:'opus',mux:'opus'}]){ try{ if((await AudioEncoder.isConfigSupported({codec:c.enc,sampleRate:audio.sampleRate,numberOfChannels:2,bitrate:ab})).supported){ ac=c; break; } }catch(_){} } if(!ac) return null;
  prog('Encoding sound…',.03); const chunks=await encodeAudio(audio,ac,ab);
  const mux=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:cw,height:ch},audio:{codec:ac.mux,numberOfChannels:2,sampleRate:audio.sampleRate},fastStart:'in-memory',firstTimestampBehavior:'offset'});
  chunks.forEach(({chunk,meta})=>mux.addAudioChunk(chunk,meta));
  let err=null,got=0; const enc=new VideoEncoder({output:(c,m)=>{ got++; mux.addVideoChunk(c,m); },error:e=>err=e}); enc.configure({codec,width:cw,height:ch,bitrate,framerate:fps,alpha:'discard',...extra}); // every layer flattened into one solid picture
  const cn=document.createElement('canvas'); cn.width=cw;cn.height=ch; const c=cn.getContext('2d',{alpha:false}); c.imageSmoothingQuality='high'; const N=Math.ceil(total*fps);
  try{
    for(let i=0;i<N;i++){ checkCancel(); if(err) throw err; frameAt(c,scenes,i/fps,cw); const f=new VideoFrame(cn,{alpha:'discard',timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)}); enc.encode(f,{keyFrame:i%key===0}); f.close(); await drain(enc,4,()=>err); if(i%3===0) await yieldNow(); if(i%10===0) prog('Making video… '+Math.round(i/N*100)+'%',.05+.93*i/N); }
    await enc.flush(); if(err) throw err; if(got<N) throw new Error('Some frames were lost.');
  }finally{ try{ enc.close(); }catch(_){} }
  mux.finalize(); window.__expStats={path:'fast ('+codec+', '+ac.mux+')',frames:got,expected:N}; return {blob:new Blob([mux.target.buffer],{type:'video/mp4'}),ext:'mp4'};
}
async function exportRealtime(scenes,total,audio,cw,ch,prog,Q){ // older browsers without the encoders: the only way is to play it through once, with this tab showing
  if(document.hidden) throw HIDDEN;
  const cn=document.createElement('canvas'); cn.width=cw;cn.height=ch; const c=cn.getContext('2d',{alpha:false}),ac=Sound.audioCtx(); if(ac.state!=='running') try{ await ac.resume(); }catch(_){} const dst=ac.createMediaStreamDestination(),st=cn.captureStream(Q.fps); dst.stream.getAudioTracks().forEach(t=>st.addTrack(t));
  const type=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)); if(!type) throw new Error('This browser cannot record video.');
  const mr=new MediaRecorder(st,{mimeType:type,videoBitsPerSecond:Q.vb,audioBitsPerSecond:Q.ab}),parts=[]; mr.ondataavailable=e=>e.data.size&&parts.push(e.data); const done=new Promise(r=>mr.onstop=r);
  frameAt(c,scenes,0,cw); mr.start(1000); const s=ac.createBufferSource(); s.buffer=audio; s.connect(dst); const t0=ac.currentTime+.05; s.start(t0); let gaps=0,last=0,stop=null;
  try{
    await new Promise((res,rej)=>{ const onHide=()=>{ if(document.hidden) rej(HIDDEN); }; document.addEventListener('visibilitychange',onHide); stop=()=>document.removeEventListener('visibilitychange',onHide); const go=(now)=>{ if(expCancel) return rej(CANCEL); if(document.hidden) return rej(HIDDEN); if(last&&now-last>250) gaps++; last=now; const t=ac.currentTime-t0; if(t>=total) return res(); frameAt(c,scenes,Math.max(0,t),cw); prog('Keep this tab showing while it records… '+Math.round(clamp(t/total,0,1)*100)+'%',clamp(t/total,0,1)); requestAnimationFrame(go); }; requestAnimationFrame(go); });
    await new Promise(r=>setTimeout(r,150));
  }catch(e){ try{ s.stop(); }catch(_){} mr.stop(); await done; st.getTracks().forEach(t=>t.stop()); throw e; }
  finally{ stop&&stop(); }
  mr.stop(); await done; st.getTracks().forEach(t=>t.stop()); const base=type.split(';')[0]; window.__expStats={path:'real-time ('+type+')',gaps}; return {blob:new Blob(parts,{type:base}),ext:base==='video/mp4'?'mp4':'webm',jumpy:gaps>3};
}
async function makeOne(scenes,total,cw,chh,prog,Q){ prog('Mixing sound…',.01); const audio=await mixAll(scenes,total); let r=null; try{ r=await exportWebCodecs(scenes,total,audio,cw,chh,prog,Q); }catch(e){ if(e===CANCEL) throw e; console.warn('fast export failed',e); }
  while(!r){ try{ r=await exportRealtime(scenes,total,audio,cw,chh,prog,Q); }catch(e){ if(e!==HIDDEN) throw e; prog('Paused. On this browser the video can only be made while this tab is showing. It will start again when you come back.',0); await new Promise(res=>{ let iv; const f=()=>{ if(!document.hidden||expCancel){ document.removeEventListener('visibilitychange',f); clearInterval(iv); res(); } }; iv=setInterval(f,500); document.addEventListener('visibilitychange',f); f(); }); checkCancel(); } }
  return r; }
/* Quality presets. Cutout animation is mostly still pictures, so it needs far less data than camera video:
   24 frames a second looks just as smooth for paper puppets, and the bitrates below keep files small. */
const QUAL={ // all at 15 frames a second (suits paper puppets). Medium keeps a 3-minute story under 25 MB, even at full rate.
  small:{label:'Small',hint:'480p. Smallest file, for phones and email.',w:854,fps:15,vb:4e5,ab:64000},
  standard:{label:'Medium',hint:'720p. Good everywhere: sharing, Seesaw/Teams and the projector. A 3-minute story stays under 25 MB.',w:1280,fps:15,vb:8e5,ab:96000},
  best:{label:'Large',hint:'1080p. Sharpest on a big screen. Bigger file.',w:1920,fps:15,vb:1.5e6,ab:128000}};
const qualPick=()=>{ const k=(document.querySelector('input[name=expQ]:checked')||{}).value; return QUAL[k]?k:'standard'; };
const estMB=(q,sec)=>sec*(q.vb+q.ab)/8/1048576*1.03+.05;
function renderQual(total){ const box=$('expQual'); let saved='standard'; try{ saved=localStorage.getItem('ca-expq2')||saved; }catch(_){} if(!QUAL[saved]) saved='standard'; box.innerHTML='';
  for(const [k,q] of Object.entries(QUAL)){ const l=document.createElement('label'),r=document.createElement('input'); r.type='radio'; r.name='expQ'; r.value=k; r.checked=k===saved; r.onchange=()=>{ try{ localStorage.setItem('ca-expq2',k); }catch(_){} };
    const t=document.createElement('span'),b=document.createElement('b'),s=document.createElement('small'); b.textContent=q.label; s.textContent=q.hint; t.append(b,s); const mb=document.createElement('span'); mb.className='mb'; const v=estMB(q,total); mb.textContent='about '+(v<10?v.toFixed(1):Math.round(v))+' MB'; l.append(r,t,mb); box.append(l); } }
let expResults=[],expHandled=false; // expHandled: the finished video has been sent or saved somewhere
function markDone(tile,ic,title,note){ tile.classList.add('done'); tile.querySelector('.ic').textContent=ic; tile.querySelector('b').textContent=title; tile.querySelector('small').textContent=note; expHandled=true; }
/* ---------- 📤 Send to my teacher (Classroom Inbox) ---------- */
const MBs=n=>(n/1048576).toFixed(n<10*1048576?1:0)+' MB';
function sendShow(which){ $('sendConnect').hidden=which!=='connect'; $('sendForm').hidden=which!=='form'; }
/* sendMode: 'video' (from the finished-video screen) or 'project' (a backup of the project, from 💾) */
let sendMode='video';
async function openSend(m){ if(m==='video'||m==='project') sendMode=m; $('sendCutzWrap').hidden=sendMode==='project'; $('sendMsg').hidden=true; $('sendConnectMsg').hidden=true; if(!$('sendDlg').open) $('sendDlg').showModal();
  if(!Inbox.connected()){ sendShow('connect'); return; }
  sendShow('form'); $('sendStudent').value=project.students||''; $('sendTitle').value=unnamed(project.name)?'':project.name;
  const fill=()=>{ const cs=Inbox.classes(),sel=$('sendClass'),last=Inbox.lastClass(); sel.innerHTML='';
    if(cs.length!==1){ const o=document.createElement('option'); o.value=''; o.textContent=cs.length?'Choose your class…':'No classes yet: ask your teacher'; sel.append(o); }
    for(const c of cs){ const o=document.createElement('option'); o.value=Inbox.cKey(c); o.textContent=c.name; sel.append(o); } if(cs.some(c=>Inbox.cKey(c)===last)) sel.value=last; };
  fill(); Inbox.refresh().then(fill).catch(()=>{});
  const size=expResults.reduce((a,r)=>a+r.blob.size,0); $('sendSize').textContent=sendMode==='project'?'Sends a backup of your project, so your teacher can open it, check it or help fix it.':(expResults.length>1?expResults.length+' videos, ':'Video: ')+MBs(size)+'.';
  setTimeout(()=>{ (!$('sendStudent').value?$('sendStudent'):!$('sendTitle').value?$('sendTitle'):$('sendClass')).focus(); },50); }
function sendWarn(t){ $('sendMsg').textContent=t; $('sendMsg').hidden=!t; }
async function sendGo(e){ e.preventDefault(); const student=$('sendStudent').value.trim().replace(/\s+/g,' '),title=$('sendTitle').value.trim(),key=$('sendClass').value,c=Inbox.classes().find(x=>Inbox.cKey(x)===key);
  if(!student){ sendWarn('Type your name first, so your teacher knows who made it.'); return $('sendStudent').focus(); }
  if(unnamed(title)){ sendWarn('Give your story a name.'); return $('sendTitle').focus(); }
  if(!c){ sendWarn('Choose your class, so it goes to the right teacher.'); return $('sendClass').focus(); }
  sendWarn(''); if(project.name!==title){ project.name=title; $('projName').value=title; } project.students=student; Inbox.setLastClass(key); dirty();
  if(!navigator.onLine){ sendWarn(sendMode==='project'?"This device isn't connected to the internet. Connect to the Wi-Fi, then tap Send again. (You can still save the backup to Files.)":"This iPad isn't connected to the internet. Connect to the Wi-Fi, then tap Send again. (You can still save the video to Photos.)"); return; }
  busy('Sending to your teacher…','Checking your teacher\'s inbox…',null);
  const info=await Inbox.dropInfo(c); if(!info.ok){ hideUpdating(); return sendWarn(Inbox.why(info.error)); }
  const K=info.info.kinds||{},vmb=K.video&&Number(K.video.mb)||0,pmb=K.project&&Number(K.project.mb)||0;
  if(sendMode==='project'){ if(!pmb){ hideUpdating(); return sendWarn("Your teacher isn't taking project files right now. Save it to Files instead, or tell your teacher."); }
    $('updMsg').textContent='Packing your project…'; const cz=await buildCutz();
    if(cz.size>pmb*1048576){ hideUpdating(); return sendWarn(`Your project is ${MBs(cz.size)}, more than the ${pmb} MB your teacher's inbox takes. Save it to Files instead, and tell your teacher.`); }
    const t0=Date.now(),tick=setInterval(()=>{ const s=Math.round((Date.now()-t0)/1000); $('updMsg').textContent=`${MBs(cz.size)} · ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}. Keep this page open.`; },500);
    let r; try{ r=await Inbox.send(c,student,safeName()+'.cutz',cz); } finally{ clearInterval(tick); }
    if(!r.ok){ hideUpdating(); return sendWarn(r.error==='refused'?(r.reason||"Your teacher's inbox didn't take this file."):Inbox.why(r.error)); }
    busyDone(); $('sendDlg').close(); toast('✅ Sent! Your teacher has a backup of your project ('+c.name+').',4000); return; }
  if(!vmb){ hideUpdating(); return sendWarn("Your teacher isn't taking videos in the inbox right now. Save it to Photos instead, or tell your teacher."); }
  const big=expResults.find(r=>r.blob.size>vmb*1048576);
  if(big){ hideUpdating(); const order=Object.keys(QUAL); let lastQual='standard'; try{ lastQual=localStorage.getItem('ca-expq2')||lastQual; }catch(_){} const smaller=order[Math.max(0,order.indexOf(lastQual)-1)];
    const v=await ask('Your video is too big to send',`It's ${MBs(big.blob.size)}, but your teacher's inbox takes videos up to ${vmb} MB. Make it again at a smaller size (it only takes a moment), then send it.`,[['Cancel',null],[lastQual==='small'?'OK':'Make it smaller','smaller','primary']]);
    if(v==='smaller'&&lastQual!=='small'){ try{ localStorage.setItem('ca-expq2',smaller); }catch(_){} $('sendDlg').close(); $('exportDlg').close(); setTimeout(()=>$('exportBtn').click(),100); } return; }
  const files=expResults.map(r=>({name:safeName()+(r.label.startsWith('Scene ')?'_scene_'+r.label.slice(6).padStart(2,'0'):'')+'.'+r.ext,blob:r.blob}));
  if($('sendCutz').checked){ if(!pmb){ hideUpdating(); return sendWarn("Your teacher isn't taking project files right now. Untick it to send just the video."); } const cz=await buildCutz();
    if(cz.size>pmb*1048576){ hideUpdating(); return sendWarn(`Your project file is ${MBs(cz.size)}, more than the ${pmb} MB your teacher takes. Untick it to send just the video.`); } files.push({name:safeName()+'.cutz',blob:cz}); }
  const t0=Date.now(); let n=0; const tick=setInterval(()=>{ const s=Math.round((Date.now()-t0)/1000); $('updMsg').textContent=`${files.length>1?'File '+(n+1)+' of '+files.length+' · ':''}${MBs(files[n].blob.size)} · ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}. Keep this page open.`; },500);
  try{ for(;n<files.length;n++){ const r=await Inbox.send(c,student,files[n].name,files[n].blob);
      if(!r.ok){ hideUpdating(); return sendWarn(r.error==='refused'?(r.reason||"Your teacher's inbox didn't take this file."):Inbox.why(r.error)); } } }
  finally{ clearInterval(tick); }
  busyDone(); $('sendDlg').close(); markDone($('expSend'),'✅','Sent to your teacher','To '+c.name+(files.length>1?' ('+files.length+' files)':''));
  toast('Sent! Your teacher has it.',3000); }
function showResult(i){ const r=expResults[i]; $('expVideo').src=r.url; }
async function runExport(){ const all=project.scenes.filter(inVideo),Q=QUAL[qualPick()],cw=Q.w,chh=Math.round(cw*H/W/2)*2,each=document.querySelector('input[name=expKind]:checked').value==='each'&&all.length>1;
  const jobs=each?all.map(s=>({scenes:[s],n:project.scenes.indexOf(s)+1})):[{scenes:all}]; expCancel=false; expResults.forEach(r=>URL.revokeObjectURL(r.url)); expResults=[];
  $('expSetup').hidden=true; $('expRun').hidden=false; $('expCancelRun').disabled=false; let lock=null; try{ lock=await navigator.wakeLock?.request('screen'); }catch(_){}
  const guard=e=>{ e.preventDefault(); e.returnValue=''; }; window.addEventListener('beforeunload',guard);
  try{ Sound.audioCtx(); for(let j=0;j<jobs.length;j++){ const J=jobs[j],total=J.scenes.reduce((a,s)=>a+clipOf(s).len,0),pre=jobs.length>1?`Scene ${j+1} of ${jobs.length}. `:'',prog=(m,v)=>{ $('expStatus').textContent=pre+m; $('expProg').value=(j+v)/jobs.length; };
      const r=await makeOne(J.scenes,total,cw,chh,prog,Q); expResults.push({...r,url:URL.createObjectURL(r.blob),dur:total,name:safeName()+(J.n?`_scene_${String(J.n).padStart(2,'0')}`:'')+'.'+r.ext,label:J.n?'Scene '+J.n:'Whole story'}); }
    window.__lastExport=expResults[0]; window.__lastExports=expResults; const size=expResults.reduce((a,r)=>a+r.blob.size,0),ext=expResults[0].ext;
    showResult(0); const one=expResults.length===1,dl=$('expDl'); dl.hidden=!one; $('expZip').hidden=one; if(one){ dl.href=expResults[0].url; dl.download=expResults[0].name; }
    expHandled=false; for(const t of document.querySelectorAll('.nextTile')) t.classList.remove('done'); $('expSend').querySelector('b').textContent='Send to my teacher'; $('expSendNote').textContent="To your class's Classroom Inbox"; $('expSend').querySelector('.ic').textContent='📤';
    const list=$('expList'); list.innerHTML=''; if(!one) expResults.forEach((r,i)=>{ const row=document.createElement('div'); row.className='expRow'; const b=document.createElement('b'); b.textContent=`${r.label} (${fmt(r.dur)})`; const w=document.createElement('button'); w.textContent='▶ Watch'; w.onclick=()=>{ showResult(i); $('expVideo').play().catch(()=>{}); }; const a=document.createElement('a'); a.className='btn'; a.textContent='Download'; a.href=r.url; a.download=r.name; row.append(b,w,a); list.append(row); });
    $('expNote').textContent=(one?fmt(expResults[0].dur)+' long, ':expResults.length+' videos, ')+(size/1048576).toFixed(1)+' MB, '+ext.toUpperCase()+'.'+(ext==='webm'?' This browser makes WebM, which plays in Chrome and most editors. Safari or Edge may give you MP4.':'')+(expResults.some(r=>r.jumpy)?' This computer struggled, so the movement may look jumpy. Try the Small quality.':'');
    /* iPads and iPhones: a web page can't put a file in Photos directly, and a download link just opens the video in
       Chrome. The share sheet can, with its Save Video option, so there the main button is Save to Photos. */
    /* Chrome on iPad uses Apple's share sheet too, but may not offer canShare(): on an iPad, try sharing whenever share() exists. */
    const files=expResults.map(r=>new File([r.blob],r.name,{type:r.blob.type}));
    let canShare=false; try{ canShare=navigator.canShare?navigator.canShare({files}):(APPLE_TOUCH&&!!navigator.share); }catch(_){ canShare=APPLE_TOUCH&&!!navigator.share; } const apple=APPLE_TOUCH&&canShare;
    { const S=window.__expStats||{},ua=navigator.userAgent,br=/CriOS/.test(ua)?'Chrome (iPad)':/EdgiOS|Edg\//.test(ua)?'Edge':/FxiOS|Firefox/.test(ua)?'Firefox':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'browser';
      $('expTech').textContent=`${br}${APPLE_TOUCH?' on iPad/iPhone':''} · made with the ${S.path||'?'} encoder · share menu ${canShare?'available':'not available'} · v${window.APP_VERSION||''}`; }
    const sh=$('expShare'); sh.hidden=!canShare; sh.querySelector('.ic').textContent=apple?'📷':'↗️'; sh.querySelector('b').textContent=apple?(one?'Save to Photos':'Save all to Photos'):'Share'; $('expShareNote').textContent=apple?'Keep a copy on this iPad':'Send it to another app';
    sh.onclick=async()=>{ if(apple) toast('Choose “Save Video” to put it in Photos.',4000); try{ await navigator.share({files}); markDone(sh,'✓','Saved',apple?'Look in the Photos app':'Shared'); }catch(e){ if(e&&e.name==='AbortError') return; console.warn(e);
        if(APPLE_TOUCH){ dl.hidden=!one; $('expZip').hidden=one; toast("This browser couldn't open the share menu"+(e&&e.name?' ('+e.name+')':'')+'. Use Download instead, or make the video in Safari.',7000); } else toast('Could not open the share menu. Try Download instead.',4000); } };
    if(apple){ dl.hidden=true; $('expZip').hidden=true; list.querySelectorAll('a.btn').forEach((a,i)=>{ const b=document.createElement('button'); b.textContent='📷 Save'; b.onclick=()=>navigator.share({files:[files[i]]}).then(()=>{ expHandled=true; }).catch(()=>{}); a.replaceWith(b); }); }
    else list.querySelectorAll('a.btn').forEach(a=>a.addEventListener('click',()=>{ expHandled=true; }));
    $('expRun').hidden=true; $('expDone').hidden=false; }
  catch(e){ $('exportDlg').close(); if(e!==CANCEL){ console.error(e); toast('The video could not be made: '+(e.message||e),8000); } }
  finally{ window.removeEventListener('beforeunload',guard); try{ lock&&lock.release(); }catch(_){} } }
async function downloadZip(){ const z=new JSZip(); expResults.forEach(r=>z.file(r.name,r.blob)); const blob=await z.generateAsync({type:'blob',compression:'STORE'}); saveDownload(blob,safeName()+'_scenes.zip'); }

/* ---------- words ---------- */
async function addWords(){ const t=await ask('Add words','Type a title, a label or a speech bubble.',[['Cancel',null],['Add','__input','primary']],''); if(!t||!t.trim()) return; const txt=t.trim().slice(0,80),lines=txt.split('\n'),fs=96,c=document.createElement('canvas'),g=c.getContext('2d'),font=`800 ${fs}px ui-rounded,"Trebuchet MS",sans-serif`; g.font=font; const w=Math.ceil(g.measureText(txt).width)+56,h=fs+60; c.width=w;c.height=h; g.font=font; g.textBaseline='middle'; g.textAlign='center'; g.lineJoin='round'; g.lineWidth=18; g.strokeStyle='#fff'; g.strokeText(txt,w/2,h/2); g.fillStyle='#2a2320'; g.fillText(txt,w/2,h/2);
  const blob=await new Promise(r=>c.toBlob(r,'image/png')); checkpoint(); const a=addAsset('cutout',blob,txt,w,h); await loadImg(a); project.cast.push(a.id); const it=placeCutout(a); it.edge=false; it.s=Math.min(1,900/w); it.y=H*.2; /* words already have their own white outline */ renderCast(); updateItemBar(); dirty(); }

/* ---------- record, trim and rename sound effects ---------- */
let sfxTimer=0,sfxT0=0,sfxX={mode:'new',ref:null,buf:null,a:0,b:0,blob:null,play:null};
const sfxDur=()=>sfxX.buf?sfxX.buf.duration:0;
function sfxState(s){ $('sfxRecBox').hidden=s==='done'; $('sfxDoneBox').hidden=s!=='done'; $('sfxAgain').hidden=sfxX.mode!=='new'; $('sfxRecGo').innerHTML=s==='rec'?'<span class="sq"></span> Stop':'<span class="dot"></span> Record'; $('sfxRecGo').classList.toggle('going',s==='rec'); $('sfxTime').textContent=s==='rec'?'0.0 s':''; if(s==='done') requestAnimationFrame(sfxDraw); }
async function decodeBlob(blob){ const c=Sound.audioCtx(),ab=await blob.arrayBuffer(); return new Promise((res,rej)=>{ const q=c.decodeAudioData(ab,res,rej); if(q&&q.catch) q.catch(rej); }); }
async function sfxOpen(){ if(mode!=='setup') return; sfxX={mode:'new',ref:null,buf:null,a:0,b:0,blob:null}; $('sfxTitle').textContent='Record a sound effect'; $('sfxKeep').textContent='✓ Make it a button'; $('sfxName').value='My sound '+(project.pads.filter(isMine).length+1); sfxState('idle'); $('sfxMsg').textContent=''; $('sfxDlg').showModal();
  try{ await Sound.micStart(micPref()); micUI(); await micList(); }catch(e){ $('sfxMicWrap').hidden=true; $('sfxMsg').textContent=e.name==='NotAllowedError'?'The microphone is blocked in the browser settings.':"Can't find a microphone."; } }
async function sfxEdit(ref){ if(mode!=='setup') return; const a=project.assets[ref.slice(6)]; if(!a) return; let buf; try{ buf=await decodeBlob(a.blob); }catch(_){ toast("That sound couldn't be opened."); return; }
  sfxX={mode:'edit',ref,buf,a:0,b:buf.duration,blob:a.blob}; $('sfxTitle').textContent='Change this sound'; $('sfxKeep').textContent='✓ Save'; $('sfxName').value=a.name; $('sfxMsg').textContent=''; sfxSync(); $('sfxDlg').showModal(); sfxState('done'); }
async function sfxStart(){ if(!Sound.mic.stream){ try{ await Sound.micStart(micPref()); }catch(_){ return; } } Sound.audioCtx(); Sound.micCollect(); sfxT0=performance.now(); sfxState('rec'); sfxTimer=setInterval(()=>{ const s=(performance.now()-sfxT0)/1000; $('sfxTime').textContent=s.toFixed(1)+' s'; if(s>=10) sfxStop(); },100); }
async function sfxStop(){ clearInterval(sfxTimer); const b=Sound.micTakeTrimmed(); if(!b){ sfxState('idle'); $('sfxMsg').textContent="That was too quiet. Get closer to the microphone and try again."; return; }
  sfxX.blob=b; sfxX.buf=await decodeBlob(b); sfxX.a=0; sfxX.b=sfxX.buf.duration; $('sfxMsg').textContent=''; sfxSync(); sfxState('done'); sfxPlay(); }
function sfxSync(){ const d=sfxDur()||1; $('sfxA').value=Math.round(sfxX.a/d*1000); $('sfxB').value=Math.round(sfxX.b/d*1000); $('sfxLen').textContent=(sfxX.b-sfxX.a).toFixed(1)+' s'; sfxDraw(); }
function sfxSet(which,t){ const d=sfxDur(),gap=Math.min(.1,d/4); if(which==='a') sfxX.a=clamp(t,0,sfxX.b-gap); else sfxX.b=clamp(t,sfxX.a+gap,d); sfxSync(); }
function sfxDraw(){ const cv=$('sfxWave'),buf=sfxX.buf; if(!buf||!cv.isConnected) return; const dpr=Math.min(2,devicePixelRatio||1),w=Math.max(10,cv.clientWidth),h=cv.clientHeight||120; if(cv.width!==Math.round(w*dpr)){ cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr); } const g=cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,w,h);
  const d=buf.getChannelData(0),n=d.length,X=t=>t/buf.duration*w; g.fillStyle='#fff'; g.fillRect(0,0,w,h);
  for(let x=0;x<w;x++){ const s=Math.floor(x/w*n),e=Math.floor((x+1)/w*n); let lo=0,hi=0; for(let i=s;i<e;i+=4){ if(d[i]<lo) lo=d[i]; if(d[i]>hi) hi=d[i]; } const t=x/w*buf.duration,inside=t>=sfxX.a&&t<=sfxX.b; g.fillStyle=inside?'#0b6e6e':'#c9c2b4'; g.fillRect(x,h/2-hi*h*.45-1,1,Math.max(2,(hi-lo)*h*.45+2)); }
  g.fillStyle='#2a232055'; g.fillRect(0,0,X(sfxX.a),h); g.fillRect(X(sfxX.b),0,w-X(sfxX.b),h);
  for(const t of [sfxX.a,sfxX.b]){ const x=X(t); g.fillStyle='#e07a00'; g.fillRect(x-2,0,4,h); g.beginPath(); g.arc(x,h/2,9,0,7); g.fill(); g.strokeStyle='#fff'; g.lineWidth=2; g.stroke(); }
  if(sfxX.play){ const x=X(sfxX.play()); g.fillStyle='#c8321e'; g.fillRect(x-1,0,2,h); requestAnimationFrame(sfxDraw); } }
let sfxSrc=null;
function sfxPlay(){ if(!sfxX.buf) return; const c=Sound.audioCtx(); try{ sfxSrc&&sfxSrc.stop(); }catch(_){} const s=c.createBufferSource(),t0=c.currentTime,len=sfxX.b-sfxX.a; s.buffer=sfxX.buf; s.connect(Sound.master(c)); s.start(0,sfxX.a,len); sfxSrc=s; const a=sfxX.a; sfxX.play=()=>{ const t=a+(c.currentTime-t0); if(t>=a+len){ sfxX.play=null; } return Math.min(t,a+len); }; s.onended=()=>{ sfxX.play=null; sfxDraw(); }; sfxDraw(); }
function sfxClose(){ clearInterval(sfxTimer); try{ sfxSrc&&sfxSrc.stop(); }catch(_){} sfxX.play=null; Sound.mic.chunks=null; $('sfxDlg').close(); if(!$('voiceOn').checked||!keepMic()){ Sound.micStop(); micUI(); } }
function sfxTrimmed(){ const buf=sfxX.buf,d=buf.duration; if(sfxX.a<.005&&sfxX.b>d-.005) return sfxX.blob; const sr=buf.sampleRate,s=Math.floor(sfxX.a*sr),e=Math.ceil(sfxX.b*sr),ch=buf.numberOfChannels,out=new Float32Array(e-s);
  for(let k=0;k<ch;k++){ const c=buf.getChannelData(k); for(let i=s;i<e;i++) out[i-s]+=c[i]/ch; } const f=Math.min(out.length>>1,Math.round(sr*.008)); for(let i=0;i<f;i++){ out[i]*=i/f; out[out.length-1-i]*=i/f; } return Sound.wav([out],out.length,sr); }
function swapRef(from,to){ const f=r=>r===from?to:r; project.pads=project.pads.map(f); for(const s of project.scenes){ if(s.pads) s.pads=s.pads.map(f); s.ambience=f(s.ambience); s.music=f(s.music); if(s.take&&s.take.fx) s.take.fx.forEach(x=>x.ref=f(x.ref)); } }
function sfxKeep(){ if(!sfxX.buf) return; const nm=($('sfxName').value||'My sound').trim().slice(0,30),blob=sfxTrimmed(); checkpoint();
  if(sfxX.mode==='new'){ const a=addAsset('audio',blob,nm); a.mine=true; addSound('asset:'+a.id); toast('“'+nm+'” is ready, and its button is on this scene.'); }
  else { const old=project.assets[sfxX.ref.slice(6)]; if(blob===sfxX.blob) old.name=nm; else { const a=addAsset('audio',blob,nm); a.mine=old.mine; a.userSound=old.userSound; swapRef(sfxX.ref,'asset:'+a.id); } toast('Saved. Scenes that use this sound use the new version.'); } // a new asset keeps Undo working
  renderPads(); renderSoundTab(); dirty(); sfxClose(); }
function sfxWire(){ const cv=$('sfxWave'); let drag=null; const tAt=e=>{ const r=cv.getBoundingClientRect(); return clamp((e.clientX-r.left)/r.width,0,1)*sfxDur(); };
  cv.addEventListener('pointerdown',e=>{ if(!sfxX.buf) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); const t=tAt(e); drag=Math.abs(t-sfxX.a)<=Math.abs(t-sfxX.b)?'a':'b'; sfxSet(drag,t); });
  cv.addEventListener('pointermove',e=>{ if(drag) sfxSet(drag,tAt(e)); }); const up=()=>{ if(drag){ drag=null; sfxPlay(); } }; cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
  $('sfxA').oninput=e=>sfxSet('a',e.target.value/1000*sfxDur()); $('sfxB').oninput=e=>sfxSet('b',e.target.value/1000*sfxDur()); $('sfxA').onchange=$('sfxB').onchange=sfxPlay; }

/* ---------- template sheets ---------- */
/* Scanned sheets become scenes. A scene sheet is one scene. Story pages come as a cast page (6 characters, drawn once)
   followed by its stage pages, which are put in story order: Orientation, Complication, What happens next (in the order scanned), Resolution.
   Each stage page places the characters ticked under "Who is in this scene?" (everyone if none are ticked). */
const STAGE_ORDER=['orientation','complication','next','resolution'],STAGE_NAMES={orientation:'Orientation',complication:'Complication',next:'What happens next',resolution:'Resolution'};
async function importSheets(sheets){ checkpoint();
  const blank=project.scenes.length===1&&!project.scenes[0].items.length&&!project.scenes[0].take, added=[], base=blank?0:project.scenes.length;
  const jpg=c=>new Promise(r=>c.toBlob(r,'image/jpeg',.88));
  const cutoutOf=async ch=>{ const a=addAsset('cutout',ch.cut.blob,'Cutout',ch.cut.w,ch.cut.h); await keepSource(a,ch.cut); await loadImg(a); project.cast.push(a.id); return a; };
  const place=(n,list)=>{ const count=list.length; list.forEach(({a,anim},i)=>{ const k=Math.min(320/a.h,Math.min(300,W*.9/count)/a.w,1.6); n.items.push({id:uid(),assetId:a.id,x:W*(i+1)/(count+1),y:H*.6,s:k,r:0,flip:false,anim:anim||null,edge:true}); }); };
  const sceneFrom=async sh=>{ const n=blankScene(base+added.length+1);
    if(sh.bg){ const a=addAsset('backdrop',await jpg(sh.bg),'Sheet '+(base+added.length+1),sh.bg.width,sh.bg.height); await loadImg(a); project.backdrops.push(a.id); n.backdrop={type:'asset',id:a.id}; }
    if(sh.script){ const a=addAsset('script',await jpg(sh.script),sh.kind==='stage'?'What happens':'Script',sh.script.width,sh.script.height); n.script=a.id; }
    if(sh.amb) n.ambience=sh.amb; if(sh.mus) n.music=sh.mus; if(sh.stage) n.stage=sh.stage; return n; };
  // group story pages under the cast page before them
  const groups=[]; let story=null;
  sheets.forEach((sh,i)=>{ sh.__i=i; if(sh.kind==='cast'){ story={cast:sh,pages:[]}; groups.push(story); } else if(sh.kind==='stage'){ if(!story){ story={cast:null,pages:[]}; groups.push(story); } story.pages.push(sh); } else groups.push({single:sh}); });
  /* A story's cast is remembered in the project, so story pages scanned later on their own (one more "What happens next",
     say, through ＋ New scene) still get the story's characters. Scene sheets always bring their own characters. */
  const remembered=()=>{ const c=project.storyCast; if(!c) return null; const out=[]; c.forEach((x,i)=>{ if(x&&project.assets[x.assetId]) out[i]={a:project.assets[x.assetId],anim:x.anim}; }); return out.some(Boolean)?out:null; };
  let noCast=0,reused=0;
  for(const g of groups){
    if(g.single){ const sh=g.single,n=await sceneFrom(sh),list=[]; for(const ch of sh.chars) list.push({a:await cutoutOf(ch),anim:ch.anim}); place(n,list); added.push(n); continue; }
    let cast=[]; if(g.cast){ for(const ch of g.cast.chars) cast[ch.n]={a:await cutoutOf(ch),anim:ch.anim}; project.storyCast=cast.map(x=>x?{assetId:x.a.id,anim:x.anim||null}:null); }
    else if(g.pages.length){ const r=remembered(); if(r){ cast=r; reused+=g.pages.length; } else noCast++; }
    const key=sh=>STAGE_ORDER.indexOf(sh.stage)*1000+sh.__i; // stages in story order; pages of the same stage in the order they were scanned
    for(const sh of g.pages.slice().sort((x,y)=>key(x)-key(y))){ const n=await sceneFrom(sh),who=sh.who&&sh.who.length?sh.who:cast.map((_,i)=>i); place(n,who.map(i=>cast[i]).filter(Boolean)); added.push(n); } }
  if(!added.length){ refreshAll(); dirty(); toast('Characters added to the Cutouts list.'); return; }
  project.scenes=blank?added:project.scenes.concat(added); curId=added[0].id; selId=null; refreshAll(); showCurrentScene(); dirty();
  toast(added.length+(added.length===1?' scene':' scenes')+' added.'+(reused?' The story '+(reused===1?'page uses':'pages use')+' the characters from your cast page.':'')+(noCast?' Some story pages had no cast page (and none was scanned before), so they have no characters. Scan the cast page with them.':''),noCast||reused?6000:undefined); }

/* ---------- wiring ---------- */
function wire(){
  trimWire();
  if(/[?&]debug\b/.test(location.search)) window.__ca={get project(){ return project; },get selId(){ return selId; },get grabs(){ return [...grabs.values()]; },cur,wobbleSim,W,H,MX,MY,VW,VH}; // for automated tests only
  // A long press on a touch screen counts as a right-click, and the browser's menu ("Save image as…") would cover the stage.
  document.addEventListener('contextmenu',e=>{ if(!e.target.closest('input,textarea,[contenteditable]')) e.preventDefault(); });
  document.addEventListener('dragstart',e=>{ if(e.target.tagName==='IMG'||e.target.tagName==='CANVAS') e.preventDefault(); });
  document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{ tab=b.dataset.tab; document.querySelectorAll('.tabs button').forEach(x=>{ x.classList.toggle('on',x===b); x.setAttribute('aria-selected',x===b); }); stopLibPreview(); for(const t of ['cast','back','sound']) $('tab-'+t).hidden=t!==tab; if(tab==='sound') renderLibrary(); });
  Cut.init({toast,
    onCutout:async(blob,w,h,info)=>{ checkpoint(); const n=project.cast.length+1,a=addAsset('cutout',blob,'Cutout '+n,w,h); if(info&&info.opacity<.999) a.opacity=Math.round(info.opacity*100)/100; await keepSource(a,info); await loadImg(a); project.cast.push(a.id); placeCutout(a); renderCast(); updateItemBar(); dirty(); },
    onBackdrop:async(blob,w,h)=>{ checkpoint(); const a=addAsset('backdrop',blob,'Photo '+(project.backdrops.length+1),w,h); await loadImg(a); project.backdrops.push(a.id); cur().backdrop={type:'asset',id:a.id}; renderBack(); dirty(); }});
  Template.init({toast,ask,onAdd:importSheets,hasStoryCast:()=>!!(project.storyCast||[]).some(x=>x&&project.assets[x.assetId])});
  Library.init({drag:dragToStage,backdrops:(grid,redraw,pick)=>{ const g=document.createElement('div'); g.className='grid wideThumbs'; grid.append(g);
      const ph=document.createElement('button'); ph.className='thumb libPhoto'; ph.innerHTML='<span class="big">📷</span><span class="lab">Use a photo or drawing</span>'; ph.onclick=()=>{ $('libDlg').close(); if(pick) pick('photo'); else Cut.open('backdrop'); };
      if(pick) renderBack(g,redraw,pick); g.prepend(ph); // choosing for a new scene: your own backdrops and the plain ones are offered too
      // the backdrops from the example story templates, grouped by story; picking one adds it to this project's backdrops
      let story=null,sg=null;
      for(const bd of Library.storyBackdrops){ if(bd.story!==story){ story=bd.story; const h=document.createElement('h3'); h.className='libStory'; h.textContent=bd.story+' · '+bd.genre; sg=document.createElement('div'); sg.className='grid wideThumbs'; grid.append(h,sg); }
        const mine=()=>project.backdrops.map(id=>project.assets[id]).find(a=>a&&a.libId===bd.id);
        const b=document.createElement('button'); b.className='thumb'+(!pick&&mine()?' added':''); b.title=bd.name; const im=new Image(); im.alt=''; im.loading='lazy'; im.src=bd.thumb; const l=document.createElement('span'); l.className='lab'; l.textContent=bd.name; b.append(im,l);
        const get=async()=>{ let a=Object.values(project.assets).find(x=>x.libId===bd.id&&x.kind==='backdrop');
          if(!a){ try{ const q=await fetch(bd.file); if(!q.ok) throw 0; a=addAsset('backdrop',await q.blob(),bd.name,W,H); a.libId=bd.id; await loadImg(a); }catch(_){ toast('Could not load that backdrop. Check the internet connection.'); return null; } }
          if(!project.backdrops.includes(a.id)) project.backdrops.push(a.id); return {type:'asset',id:a.id}; };
        if(pick) b.onclick=async()=>{ const d=await get(); if(d) pick(d); };
        else { // like the character library: tap to add it to your backdrops (✓), tap again to take it out; then drag it from the Backdrop tab onto the stage
          b.title='Tap to add it to your backdrops (tap again to take it out)'; b.setAttribute('aria-pressed',!!mine());
          b.onclick=async()=>{ if(b.dataset.busy) return; b.dataset.busy=1; try{ const a=mine();
              if(a){ if(project.scenes.some(s=>s.backdrop.type==='asset'&&s.backdrop.id===a.id)) toast(bd.name+' is used in a scene, so it stays in your backdrops.',3500);
                else { checkpoint(); project.backdrops=project.backdrops.filter(id=>id!==a.id); renderBack(); dirty(); } }
              else { b.classList.add('added'); checkpoint(); if(!await get()){ undoStack.pop(); undoBtns(); } renderBack(); dirty(); }
              b.classList.toggle('added',!!mine()); b.setAttribute('aria-pressed',!!mine()); } finally{ delete b.dataset.busy; } }; }
        sg.append(b); } },
    // The library fills "my cutouts": tap a character to add it (✓), tap again to take it back out. Then drag it onto the stage.
    isAdded:it=>project.cast.some(id=>{ const a=project.assets[id]; return a&&a.libId===it.id; }),
    onToggle:async item=>{ const have=project.cast.map(id=>project.assets[id]).find(a=>a&&a.libId===item.id);
      if(have){ if(project.scenes.some(s=>s.items.some(i=>i.assetId===have.id))){ toast(item.name+' is in a scene, so it stays in your cutouts. Take it off the stage first.',3500); return true; }
        checkpoint(); project.cast=project.cast.filter(id=>id!==have.id); renderCast(); dirty(); return false; }
      checkpoint(); let a=Object.values(project.assets).find(x=>x.libId===item.id&&x.kind==='cutout');
      if(!a){ const c=await Library.toCutout(item); a=addAsset('cutout',c.blob,item.name,c.w,c.h); a.libId=item.id; await loadImg(a); }
      a.anim=item.anim||(item.alive?'sway':null); if(item.scenery) a.scenery=true;
      if(!project.cast.includes(a.id)) project.cast.push(a.id); renderCast(); dirty(); return true; }});
  bdInit(); $('addLibrary').onclick=()=>Library.open(); $('addBackLib').onclick=()=>Library.open('Backdrops');
  /* The app always fills the window: pinches and double-taps never zoom the page (iPad Safari ignores the viewport's
   user-scalable=no, so its own gesture events are stopped too). Pinching a cutout on the stage still resizes the cutout.
   Double-tap zoom is turned off in the CSS (touch-action), which keeps quick double taps on buttons working.
   For bigger buttons there's 'Big buttons' in the menu. */
  for(const ev of ['gesturestart','gesturechange','gestureend']) document.addEventListener(ev,e=>e.preventDefault(),{passive:false});
  document.addEventListener('touchmove',e=>{ if(e.touches.length>1) e.preventDefault(); },{passive:false});
  window.addEventListener('wheel',e=>{ if(e.ctrlKey) e.preventDefault(); },{passive:false}); // trackpad pinch on laptops
  const pref=(k,v)=>{ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(_){ return null; } };
  /* background noise removal: a setting on this iPad; the noise sample belongs to the project (it's the room it was recorded in) */
  Sound.setDenoise(pref('ca-denoise')!=='0'); /* on unless switched off: every recording now brings its own noise sample */ $('denoiseToggle').checked=Sound.denoise; $('denoiseToggle').onchange=e=>{ pref('ca-denoise',e.target.checked?'1':'0'); Sound.setDenoise(e.target.checked); };
  $('noiseRec').onclick=recordNoise; $('noiseClear').onclick=()=>{ delete project.noise; Sound.setNoise(null); noiseInfo(); dirty(); };
  Sound.setGate(pref('ca-gate')!=='0'); $('gateToggle').checked=Sound.gate; $('gateToggle').onchange=e=>{ pref('ca-gate',e.target.checked?'1':'0'); Sound.setGate(e.target.checked); };
  Sound.setAec(pref('ca-aec')==='1'); $('aecToggle').checked=Sound.aec;
  $('aecToggle').onchange=async e=>{ pref('ca-aec',e.target.checked?'1':''); Sound.setAec(e.target.checked); if(Sound.mic.stream){ Sound.micStop(); await micOn(); } };
  const fillOut=async()=>{ if(!Sound.canPickOutput||!navigator.mediaDevices?.enumerateDevices) return; const ds=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId!=='communications'),s=$('outSel'); s.innerHTML=''; ds.forEach((d,i)=>{ const o=document.createElement('option'); o.value=d.deviceId==='default'?'':d.deviceId; o.textContent=d.deviceId==='default'?'Computer default':(d.label||'Speaker '+(i+1)); s.append(o); }); s.value=pref('ca-out')||''; if(s.selectedIndex<0) s.value=''; $('outWrap').hidden=ds.length<2; };
  if(pref('ca-out')) Sound.setSink(pref('ca-out'));
  $('outSel').onchange=e=>{ pref('ca-out',e.target.value); Sound.setSink(e.target.value); Sound.testTone(); };
  $('testSound').onclick=()=>{ quietFor(1.2); setTimeout(()=>Sound.testTone(),60); };
  $('micIdle').checked=keepMic(); $('micIdle').onchange=e=>{ pref('ca-micidle',e.target.checked?'1':'0'); if(e.target.checked) micOn(); else { Sound.micStop(); micUI(); } };
  $('menuBtn').addEventListener('click',fillOut);
  const setLib=v=>{ $('sfxLibWrap').hidden=!v; $('libToggle').checked=v; try{ localStorage.setItem('ca-sfxlib',v?'1':''); }catch(_){} if(!v) stopLibPreview(); };
  try{ setLib(localStorage.getItem('ca-sfxlib')==='1'); }catch(_){ setLib(false); } $('libToggle').onchange=e=>setLib(e.target.checked);
  $('audioBtn').onclick=$('stageAudio').onclick=()=>{ noiseInfo(); $('audioDlg').showModal(); }; $('audioClose').onclick=()=>$('audioDlg').close();
  /* Phones work on their side. Where the browser allows it (Android, and Home Screen apps there), lock the screen sideways;
     iPhones can't be locked by a web page, so a full-screen "Turn your phone sideways" message covers the app when upright. */
  { const phone=()=>Math.min(screen.width,screen.height)<500, o=screen.orientation, canLock=!!(o&&o.lock)&&!/iPhone|iPad|iPod/.test(navigator.userAgent);
    const lock=()=>{ if(phone()&&canLock) o.lock('landscape').catch(()=>{}); };
    lock(); document.addEventListener('pointerdown',function once(){ document.removeEventListener('pointerdown',once,true); lock(); },true);
    $('turnLock').hidden=!canLock;
    $('turnLock').onclick=async()=>{ try{ if(!document.fullscreenElement&&document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({navigationUI:'hide'}); await o.lock('landscape'); }catch(_){ toast('Turn the phone yourself, and it will follow.',3000); } }; }
  const fs=document.documentElement; if(!fs.requestFullscreen) $('fsBtn').hidden=true; $('fsBtn').onclick=()=>{ $('menuDlg').close(); document.fullscreenElement?document.exitFullscreen():fs.requestFullscreen().catch(()=>{}); };
  $('addDrawing').onclick=()=>Cut.open('cutout'); $('addBackdrop').onclick=()=>Cut.open('backdrop'); $('addWords').onclick=addWords;
  $('backColor').oninput=e=>{ cur().backdrop={type:'color',color:e.target.value}; renderBack(); dirty(); }; $('backColor').onchange=()=>{};
  $('ambSel').onchange=e=>{ checkpoint(); stopPrev(); cur().ambience=e.target.value||null; dirty(); }; $('musSel').onchange=e=>{ checkpoint(); stopPrev(); cur().music=e.target.value||null; dirty(); };
  let prevStop=null,prevBtn=null; let prevRel=null; const stopPrev=()=>{ if(prevStop){ prevStop(); prevStop=null; prevBtn.textContent='▶'; } if(prevRel){ prevRel(); prevRel=null; } }; stopPreview=stopPrev;
  const prev=(btn,get,key)=>btn.onclick=async()=>{ if(prevBtn===btn&&prevStop){ stopPrev(); return; } stopPrev(); const r=get(); if(!r) return; const c=Sound.audioCtx(),b=await Sound.buffer(r,project.assets),fake={ambience:key==='ambience'?r:null,music:key==='music'?r:null}; prevRel=quiet(); prevStop=Sound.schedule(c,Sound.master(c),fake,c.currentTime+.02,x=>x===r?b:null,project.mix,{dur:Infinity}); prevBtn=btn; btn.textContent='■'; };
  prev($('ambPrev'),()=>$('ambSel').value,'ambience'); prev($('musPrev'),()=>$('musSel').value,'music');
  $('recSfx').onclick=sfxOpen; $('sfxRecGo').onclick=()=>$('sfxRecGo').classList.contains('going')?sfxStop():sfxStart(); $('sfxAgain').onclick=()=>{ sfxX.buf=null; sfxState('idle'); }; sfxWire(); $('sfxPlay').onclick=sfxPlay; $('sfxKeep').onclick=sfxKeep; $('sfxCancel').onclick=sfxClose; $('sfxDlg').addEventListener('cancel',e=>{ e.preventDefault(); sfxClose(); });
  $('uploadSound').onclick=()=>$('soundInput').click();
  $('soundInput').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return; const nm=f.name.replace(/\.[^.]+$/,''); const a=addAsset('audio',f.slice(0,f.size,f.type||'audio/mpeg'),nm); a.userSound=true; try{ await Sound.buffer('asset:'+a.id,project.assets); }catch(_){ delete project.assets[a.id]; toast("That sound file couldn't be opened."); return; } const c=await ask('Use “'+nm+'” as…','',[['Background sound','amb'],['Music','mus'],['Sound effect button','pad']]); if(!c) return; checkpoint(); const ref='asset:'+a.id; if(c==='amb') cur().ambience=ref; if(c==='mus') cur().music=ref; if(c==='pad'){ a.mine=true; project.pads.push(ref); } renderSoundTab(); dirty(); };

  $('micEnable').onclick=micOn;
  $('voiceOn').onchange=e=>{ if(e.target.checked) micOn(); else { Sound.micStop(); micUI(); } };
  $('micSel').onchange=async e=>{ micPref(e.target.value); Sound.micStop(); await micOn(); };
  $('sfxMicSel').onchange=async e=>{ if($('sfxRecGo').classList.contains('going')) return; micPref(e.target.value); Sound.micStop(); try{ await Sound.micStart(e.target.value); }catch(_){ $('sfxMsg').textContent="That microphone couldn't be opened."; } micUI(); await micList(); };
  if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange',()=>{ if(mode==='setup') micList(); });
  document.addEventListener('visibilitychange',()=>{ if(mode!=='setup') return; if(document.hidden){ if(Sound.mic.stream){ Sound.micStop(); micUI.resume=true; } } else if(micUI.resume){ micUI.resume=false; if(keepMic()) micOn(); } }); // don't hold the mic while the tab is hidden
  window.addEventListener('pointerdown',()=>Sound.audioCtx(),{once:true});
  $('recBtn').onclick=()=>startRecording(false); $('stopBtn').onclick=()=>{ mode==='play'?stopPlay():mode==='count'?askCancelCount():stopRecording(); }; $('countdown').onclick=askCancelCount; $('nextSceneBtn').onclick=nextScene;
  $('playBtn').onclick=()=>play([cur()],true); $('playAllBtn').onclick=()=>{ stopPlay(); play(project.scenes); };
  $('projName').oninput=e=>{ project.name=e.target.value; dirty(); };
  $('itFlip').onclick=flip;
  $('itLink').onclick=linkStart;
  $('itEdge').onclick=()=>{ const it=sel(); if(!it) return; checkpoint(); it.edge=!it.edge; updateItemBar(); dirty(); };
  $('itLight').onclick=()=>{ const it=sel(); if(!it) return; checkpoint(); it.light=!it.light; updateItemBar(); dirty(); toast(it.light?(cur().tod>.5?'Light: it glows and lights up the dark around it.':'Light: it glows in the dark. Slide ☀️ down towards 🌙 to see it.'):'Not a light any more.',2600); };
  $('shadowScene').onclick=()=>{ if(mode!=='setup') return; checkpoint(); const s=cur(); if(s.shadow) delete s.shadow; else s.shadow=true; refreshAll(); dirty(); };
  sliderWire();
  $('itFixed').onclick=()=>{ const it=sel(); if(!it) return; checkpoint(); it.fixed=!it.fixed; updateItemBar(); dirty(); toast(it.fixed?'Pinned: it stays put while recording, and taps go through it.':'Not pinned: you can drag it while recording.',2400); };
  $('itLoop').onclick=()=>{ const it=sel(); if(!it) return; if(it.loop){ checkpoint(); it.loop.on=!it.loop.on; updateItemBar(); dirty(); } else teachStart(); };
  $('itLoopRedo').onclick=teachStart;
  document.querySelectorAll('[data-anim]').forEach(b=>b.onclick=()=>{ const it=sel(); if(!it) return; checkpoint(); const v=b.dataset.anim; it.anim=it.anim===v?null:v; updateItemBar(); dirty(); toast(it.anim?b.getAttribute('aria-label'):'No animation',1000); });
  const reorder=d=>{ const s=cur(),i=s.items.findIndex(x=>x.id===selId); if(i<0) return; const j=clamp(i+d,0,s.items.length-1); if(i===j) return; checkpoint(); const [m]=s.items.splice(i,1); s.items.splice(j,0,m); dirty(); };
  $('itFwd').onclick=()=>reorder(1); $('itBack').onclick=()=>reorder(-1);
  $('itDup').onclick=()=>{ const it=sel(); if(!it) return; checkpoint(); const n={...it,id:uid(),x:it.x+40,y:it.y+30}; cur().items.push(n); selId=n.id; dirty(); };
  const removeSel=async()=>{ const it=sel(); if(!it) return;
    if(cur().take){ const nm=(project.assets[it.assetId]||{}).name||'this cutout'; // after recording, removing takes it out of the whole recording
      const v=await ask('Remove '+nm+' from the whole recording?','It disappears from this scene from start to finish, in Preview and the video. To have it leave partway through instead, tap ＋ Add to it and drag it off the stage at the right moment. Undo brings it back.',[['Cancel',null],['Remove','y','danger']]); if(!v||sel()!==it) return; }
    checkpoint(); const s=cur(); unstickFrom(s,[it.id]); s.items=s.items.filter(x=>x.id!==it.id); if(s.take) delete s.take.tracks[it.id]; selId=null; updateItemBar(); refreshHint(); dirty(); };
  $('itDel').onclick=removeSel;
  $('undoBtn').onclick=undo; $('redoBtn').onclick=redo;
  document.querySelector('.railUndo').onclick=undo; document.querySelector('.railRedo').onclick=redo;
  document.querySelectorAll('#rail [data-open]').forEach(x=>x.onclick=()=>drawer(x.dataset.open));
  $('scrim').onpointerdown=e=>{ e.preventDefault(); drawer(null); }; document.querySelectorAll('.drawerX').forEach(x=>x.onclick=()=>drawer(null));
  /* phone menu: the project and video buttons, moved off the right-hand column */
  const fromMenu=f=>()=>{ $('menuDlg').close(); f(); };
  $('mExport').onclick=fromMenu(()=>$('exportBtn').click()); $('mProj').onclick=fromMenu(()=>$('projBtn').click()); $('mSave').onclick=fromMenu(()=>$('saveBtn').click());
  $('mNew').onclick=fromMenu(async()=>{ if(mode!=='setup') return; await newStoredProject(); });
  $('newBtn').onclick=async()=>{ $('projDlg').close(); if(await newStoredProject()) startPick=false; else showProjects(); };
  $('projBtn').onclick=()=>{ if(mode==='setup') showProjects(); }; $('menuProj').onclick=()=>{ $('menuDlg').close(); showProjects(); }; $('projClose').onclick=()=>$('projDlg').close();
  $('saveBtn').onclick=saveProject; $('openBtn').onclick=()=>$('openInput').click(); /* the list stays open until a backup has actually opened */ $('openInput').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) openProject(f); };
  $('scriptView').onclick=()=>$('scriptView').hidden=true; $('tplBtn').onclick=()=>{ $('menuDlg').close(); Template.open(); }; $('menuBtn').onclick=()=>{ $('menuVer').textContent='Cutout Animator '+$('ver').textContent; $('menuDlg').showModal(); }; $('menuClose').onclick=()=>$('menuDlg').close(); $('helpBtn').onclick=()=>{ $('menuDlg').close(); $('helpDlg').showModal(); }; $('helpClose').onclick=()=>$('helpDlg').close();
  $('exportBtn').onclick=async()=>{ const ss=project.scenes.filter(inVideo); if(!ss.length){ toast('Record a scene first.'); return; } if(!await needName('make the video')) return; const skipped=project.scenes.length-ss.length; $('expInfo').textContent=`${ss.length} scene${ss.length>1?'s':''}, ${fmt(ss.reduce((a,s)=>a+clipOf(s).len,0))} long.`+(skipped?` ${skipped} scene${skipped>1?'s have':' has'} no recording (or one too short to see) and will be skipped.`:''); $('expKindWrap').hidden=ss.length<2;
    { const fast=typeof VideoEncoder!=='undefined'&&typeof AudioEncoder!=='undefined',len=ss.reduce((a,s)=>a+clipOf(s).len,0),crios=/CriOS/.test(navigator.userAgent); $('expSlow').hidden=fast;
      $('expSlow').textContent=`⏱ This browser has to record the video while it plays, so making it takes about as long as the story (${fmt(len)}), and the screen must stay on this page.`+(APPLE_TOUCH?(crios?' Safari on this iPad makes videos much faster: use 💾 Backup project here, then open the site in Safari and use 📁 My projects › Open a backup file.':' Updating the iPad makes video-making much faster.'):' Chrome, Edge or Safari make videos much faster.'); }
    renderQual(ss.reduce((a,s)=>a+clipOf(s).len,0)); document.querySelector('input[name=expKind][value=all]').checked=true; $('expSetup').hidden=false; $('expRun').hidden=true; $('expDone').hidden=true; $('exportDlg').showModal(); expRel=quiet(); };
  $('exportDlg').addEventListener('close',()=>{ if(expRel){ expRel(); expRel=null; } });
  $('expCancelRun').onclick=()=>{ expCancel=true; $('expCancelRun').disabled=true; $('expStatus').textContent='Stopping…'; }; $('exportDlg').addEventListener('cancel',e=>{ if(!$('expRun').hidden) e.preventDefault(); else if(!$('expDone').hidden&&!expHandled){ e.preventDefault(); $('expClose').click(); } }); $('expZip').onclick=()=>{ downloadZip(); markDone($('expZip'),'✓','Downloaded','Look in your Downloads'); };
  $('expDl').addEventListener('click',()=>markDone($('expDl'),'✓','Downloaded','Look in your Downloads'));
  $('expSend').onclick=()=>openSend('video'); $('sendClose').onclick=()=>$('sendDlg').close(); $('sendForm').onsubmit=sendGo; $('sendOther').onclick=()=>sendShow('connect');
  const sendConnect=async text=>{ $('sendConnectMsg').hidden=true; busy('Connecting to your teacher…','',null); const r=await Inbox.connect(text); hideUpdating();
    if(!r.ok){ $('sendConnectMsg').textContent=r.why; $('sendConnectMsg').hidden=false; return; } toast('Connected to '+r.name,2500); openSend(); };
  $('sendPasteForm').onsubmit=e=>{ e.preventDefault(); const t=$('sendPaste').value; if(!t.trim()) return; $('sendPaste').value=''; sendConnect(t); };
  $('sendQr').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return; busy('Reading the QR code…','',null); let t=null; try{ t=await Inbox.qrFromPhoto(f); }catch(_){} hideUpdating();
    if(!t){ $('sendConnectMsg').textContent=navigator.onLine?"Couldn't find a QR code in that photo. Hold the iPad closer so the code fills most of the picture, and try again.":'Reading QR codes needs the internet the first time. Connect to the Wi-Fi and try again.'; $('sendConnectMsg').hidden=false; return; } sendConnect(t); };
  $('expCancel').onclick=()=>{ $('expVideo').pause(); $('exportDlg').close(); };
  $('expClose').onclick=async()=>{ if(!expHandled){ const v=await ask("Your video isn't saved anywhere yet","If you close now, you'll need to make it again. Send it to your teacher or save it first.",[['Close anyway','close','danger'],['Go back','back','primary']]); if(v!=='close') return; } $('expVideo').pause(); $('exportDlg').close(); }; $('expGo').onclick=runExport;
  window.addEventListener('keydown',e=>{
    const tag=e.target.tagName; if(tag==='INPUT'&&e.target.type!=='range'&&e.target.type!=='checkbox'||tag==='SELECT'||document.querySelector('dialog[open]')) return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){ e.preventDefault(); e.shiftKey?redo():undo(); return; } if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); return; } if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){ e.preventDefault(); saveProject(); return; } if(e.ctrlKey||e.metaKey) return;
    if(e.key==='Escape'&&document.body.dataset.drawer&&mode==='setup'){ drawer(null); return; }
    if(e.key==='Escape'&&linkPick){ linkCancel(); return; }
    if(e.key==='Escape'){ if(mode==='count') askCancelCount(); if(mode==='rec') stopRecording(); if(mode==='play') stopPlay(); return; }
    if(e.key===' '&&mode==='play'&&!$('trimBar').hidden&&tag!=='BUTTON'){ e.preventDefault(); $('trimPlay').click(); return; }
    if(mode==='setup'&&(e.key==='r'||e.key==='R')){ startRecording(false); return; }
    if(/^[1-9]$/.test(e.key)&&(mode==='rec'||mode==='setup')){ const r=scenePads()[+e.key-1]; if(r) hitPad(r); return; }
    if(mode!=='setup'&&mode!=='rec') return;
    if(e.key==='Tab'&&document.activeElement===cv){ const it=cur().items.filter(x=>mode!=='rec'||!x.fixed); if(it.length){ e.preventDefault(); const i=it.findIndex(x=>x.id===selId); selId=it[(i+(e.shiftKey?-1:1)+it.length)%it.length].id; updateItemBar(); } return; }
    const it=sel(); if(!it) return; const st=e.shiftKey?40:10; let done=true; const once=()=>{ if(mode==='setup'&&!e.repeat) checkpoint(); return target(it); };
    const nudge=(dx,dy)=>{ const q=once(),[cx,cy]=centreW(it,q); placeCentre(it,q,cx+dx,cy+dy); };
    if(e.key==='f'||e.key==='F'){ flip(); e.preventDefault(); return; }
    if(e.key==='Delete'||e.key==='Backspace'){ if(mode==='setup') removeSel(); e.preventDefault(); return; }
    keepKids(it,()=>{ switch(e.key){ case 'ArrowLeft': nudge(-st,0); break; case 'ArrowRight': nudge(st,0); break; case 'ArrowUp': nudge(0,-st); break; case 'ArrowDown': nudge(0,st); break; case '[': once().s*=.94; break; case ']': once().s*=1.06; break; case ',': once().r-=.08; break; case '.': once().r+=.08; break; case 'f': case 'F': flip(); break; case 'Delete': case 'Backspace': if(mode==='setup') removeSel(); break; default: done=false; }
    if(done){ const p=mode==='rec'?live.get(it.id):it; if(p) clampFor(it,p); } });
    if(done){ e.preventDefault(); dirtyIf(); }
  });
  window.addEventListener('beforeunload',()=>{ clearTimeout(saveT); });
}

/* ---------- start ---------- */
(async()=>{
  project=newProject(); curId=project.scenes[0].id; wire(); resize(); refreshAll(); rafId=requestAnimationFrame(tick); micInit();
  /* The microphone stopped sending sound (see audio.js): it has been let go of so the speakers keep working. Say so, and
     offer to turn it on again (the 🎤 button shows). Mid-recording, the take keeps what was heard so far. */
  Sound.onMicLost=why=>{ if(mode!=='rec') micOK=false; micUI(why==='ended'?"The microphone was switched off or taken by another app.":"The microphone stopped working."); $('micEnable').hidden=false; toast('🎤 The microphone stopped working, so it has been turned off. The speakers still work. Tap 🎤 Turn on microphone to try again.',6000); };
  Sound.onReset=()=>{ micUI(); toast('🔊 Sound had stopped, so it has been restarted.',3500); };
  window.CutoutApp={get project(){ return project; },get mode(){ return mode; },get playing(){ return playing&&{id:playing.scene.id,t:playing.t,ended:playing.ended}; },get queue(){ return playQueue.length; },poseAt,mats:(s,f,t,a)=>sceneMats(s,f,t,a),selName:()=>sel()&&nameOf(sel()),select:i=>{ selId=cur().items[i].id; updateItemBar(); },livePose:id=>{ const p=live.get(id); return p&&{x:Math.round(p.x),y:Math.round(p.y)}; }};
  /* On opening: shared iPads have several children's projects, so show the list to pick from (or start a new one). */
  try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(_){} // ask the browser not to clear projects when space is short
  await migrateOld(); project.pid=newPid(); const list=await listProjects(); list.forEach(m=>stored.add(m.pid));
  /* After an automatic update the page reloads straight back into the project that was open. Otherwise it opens on
     My projects: start a new project, open one, or open a backup file. */
  let resume=null; try{ resume=sessionStorage.getItem('ca-resume'); sessionStorage.removeItem('ca-resume'); }catch(_){}
  if(!(resume&&stored.has(resume)&&await openStored(resume))) showProjects(true);
  watchUpdates();
  // keep a copy of the whole app on this device, so it opens and works with no internet (after one visit online)
  if('serviceWorker' in navigator&&location.protocol!=='file:') navigator.serviceWorker.register('sw.js').catch(e=>console.warn('offline copy',e));
  followOfflineCopy();
})();
})();
