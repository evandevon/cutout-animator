/* Sending finished work to the teacher's Classroom Inbox (github.com/evandevon/classroom_inbox).
   Cutout Animator lives on the same website as Classroom Inbox, PagePal and Word Helper, so in Safari an iPad that has
   joined a class with a class QR code is already connected: the connection is kept in localStorage['pagepal.settings'].
   A Home Screen copy keeps its own storage, so it connects once here, from a photo of the class QR code or a pasted link.
   Work is sent as a File drop (tool 'file-drop'): it lands in the teacher's Drive in Classroom Inbox › File drops, and the
   inbox checks every file itself. Every request is a JSON body with no Content-Type, so the browser skips the CORS
   pre-flight that Apps Script can't answer. Keep this in step with classroom_inbox/js/classes.js, inbox.js and links.js. */
(function(){
  const KEY='pagepal.settings';
  const isUrl=u=>/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(String(u||''));
  const isScope=s=>/^(all|group:.{0,60}|class:c[0-9a-f]{8})$/.test(String(s||''));
  const isClass=c=>!!(c&&/^c[0-9a-f]{8}$/.test(String(c.id))&&typeof c.name==='string'&&c.name);
  const read=()=>{ try{ const s=JSON.parse(localStorage.getItem(KEY)); return s&&typeof s==='object'&&!Array.isArray(s)?s:{}; }catch(_){ return {}; } };
  const write=ch=>{ try{ localStorage.setItem(KEY,JSON.stringify({...read(),...ch})); return true; }catch(_){ return false; } };
  const mKey=m=>m.url+'\n'+m.scope, cKey=c=>c.url+'\n'+c.id;
  function tidy(m){ if(!m||!isUrl(m.url)||typeof m.secret!=='string'||!m.secret||!isScope(m.scope)) return null;
    return {url:m.url,secret:m.secret,scope:m.scope,label:String(m.label||'My class').slice(0,90),
      classes:(Array.isArray(m.classes)?m.classes:[]).filter(isClass).slice(0,200).map(c=>({id:String(c.id),name:String(c.name).slice(0,100)})),
      checked:Number(m.checked)||0,...(m.stale?{stale:true}:{})}; }
  function memberships(s=read()){ const out=[]; for(const m of Array.isArray(s.memberships)?s.memberships:[]){ const t=tidy(m); if(t&&!out.some(x=>mKey(x)===mKey(t))) out.push(t); } return out; }
  function classes(s=read()){ const out=[]; for(const m of memberships(s)){ if(m.stale) continue; for(const c of m.classes){ const k={url:m.url,secret:m.secret,id:c.id,name:c.name}; if(!out.some(x=>cKey(x)===cKey(k))) out.push(k); } } return out; }
  async function post(url,body){ if(!isUrl(url)) return {ok:false,error:'bad-request'}; let r;
    try{ r=await fetch(url,{method:'POST',body:JSON.stringify(body),credentials:'omit',referrerPolicy:'no-referrer'}); }catch(_){ return {ok:false,error:'network'}; }
    try{ const d=await r.json(); return d&&typeof d==='object'?d:{ok:false,error:'bad-reply'}; }catch(_){ return {ok:false,error:'bad-reply'}; } }
  /* Ask each inbox for its current classes (the teacher may have added or renamed some), at most once a minute. */
  async function refresh(force){ const s=read(),list=memberships(s),now=Date.now(),due=list.filter(m=>!m.stale&&(force||now-m.checked>60000)); if(!due.length) return;
    const rs=await Promise.all(due.map(m=>post(m.url,{action:'classes',secret:m.secret,scope:m.scope}).catch(()=>null))); let changed=false;
    const out=list.map(m=>{ const i=due.indexOf(m); if(i<0) return m; const r=rs[i];
      if(r&&r.ok&&Array.isArray(r.classes)){ changed=true; return tidy({...m,classes:r.classes,label:r.label||m.label,checked:now,stale:false}); }
      if(r&&r.error==='wrong-code'){ changed=true; return {...m,stale:true}; } return m; });
    if(changed) write({memberships:out}); }
  function deviceId(){ const s=read(); if(typeof s.deviceId==='string'&&/^[\w-]{8,64}$/.test(s.deviceId)) return s.deviceId;
    const id='ipad-'+(crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)); write({deviceId:id}); return id; }
  // class links: …/classroom_inbox/join/?teacher=CODE, CODE = base64url JSON {n, u, j, x} (or older {n, u, k})
  function decode(code){ try{ const b=String(code).replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((String(code).length+3)%4),bin=atob(b),o=JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
      if(!o||!isUrl(o.u)) return null; const name=String(o.n||'my teacher').slice(0,80); if(o.j) return {name,url:String(o.u),join:String(o.j),expires:Number(o.x)||0}; if(o.k) return {name,url:String(o.u),secret:String(o.k)}; return null; }catch(_){ return null; } }
  function codeFrom(text){ const raw=String(text||'').trim(); for(const m of raw.match(/https?:\/\/[^\s<>"']+/gi)||[]){ try{ const c=new URL(m.replace(/[).,;!?]+$/,'')).searchParams.get('teacher'); if(c) return c; }catch(_){} } return /^[\w-]{20,}$/.test(raw)?raw:null; }
  /* Connect this device with a class link or the text of a class QR code. → {ok, name} or {ok:false, why} */
  async function connect(text){ const code=codeFrom(text),t=code?decode(code):null;
    if(!t) return {ok:false,why:"That isn't a class QR code or link. Use one from your teacher's Classroom Inbox sheet."};
    if(t.secret){ if(!saveMembership({url:t.url,secret:t.secret,scope:'all',label:t.name,classes:[]})) return {ok:false,why:noSave}; await refresh(true); return {ok:true,name:t.name}; }
    if(t.expires&&Date.now()>t.expires) return {ok:false,why:'That class QR code has expired. Ask your teacher for a new one.'};
    const r=await post(t.url,{action:'join',join:t.join});
    if(!r.ok||!r.key||!r.scope) return {ok:false,why:r.error==='expired-join'?'That class QR code has expired. Ask your teacher for a new one.':why(r.ok?'bad-reply':r.error)};
    if(!saveMembership({url:t.url,secret:String(r.key),scope:String(r.scope),label:String(r.label||t.name),classes:Array.isArray(r.classes)?r.classes:[]})) return {ok:false,why:noSave};
    return {ok:true,name:String(r.label||t.name)}; }
  const noSave="This iPad won't let the page save the connection. If Private Browsing is on, turn it off and try again.";
  function saveMembership(m){ const t=tidy({...m,checked:Date.now(),stale:false}); if(!t) return false; const s=read();
    const list=memberships(s).map(x=>x.url===t.url?{...x,secret:t.secret,stale:undefined}:x).map(tidy); const i=list.findIndex(x=>mKey(x)===mKey(t)); if(i>=0) list[i]=t; else list.push(t);
    const only=t.classes.length===1?cKey({url:t.url,id:t.classes[0].id}):s.lastClass||''; return write({memberships:list,lastClass:only}); }
  /* What the teacher's inbox takes: {ok, info:{kinds:{video:{mb}, project:{mb}, …}}} */
  async function dropInfo(c){ const r=await post(c.url,{action:'drop-info',secret:c.secret}); return r.ok&&r.kinds?{ok:true,info:r}:{ok:false,error:r.error||'bad-reply'}; }
  const b64=blob=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result).replace(/^data:[^,]*,/,'')); r.onerror=()=>rej(r.error); r.readAsDataURL(blob); });
  async function send(c,student,name,blob){ const r=await post(c.url,{action:'submit',tool:'file-drop',secret:c.secret,student,classId:c.id,className:c.name,
      file:{name,base64:await b64(blob)},device:deviceId(),sentAt:new Date().toISOString(),from:'cutout-animator'});
    if(r.error==='wrong-code'){ const s=read(); write({memberships:(s.memberships||[]).map(m=>m&&m.url===c.url?{...m,stale:true}:m)}); } return r; }
  const WHY={'wrong-code':"Your teacher's class QR code has changed. Connect again with the new one.",'expired-join':'That class QR code has expired. Ask your teacher for a new one.',
    busy:"Your teacher's inbox is very busy right now. Wait a minute and try again.",'too-big':'That was too big to send. Make the video again at a smaller size.',
    network:"Couldn't reach your teacher's inbox. Check the Wi-Fi and try again.",'bad-reply':"Your teacher's inbox didn't answer properly. Tell your teacher.",
    'bad-request':"Your teacher's Classroom Inbox needs a quick update before it can take videos. Tell your teacher.",server:"Your teacher's inbox had a problem. Tell your teacher.",
    paused:"Your teacher's inbox is turned off right now. Tell your teacher.",'code-full':'That class QR code has been used by as many iPads as it allows. Ask your teacher for a new one.',
    limit:"Your teacher's inbox has reached today's limit. Try again tomorrow, or tell your teacher.",'no-class':"That class isn't in your teacher's inbox any more. Choose your class again."};
  const why=e=>WHY[e]||WHY.server;
  /* A photo of a class QR code → its text. The QR reader comes from Classroom Inbox (same website), loaded only when needed. */
  let jsQR=null; const loadQR=()=>window.jsQR?Promise.resolve(window.jsQR):(jsQR=jsQR||new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='/classroom_inbox/lib/jsQR.js'; s.onload=()=>res(window.jsQR); s.onerror=()=>{ jsQR=null; rej(new Error('qr')); }; document.head.append(s); }));
  async function qrFromPhoto(file){ const url=URL.createObjectURL(file); try{ const img=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=url; });
      const cv=L=>{ const k=Math.min(1,L/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas'); c.width=Math.max(1,Math.round(img.naturalWidth*k)); c.height=Math.max(1,Math.round(img.naturalHeight*k)); c.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,c.width,c.height); return c; };
      if('BarcodeDetector' in window){ try{ const f=await new window.BarcodeDetector({formats:['qr_code']}).detect(cv(2000)); if(f.length) return f[0].rawValue; }catch(_){} }
      const rd=await loadQR(); for(const L of [1600,1000,2400]){ const c=cv(L),d=c.getContext('2d').getImageData(0,0,c.width,c.height),q=rd(d.data,d.width,d.height,{inversionAttempts:'attemptBoth'}); if(q&&q.data) return q.data; } return null; }
    finally{ URL.revokeObjectURL(url); } }
  window.Inbox={classes,refresh,connect,dropInfo,send,why,qrFromPhoto,cKey,lastClass:()=>read().lastClass||'',setLastClass:k=>write({lastClass:k}),connected:()=>memberships().some(m=>!m.stale)};
})();
