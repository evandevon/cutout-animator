'use strict';
/* Take or choose a photo, then cut the drawing out. Paper removal is the Classroom Aquarium
   method (seed dark/coloured pixels, grow, flood the paper in from the edges, tidy up), with
   additions for puppets: lighting is normalised to the paper's own brightness, white areas
   enclosed by the drawing can be kept, and small specks are dropped. */
const Cut = (() => {
  const $=id=>document.getElementById(id);
  const MAX_EDGE=1200, OUT_EDGE=1000;
  let onCutout=null,onBackdrop=null,toast=()=>{};
  let stream=null,devices=[],devIdx=0,mode='cutout';
  const wg=k=>Array.isArray(whiteGain)?whiteGain[k]:whiteGain; // older projects stored one number
  let whiteGain=1,src=null,W=0,H=0,pix=null,hasAlpha=false,auto=null,edit=null,undo=[],tool='lasso',view=null,stroke=null;
  const cv=$('cutCanvas'), cx=cv.getContext('2d');

  function autoMask(p,w,h,threshold,keepHoles){
    const N=w*h, st=new Uint8Array(N), bright=new Float32Array(N), cw=new Float32Array(N);
    const samples=[],sr=[],sg=[],sb=[]; const add=i=>{ const q=i*4; samples.push((p[q]+p[q+1]+p[q+2])/3); sr.push(p[q]); sg.push(p[q+1]); sb.push(p[q+2]); };
    const step=Math.max(1,Math.floor((w+h)/400));
    for(let x=0;x<w;x+=step){ add(x); add((h-1)*w+x); } for(let y=0;y<h;y+=step){ add(y*w); add(y*w+w-1); }
    samples.sort((a,b)=>a-b); for(const a of [sr,sg,sb]) a.sort((m,n)=>m-n);
    // Paper colour per channel, so a warm (yellow) or cool photo's paper counts as white, not as a coloured drawing.
    const pc=[sr,sg,sb].map(a=>Math.max(60,a[Math.floor(a.length*.6)]||255));
    const paper=Math.max(60,samples[Math.floor(samples.length*.6)]||255), gain=Math.min(2.2,235/paper);
    whiteGain=pc.map(v=>Math.min(1.6,Math.max(1,250/v))); // per channel: warm paper comes out white, not yellow
    const DARK=threshold*.6, SAT=34, WHITE=225, BIAS=35;
    // Light is rarely even across a photo (one end in shadow, warmer near a lamp), so find the paper's colour block by block
    // and compare each pixel with the paper right around it. Blocks that are mostly drawing take their neighbours' paper,
    // and anything too dark or too coloured to be paper falls back to the paper colour round the edge.
    const B=Math.max(12,Math.round(Math.min(w,h)/10)),bx=Math.ceil(w/B),by=Math.ceil(h/B),blk=[],pB=(pc[0]+pc[1]+pc[2])/3;
    const okPaper=c=>{ const m=(c[0]+c[1]+c[2])/3; if(m<pB*.7) return false; const n=c.map((v,k)=>v/pc[k]*m/((pc[0]+pc[1]+pc[2])/3)); return Math.max(...n.map((v,k)=>Math.abs(v-n[(k+1)%3])))<30; };
    for(let j=0;j<by;j++)for(let i=0;i<bx;i++){ const ch=[[],[],[]]; for(let y=j*B;y<Math.min(h,(j+1)*B);y+=2)for(let x=i*B;x<Math.min(w,(i+1)*B);x+=2){ const q=(y*w+x)*4; ch[0].push(p[q]); ch[1].push(p[q+1]); ch[2].push(p[q+2]); }
      const c=ch.map(a=>{ a.sort((m,n)=>m-n); return a[Math.floor(a.length*.8)]||255; }); blk.push(okPaper(c)?c:null); }
    for(let pass=0;pass<3;pass++){ const nb=blk.map((c,t)=>{ if(c) return c; const i=t%bx,j=(t/bx)|0,acc=[0,0,0]; let n=0; for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){ const ii=i+di,jj=j+dj; if(ii<0||jj<0||ii>=bx||jj>=by) continue; const o=blk[jj*bx+ii]; if(o){ n++; for(let k=0;k<3;k++) acc[k]+=o[k]; } } return n?acc.map(v=>v/n):null; }); for(let t=0;t<blk.length;t++) blk[t]=nb[t]; }
    for(let t=0;t<blk.length;t++) if(!blk[t]) blk[t]=pc;
    const local=(x,y,k)=>{ const u=Math.min(bx-1,Math.max(0,(x+.5)/B-.5)),v=Math.min(by-1,Math.max(0,(y+.5)/B-.5)),i0=u|0,j0=v|0,i1=Math.min(bx-1,i0+1),j1=Math.min(by-1,j0+1),fu=u-i0,fv=v-j0;
      return (blk[j0*bx+i0][k]*(1-fu)+blk[j0*bx+i1][k]*fu)*(1-fv)+(blk[j1*bx+i0][k]*(1-fu)+blk[j1*bx+i1][k]*fu)*fv; };
    const ccx=(w-1)/2,ccy=(h-1)/2,maxR=Math.hypot(ccx,ccy);
    for(let i=0,q=0;i<N;i++,q+=4){
      const X=i%w,Y=(i/w)|0,bal=[0,1,2].map(k=>Math.min(2.2,235/Math.max(40,local(X,Y,k))));
      const r=p[q]*bal[0],g=p[q+1]*bal[1],b=p[q+2]*bal[2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),br=(r+g+b)/3;
      bright[i]=br; const x=i%w,y=(i/w)|0; const k=Math.max(0,1-Math.hypot(x-ccx,y-ccy)/maxR); cw[i]=k;
      st[i]=((mx-mn)>=SAT||br<=DARK+BIAS*k)?1:0;
    }
    for(let pass=0;pass<3;pass++){
      const addl=[];
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){ const i=y*w+x; if(st[i]||bright[i]>WHITE) continue;
        const n=(st[i-1]?1:0)+(st[i+1]?1:0)+(st[i-w]?1:0)+(st[i+w]?1:0)+(st[i-w-1]?1:0)+(st[i-w+1]?1:0)+(st[i+w-1]?1:0)+(st[i+w+1]?1:0);
        if(n>=4-2*cw[i]) addl.push(i); }
      if(!addl.length) break; for(const i of addl) st[i]=1;
    }
    // Work in from the outside edge until we hit the drawing's outline: everything reached is paper, everything sealed in is the character.
    // Children's outlines often have small gaps (a pencil skip, a line that doesn't quite meet), and a gap would let the paper
    // flood inside and leave a white ghost see-through. So the flood first runs against outlines thickened by R, which seals
    // gaps up to about 2R wide, then creeps back up to R towards the real line so the edge still sits on the pencil.
    const R=Math.max(2,Math.round(Math.min(w,h)/45)),line=new Uint8Array(N);
    { // only real pencil lines get thickened: tiny specks (camera grain, paper texture) would otherwise grow until they cover the paper
      const seen=new Uint8Array(N),minLine=Math.max(10,R*3);
      for(let s0=0;s0<N;s0++){ if(st[s0]!==1||seen[s0]) continue; const part=[s0]; seen[s0]=1;
        for(let k=0;k<part.length;k++){ const i=part[k],x=i%w; for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w]) if(j>=0&&j<N&&st[j]===1&&!seen[j]){ seen[j]=1; part.push(j); } }
        if(part.length>=minLine) for(const i of part) line[i]=1; } }
    const thick=new Uint8Array(N),tmp=new Uint8Array(N);
    for(let y=0;y<h;y++){ let last=-1e9; for(let x=0;x<w;x++){ if(line[y*w+x]) last=x; if(x-last<=R) tmp[y*w+x]=1; } last=1e9; for(let x=w-1;x>=0;x--){ if(line[y*w+x]) last=x; if(last-x<=R) tmp[y*w+x]=1; } }
    for(let x=0;x<w;x++){ let last=-1e9; for(let y=0;y<h;y++){ if(tmp[y*w+x]) last=y; if(y-last<=R) thick[y*w+x]=1; } last=1e9; for(let y=h-1;y>=0;y--){ if(tmp[y*w+x]) last=y; if(last-y<=R) thick[y*w+x]=1; } }
    let stack=[]; const seed=i=>{ if(!thick[i]&&st[i]===0){ st[i]=2; stack.push(i); } };
    for(let x=0;x<w;x++){ seed(x); seed((h-1)*w+x); } for(let y=0;y<h;y++){ seed(y*w); seed(y*w+w-1); }
    while(stack.length){ const i=stack.pop(),x=i%w;
      if(x>0&&!thick[i-1]&&st[i-1]===0){st[i-1]=2;stack.push(i-1);} if(x<w-1&&!thick[i+1]&&st[i+1]===0){st[i+1]=2;stack.push(i+1);}
      if(i>=w&&!thick[i-w]&&st[i-w]===0){st[i-w]=2;stack.push(i-w);} if(i<N-w&&!thick[i+w]&&st[i+w]===0){st[i+w]=2;stack.push(i+w);} }
    // creep back from the paper through the thickened band, R steps at most, never crossing pencil
    let front=[]; for(let i=0;i<N;i++) if(st[i]===2) front.push(i);
    for(let r=0;r<R+1&&front.length;r++){ const nx=[]; for(const i of front){ const x=i%w; // 8 ways, to match the square thickening (no pale rim left by the line)
        for(let dy=-w;dy<=w;dy+=w)for(let dx=-1;dx<=1;dx++){ if((dx<0&&x===0)||(dx>0&&x===w-1)) continue; const j=i+dy+dx; if(j>=0&&j<N&&st[j]===0){ st[j]=2; nx.push(j); } } }
      front=nx; }
    // Only fill in what the sealing saved if it's a real body (wider than the sealing itself), not a narrow slot
    // like the space between two legs drawn close together.
    const open=new Uint8Array(N); stack=[]; const os=i=>{ if(st[i]!==1&&!open[i]){ open[i]=1; stack.push(i); } };
    for(let x=0;x<w;x++){ os(x); os((h-1)*w+x); } for(let y=0;y<h;y++){ os(y*w); os(y*w+w-1); }
    while(stack.length){ const i=stack.pop(),x=i%w; if(x>0) os(i-1); if(x<w-1) os(i+1); if(i>=w) os(i-w); if(i<N-w) os(i+w); }
    const seen=new Uint8Array(N);
    for(let s0=0;s0<N;s0++){ if(st[s0]!==0||!open[s0]||seen[s0]) continue; const part=[s0]; seen[s0]=1; let x0=w,x1=0,y0=h,y1=0;
      for(let k=0;k<part.length;k++){ const i=part[k],x=i%w,y=(i/w)|0; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
        for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w]) if(j>=0&&j<N&&st[j]===0&&open[j]&&!seen[j]){ seen[j]=1; part.push(j); } }
      if(Math.min(x1-x0,y1-y0)<3*R) for(const i of part) st[i]=2; }
    // st===0 now means enclosed by the drawing, such as an uncoloured face inside its outline.
    let keep=new Uint8Array(N); for(let i=0;i<N;i++) keep[i]=st[i]===1||(keepHoles&&st[i]===0)?1:0;
    const morph=(s,er)=>{ const o=new Uint8Array(N); for(let y=0;y<h;y++)for(let x=0;x<w;x++){ const i=y*w+x; let on=0;
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ const xx=x+dx,yy=y+dy; if(xx>=0&&yy>=0&&xx<w&&yy<h&&s[yy*w+xx]) on++; }
        o[i]=er?(9-on>=6?0:s[i]):(on>=6?1:s[i]); } return o; };
    keep=morph(morph(keep,true),false);
    // Drop specks: islands much smaller than the biggest piece.
    const lab=new Int32Array(N),sizes=[0]; let id=0;
    for(let i=0;i<N;i++){ if(!keep[i]||lab[i]) continue; id++; let c=0; const s=[i]; lab[i]=id;
      while(s.length){ const j=s.pop(),x=j%w; c++;
        if(x>0&&keep[j-1]&&!lab[j-1]){lab[j-1]=id;s.push(j-1);} if(x<w-1&&keep[j+1]&&!lab[j+1]){lab[j+1]=id;s.push(j+1);}
        if(j>=w&&keep[j-w]&&!lab[j-w]){lab[j-w]=id;s.push(j-w);} if(j<N-w&&keep[j+w]&&!lab[j+w]){lab[j+w]=id;s.push(j+w);} }
      sizes.push(c); }
    const big=Math.max(0,...sizes), min=Math.max(12,Math.min(big*.004,N*.0004));
    for(let i=0;i<N;i++) if(keep[i]&&sizes[lab[i]]<min) keep[i]=0;
    return keep;
  }

  /* Keep only the pieces that reach into rect [x0,y0,x1,y1]: a drawing that goes past its box comes along whole,
     while labels, tickboxes and neighbouring drawings around it are left out (Add brings them back if wanted). */
  function inRect(keep,w,h,r){
    const lab=new Int32Array(w*h),ok=[false]; let id=0; const st=[];
    for(let s=0;s<w*h;s++){ if(!keep[s]||lab[s]) continue; id++; let hit=false; st.length=0; st.push(s); lab[s]=id;
      while(st.length){ const i=st.pop(),x=i%w,y=(i/w)|0; if(!hit&&x>=r[0]&&x<r[2]&&y>=r[1]&&y<r[3]) hit=true;
        if(x>0&&keep[i-1]&&!lab[i-1]){lab[i-1]=id;st.push(i-1);} if(x<w-1&&keep[i+1]&&!lab[i+1]){lab[i+1]=id;st.push(i+1);}
        if(i>=w&&keep[i-w]&&!lab[i-w]){lab[i-w]=id;st.push(i-w);} if(i<w*h-w&&keep[i+w]&&!lab[i+w]){lab[i+w]=id;st.push(i+w);} }
      ok.push(hit); }
    const out=new Uint8Array(w*h); for(let i=0;i<w*h;i++) if(keep[i]&&ok[lab[i]]) out[i]=1; return out;
  }
  let editRect=null,initFix=null,scaleK=1;
  /* Fixing a cutout that's already in the project: start from its current shape (not a fresh automatic cut),
     placed over the photo it came from, so Add can bring back what was cut off. */
  function initMask(){ const f=initFix; if(f.m) return f.m; const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d',{willReadFrequently:true}),b=f.box.map(v=>v*scaleK);
    g.drawImage(f.mask,b[0],b[1],b[2],b[3]); const d=g.getImageData(0,0,W,H).data,m=new Uint8Array(W*H); for(let i=0;i<W*H;i++) m[i]=d[i*4+3]>110?1:0; return f.m=m; }
  function recompute(){
    whiteGain=1;
    if(initFix){ auto=initMask(); whiteGain=initFix.gain||1; }
    else if(hasAlpha){ auto=new Uint8Array(W*H); for(let i=0;i<W*H;i++) auto[i]=pix[i*4+3]>128?1:0; }
    else if($('autoPaper').checked){ auto=autoMask(pix,W,H,+$('thresh').value,$('keepHoles').checked); if(editRect) auto=inRect(auto,W,H,editRect); }
    else auto=new Uint8Array(W*H).fill(1);
    $('threshWrap').style.opacity=$('holesWrap').style.opacity=$('autoPaper').checked?1:.4;
    draw();
  }
  const kept=i=>edit[i]===1||(auto[i]&&edit[i]!==-1);

  const maskCv=document.createElement('canvas');
  let hover=null;
  const see=()=>+$('seeThru').value||0;
  function setSee(v){ $('seeThru').value=v; $('seeVal').textContent=v+'%'; }
  function draw(rebuild=true){
    if(!src) return;
    fit();
    if(rebuild){ maskCv.width=W; maskCv.height=H; const m=maskCv.getContext('2d'), d=m.createImageData(W,H);
    for(let i=0,q=0;i<W*H;i++,q+=4) if(kept(i)){ d.data[q]=pix[q]*wg(0);d.data[q+1]=pix[q+1]*wg(1);d.data[q+2]=pix[q+2]*wg(2);d.data[q+3]=255; }
    m.putImageData(d,0,0); }
    cx.setTransform(1,0,0,1,0,0); cx.clearRect(0,0,cv.width,cv.height);
    if(mode==='backdrop') cx.drawImage(src,0,0,cv.width,cv.height); // a backdrop is the whole photo: nothing is cut away, so no see-through checks
    else { const sq=Math.ceil(12*view.dpr); for(let y=0;y<cv.height;y+=sq)for(let x=0;x<cv.width;x+=sq){ cx.fillStyle=((x+y)/sq)%2?'#cfe8e8':'#fff'; cx.fillRect(x,y,sq,sq); }
    cx.globalAlpha=.38; cx.drawImage(src,0,0,cv.width,cv.height); cx.globalAlpha=1; // faint original, so you can see what Add will bring back
    cx.globalAlpha=1-see()/100; cx.drawImage(maskCv,0,0,cv.width,cv.height); cx.globalAlpha=1; } // shown as see-through as it will be
    if(stroke&&tool==='lasso'&&stroke.pts.length>1){ cx.beginPath(); stroke.pts.forEach((p,i)=>{ const X=p[0]*view.k,Y=p[1]*view.k; i?cx.lineTo(X,Y):cx.moveTo(X,Y); }); cx.strokeStyle='#e0301e'; cx.lineWidth=3*view.dpr; cx.setLineDash([10*view.dpr,6*view.dpr]); cx.stroke(); cx.setLineDash([]); }
    if(hover&&(tool==='erase'||tool==='restore')){ const R=+$('brush').value/2*view.dpr,X=hover[0]*view.k,Y=hover[1]*view.k; cx.beginPath(); cx.arc(X,Y,R,0,7); cx.lineWidth=3*view.dpr; cx.strokeStyle='#fff'; cx.stroke(); cx.lineWidth=1.5*view.dpr; cx.strokeStyle=tool==='erase'?'#e0301e':'#0b6e6e'; cx.setLineDash([5*view.dpr,4*view.dpr]); cx.stroke(); cx.setLineDash([]); }
  }
  function fit(){
    const box=cv.parentElement.getBoundingClientRect(), dpr=Math.min(2,devicePixelRatio||1), s=Math.min(box.width/W,box.height/H);
    const cw=Math.max(1,Math.floor(W*s)), ch=Math.max(1,Math.floor(H*s));
    if(cv.width!==Math.floor(cw*dpr)||cv.height!==Math.floor(ch*dpr)){ cv.width=Math.floor(cw*dpr); cv.height=Math.floor(ch*dpr); cv.style.width=cw+'px'; cv.style.height=ch+'px'; }
    view={k:cv.width/W,dpr,css:cw/W};
  }
  const pos=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H]; };
  const pushUndo=()=>{ undo.push(edit.slice()); if(undo.length>15) undo.shift(); };
  function stamp([x,y],val){ const r=+$('brush').value/ view.css/2; const x0=Math.max(0,Math.floor(x-r)),x1=Math.min(W-1,Math.ceil(x+r)),y0=Math.max(0,Math.floor(y-r)),y1=Math.min(H-1,Math.ceil(y+r));
    for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++) if((xx-x)**2+(yy-y)**2<=r*r) edit[yy*W+xx]=val; }
  function line(a,b,val){ const d=Math.hypot(b[0]-a[0],b[1]-a[1]), r=+$('brush').value/view.css/2, n=Math.max(1,Math.ceil(d/Math.max(1,r/2))); for(let i=0;i<=n;i++) stamp([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n],val); }
  function magic([x,y]){
    const X=x|0,Y=y|0; if(X<0||Y<0||X>=W||Y>=H) return;
    const s=Y*W+X,q=s*4,R=pix[q],G=pix[q+1],B=pix[q+2],seen=new Uint8Array(W*H),st=[s]; seen[s]=1;
    while(st.length){ const i=st.pop(); edit[i]=-1; const j=i%W;
      for(const n of [j>0?i-1:-1,j<W-1?i+1:-1,i>=W?i-W:-1,i<W*H-W?i+W:-1]){ if(n<0||seen[n]) continue; const p=n*4;
        if(Math.abs(pix[p]-R)+Math.abs(pix[p+1]-G)+Math.abs(pix[p+2]-B)<70){ seen[n]=1; st.push(n); } } }
  }
  function lassoApply(pts){
    if(pts.length<3) return;
    const c=document.createElement('canvas'); c.width=W;c.height=H; const g=c.getContext('2d',{willReadFrequently:true});
    g.beginPath(); pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.closePath(); g.fill();
    const a=g.getImageData(0,0,W,H).data; for(let i=0;i<W*H;i++) if(a[i*4+3]<128) edit[i]=-1;
  }
  cv.addEventListener('pointerdown',e=>{ if(!src) return; cv.setPointerCapture(e.pointerId); e.preventDefault(); const p=pos(e); pushUndo();
    if(tool==='magic'){ magic(p); draw(); return; }
    stroke={pts:[p]}; if(tool!=='lasso'){ stamp(p,tool==='erase'?-1:1); draw(); } });
  cv.addEventListener('pointermove',e=>{ hover=pos(e); if(!stroke){ if(tool==='erase'||tool==='restore') draw(false); return; } const p=pos(e),l=stroke.pts[stroke.pts.length-1]; stroke.pts.push(p);
    if(tool!=='lasso') line(l,p,tool==='erase'?-1:1); draw(); });
  const end=e=>{ if(e&&e.pointerType&&e.pointerType!=='mouse') hover=null; if(!stroke) return; if(tool==='lasso') lassoApply(stroke.pts); stroke=null; draw(); };
  cv.addEventListener('pointerleave',e=>{ if(e.pointerType!=='mouse'&&stroke) return; hover=null; if(src) draw(false); }); $('brush').addEventListener('input',()=>{ if(src){ if(!hover){ const r=cv.getBoundingClientRect(); hover=[W/2,H/2]; } draw(false); } });
  cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',end);

  function setImage(source,sw,sh){
    const k=Math.min(1,MAX_EDGE/Math.max(sw,sh)); scaleK=k; W=Math.max(2,Math.round(sw*k)); H=Math.max(2,Math.round(sh*k)); if(editRect&&k<1) editRect=editRect.map(v=>Math.round(v*k));
    src=document.createElement('canvas'); src.width=W; src.height=H;
    const g=src.getContext('2d',{willReadFrequently:true}); g.drawImage(source,0,0,W,H);
    pix=g.getImageData(0,0,W,H).data;
    hasAlpha=false; for(let i=3;i<pix.length;i+=4) if(pix[i]<250){ hasAlpha=true; break; }
    edit=new Int8Array(W*H); undo=[];
    stopCam(); $('capSource').hidden=true; $('capCut').hidden=false;
    $('cutDone').hidden=$('cutAnother').hidden=mode==='backdrop'; $('cutBackdrop').classList.toggle('primary',mode==='backdrop');
    document.querySelectorAll('#capCut .toolRow, #capCut .stack, #capCut .check').forEach(x=>x.style.display=mode==='backdrop'?'none':'');
    $('cutBackdrop').textContent=mode==='backdrop'?'✓ Use as backdrop':'Use whole photo as backdrop';
    requestAnimationFrame(recompute);
  }
  async function fromBlob(blob){
    let p=null;
    try{ p=await loadPicture(blob); setImage(p,p.naturalWidth,p.naturalHeight); }
    catch(_){ toast("That picture couldn't be opened. Try a PNG or JPEG."); }
    finally{ if(p&&p.__url) URL.revokeObjectURL(p.__url); }
  }
  function rebake(fn,rot){
    const c=document.createElement('canvas'); c.width=rot?H:W; c.height=rot?W:H; const g=c.getContext('2d',{willReadFrequently:true}); fn(g,c); g.drawImage(src,0,0);
    const ne=new Int8Array(c.width*c.height), oW=W,oH=H;
    for(let y=0;y<oH;y++)for(let x=0;x<oW;x++){ const v=edit[y*oW+x]; if(!v) continue; const nx=rot?oH-1-y:oW-1-x, ny=rot?x:y; ne[ny*c.width+nx]=v; }
    src=c; W=c.width; H=c.height; pix=g.getImageData(0,0,W,H).data; edit=ne; undo=[]; initFix=null; recompute();
  }

  /* Bulk path for template sheets: no editor, default settings. */
  async function autoCut(canvas,rect,outer){
    const w=canvas.width,h=canvas.height,p=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,saved=whiteGain,R=rect||[0,0,w,h],area=(R[2]-R[0])*(R[3]-R[1]),F=k=>rect?inRect(k,w,h,rect):k; let keep=F(autoMask(p,w,h,190,true)),cnt=0; for(let i=0;i<keep.length;i++) cnt+=keep[i]; let faint=false; if(cnt<area*.01){ keep=F(autoMask(p,w,h,262,true)); faint=true; } const g=whiteGain; whiteGain=saved;
    const gk=k=>Array.isArray(g)?g[k]:g,ink=(v,k)=>faint?Math.max(0,255-(255-v*gk(k))*2.4):v*gk(k); // light pencil: darken the lines so they show up on the stage
    let x0=w,y0=h,x1=-1,y1=-1,n=0; for(let y=0;y<h;y++)for(let x=0;x<w;x++) if(keep[y*w+x]){ n++; if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y; }
    if(n<area*.002) return null;
    const O=outer||R,outside=!!rect&&(x0<O[0]||y0<O[1]||x1>=O[2]||y1>=O[3]);
    const cw=x1-x0+1,ch=y1-y0+1,c=document.createElement('canvas'); c.width=cw;c.height=ch; const x=c.getContext('2d'),d=x.createImageData(cw,ch);
    for(let yy=0;yy<ch;yy++)for(let xx=0;xx<cw;xx++){ const i=(yy+y0)*w+xx+x0; if(!keep[i]) continue; const q=i*4,o=(yy*cw+xx)*4; let s=0,t=0; for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ const X=xx+x0+dx,Y=yy+y0+dy; if(X>=0&&Y>=0&&X<w&&Y<h){ s+=keep[Y*w+X]; t++; } } d.data[o]=ink(p[q],0);d.data[o+1]=ink(p[q+1],1);d.data[o+2]=ink(p[q+2],2);d.data[o+3]=Math.round(255*Math.min(1,s/t*1.25)); }
    x.putImageData(d,0,0); const blob=await new Promise(r=>c.toBlob(r,'image/png')); return {blob,w:cw,h:ch,outside,box:[x0,y0,cw,ch],gain:g};
  }
  let fixDone=null;
  function editBox(canvas,done,rect,init){ fixDone=done; editRect=rect||null; initFix=init||null; mode='cutout'; setSee(Math.round((1-(init&&init.opacity!=null?init.opacity:1))*100)); $('seeWrap').hidden=false; $('capTitle').textContent='Fix this cutout'; $('capDlg').showModal(); setImage(canvas,canvas.width,canvas.height); $('cutBackdrop').hidden=$('cutAnother').hidden=$('cutRetake').hidden=true; $('cutDone').textContent='✓ Use this cutout'; }

  async function finish(another){
    let x0=W,y0=H,x1=-1,y1=-1; const k=new Uint8Array(W*H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const i=y*W+x; if(kept(i)){ k[i]=1; if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y; } }
    if(x1<0){ toast('Nothing is left to keep. Try “Start again”.'); return; }
    const cw=x1-x0+1,ch=y1-y0+1,c=document.createElement('canvas'); c.width=cw;c.height=ch; const g=c.getContext('2d'),d=g.createImageData(cw,ch);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){ const i=(y+y0)*W+x+x0,q=i*4,o=(y*cw+x)*4; if(!k[i]){ // transparent, but keep edge colour to avoid dark halos when scaled
          continue; }
      let s=0,n=0; for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){ const xx=x+x0+dx,yy=y+y0+dy; if(xx>=0&&yy>=0&&xx<W&&yy<H){ s+=k[yy*W+xx]; n++; } }
      d.data[o]=pix[q]*wg(0);d.data[o+1]=pix[q+1]*wg(1);d.data[o+2]=pix[q+2]*wg(2);d.data[o+3]=Math.round(255*Math.min(1,(s/n)*1.25)*(hasAlpha?pix[q+3]/255:1)); }
    g.putImageData(d,0,0);
    const z=Math.min(1,OUT_EDGE/Math.max(cw,ch)); let out=c;
    if(z<1){ out=document.createElement('canvas'); out.width=Math.round(cw*z); out.height=Math.round(ch*z); const o=out.getContext('2d'); o.imageSmoothingQuality='high'; o.drawImage(c,0,0,out.width,out.height); }
    const blob=await new Promise(r=>out.toBlob(r,'image/png'));
    const box=[x0,y0,cw,ch];
    if(fixDone){ const f=fixDone; f({blob,w:out.width,h:out.height,box,k:scaleK,src,gain:whiteGain,png:hasAlpha,opacity:1-see()/100}); close(); return; }
    // Keep the part of the photo around the cutout, so it can be fixed later (Add needs the original picture).
    const m=Math.round(Math.max(cw,ch)*.15)+24,sx=Math.max(0,x0-m),sy=Math.max(0,y0-m),sc=document.createElement('canvas'); sc.width=Math.min(W,x1+1+m)-sx; sc.height=Math.min(H,y1+1+m)-sy; sc.getContext('2d').drawImage(src,-sx,-sy);
    await onCutout(blob,out.width,out.height,{src:sc,box:[x0-sx,y0-sy,cw,ch],gain:whiteGain,png:hasAlpha,opacity:1-see()/100});
    if(another){
      // Blank out what was just taken, so the next cut is whatever else is on the page.
      pushUndo(); for(let i=0;i<W*H;i++) if(k[i]) edit[i]=-1; draw();
      toast('Added. Draw around the next one, or use “Add”.');
    } else close();
  }
  async function asBackdrop(){
    const blob=await new Promise(r=>src.toBlob(r,'image/jpeg',.88));
    await onBackdrop(blob,W,H); close();
  }

  async function startCam(){
    stopCam(); const msg=$('camMsg'); msg.textContent='Starting camera…';
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ msg.textContent='No camera here. Choose a picture instead.'; return; }
    try{
      const v={width:{ideal:1920},height:{ideal:1080}};
      if(devices[devIdx]) v.deviceId={exact:devices[devIdx].deviceId}; else v.facingMode={ideal:'environment'};
      stream=await navigator.mediaDevices.getUserMedia({video:v,audio:false});
      const vid=$('camVideo'); vid.srcObject=stream; await vid.play().catch(()=>{}); msg.textContent='';
      devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
      $('camSwitch').hidden=devices.length<2;
      if(!$('capDlg').open) stopCam();
    }catch(e){ msg.textContent="The camera isn't available. It may be blocked on this device. You can still choose or paste a picture."; }
  }
  function stopCam(){ if(stream) stream.getTracks().forEach(t=>t.stop()); stream=null; $('camVideo').srcObject=null; }
  function showSource(){ src=null; $('capCut').hidden=true; $('capSource').hidden=false; startCam(); }
  function open(m){ mode=m; setSee(0); $('seeWrap').hidden=m==='backdrop'; $('capTitle').textContent=m==='backdrop'?'Add a backdrop':'Add a drawing'; $('capDlg').showModal(); showSource(); }
  function close(){ stopCam(); src=null; fixDone=null; editRect=null; initFix=null; $('cutBackdrop').hidden=$('cutRetake').hidden=false; $('cutDone').textContent='✓ Add to stage'; $('capDlg').close(); }

  function init(o){
    ({onCutout,onBackdrop,toast}=o);
    $('capClose').onclick=close; $('capDlg').addEventListener('cancel',()=>stopCam());
    $('snapBtn').onclick=()=>{ const v=$('camVideo'); if(!v.videoWidth){ toast('The camera is not ready yet.'); return; } setImage(v,v.videoWidth,v.videoHeight); };
    $('camSwitch').onclick=()=>{ if(devices.length){ devIdx=(devIdx+1)%devices.length; startCam(); } };
    $('uploadImg').onclick=()=>$('imgInput').click();
    $('imgInput').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) fromBlob(f); };
    $('pasteImg').onclick=async()=>{ try{ for(const it of await navigator.clipboard.read()){ const t=it.types.find(x=>x.startsWith('image/')); if(t){ fromBlob(await it.getType(t)); return; } } toast('No picture on the clipboard.'); }catch(_){ toast('Press Ctrl+V (or Cmd+V) to paste instead.'); } };
    window.addEventListener('paste',e=>{ if(!$('capDlg').open) return; for(const it of e.clipboardData.items) if(it.type.startsWith('image/')){ fromBlob(it.getAsFile()); e.preventDefault(); return; } });
    let t; const reauto=()=>{ initFix=null; recompute(); },deb=()=>{ clearTimeout(t); t=setTimeout(reauto,60); };
    $('thresh').oninput=deb; $('seeThru').oninput=()=>{ $('seeVal').textContent=see()+'%'; draw(false); }; $('autoPaper').onchange=reauto; $('keepHoles').onchange=reauto;
    document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{ tool=b.dataset.tool; document.querySelectorAll('[data-tool]').forEach(x=>x.classList.toggle('on',x===b)); });
    $('cutUndo').onclick=()=>{ if(undo.length){ edit=undo.pop(); draw(); } };
    $('cutReset').onclick=()=>{ pushUndo(); edit.fill(0); draw(); };
    $('cutRot').onclick=()=>rebake((g,c)=>{ g.translate(c.width,0); g.rotate(Math.PI/2); },true);
    $('cutFlip').onclick=()=>rebake((g,c)=>{ g.translate(c.width,0); g.scale(-1,1); },false);
    $('cutDone').onclick=()=>finish(false); $('cutAnother').onclick=()=>finish(true);
    $('cutBackdrop').onclick=asBackdrop; $('cutRetake').onclick=showSource;
    window.addEventListener('resize',()=>{ if($('capDlg').open&&src) draw(); });
  }
  return {init,open,autoCut,edit:editBox};
})();
