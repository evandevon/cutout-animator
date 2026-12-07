/* Loading a picture reliably. Safari (iPad and iPhone especially) sometimes fails an image's decode() for no reason,
   more often when several pictures load at once. So: wait for the ordinary load event (decode is only a bonus), and try
   again a few times with a short pause before giving up. src is a Blob/File or a URL. Used everywhere pictures load. */
window.loadPicture=async function(src,tries=4){ let err;
  for(let t=0;t<tries;t++){ const blobUrl=typeof src!=='string',url=blobUrl?URL.createObjectURL(src):src,im=new Image();
    try{ await new Promise((res,rej)=>{ im.onload=res; im.onerror=()=>rej(new Error('picture did not load')); im.src=url; });
      try{ await im.decode(); }catch(_){} if(!im.naturalWidth) throw new Error('empty picture'); im.__url=blobUrl?url:null; return im; }
    catch(e){ err=e; if(blobUrl) URL.revokeObjectURL(url); await new Promise(r=>setTimeout(r,120*(t+1))); } }
  throw err; };
