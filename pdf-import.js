'use strict';
// Local PDF page import: each page is rendered on-device by the vendored pdf.js (Apache-2.0)
// and handed to the existing image pipeline as one sheet. Nothing is uploaded.
(()=>{
 const VERSION='0440', LIB='vendor/pdfjs/pdf.min.mjs?v='+VERSION, WORKER='vendor/pdfjs/pdf.worker.min.mjs?v='+VERSION;
 const MAX_PDF=256*1024*1024, MAX_PAGES=200, DPI=200, MAX_SIDE=3508, MAX_PIXELS=16e6, QUALITY=.95;
 const isPdf=f=>f&&(f.type==='application/pdf'||/\.pdf$/i.test(f.name||''));
 let lib=null;
 async function load(){
  if(!lib)lib=import(new URL(LIB,document.baseURI).href).then(m=>{m.GlobalWorkerOptions.workerSrc=new URL(WORKER,document.baseURI).href;return m}).catch(e=>{lib=null;throw e});
  return lib;
 }
 // Uniform scale only: never stretch a page in one direction.
 function scaleFor(w,h){let s=DPI/72;s=Math.min(s,MAX_SIDE/Math.max(w,h));s=Math.min(s,Math.sqrt(MAX_PIXELS/(w*h)));return Math.max(.1,s)}
 const base=name=>(name||'document.pdf').replace(/\.pdf$/i,'');
 async function renderPdf(file,budget,report){
  if(file.size>MAX_PDF)throw Error('حجم PDF يتجاوز 256 ميغابايت.');
  const pdfjs=await load();
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false,disableAutoFetch:true});
  let doc;
  try{doc=await task.promise}
  catch(e){task.destroy();throw Error(e?.name==='PasswordException'?'ملف PDF محمي بكلمة مرور.':'ملف PDF تالف أو غير مدعوم.')}
  const out=[];let skipped=0;
  try{
   const pad=String(doc.numPages).length;
   for(let n=1;n<=doc.numPages;n++){
    if(budget.pages>=MAX_PAGES){skipped=doc.numPages-n+1;break}
    const page=await doc.getPage(n),v1=page.getViewport({scale:1}),vp=page.getViewport({scale:scaleFor(v1.width,v1.height)});
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(vp.width));c.height=Math.max(1,Math.round(vp.height));
    const g=c.getContext('2d',{alpha:false});g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    try{await page.render({canvasContext:g,viewport:vp,background:'#ffffff',intent:'print'}).promise}
    finally{page.cleanup()}
    const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('تعذر تحويل الصفحة.')),'image/jpeg',QUALITY));
    c.width=c.height=0;
    out.push(new File([blob],`${base(file.name)}-p${String(n).padStart(pad,'0')}.jpg`,{type:'image/jpeg',lastModified:file.lastModified}));
    budget.pages++;report(file,n,doc.numPages);
   }
  }finally{await doc.destroy()}
  return{files:out,skipped};
 }
 // Wrap the core add() before the ZIP wrapper, so PDFs found inside a ZIP are rendered too.
 const original=add;
 add=async function(input){
  if(busy)return;
  const incoming=Array.from(input);
  if(!incoming.some(isPdf))return original(incoming);
  setBusy(true);msg('تجهيز صفحات PDF على الجهاز…');
  const files=[],notes=[],budget={pages:items.length};let rendered=0;
  try{
   for(const f of incoming){
    if(!isPdf(f)){files.push(f);continue}
    try{
     const r=await renderPdf(f,budget,(file,n,total)=>{progress(n,total);msg(`تحويل صفحات PDF: ${file.name} — ${n} من ${total}`)});
     files.push(...r.files);rendered+=r.files.length;
     if(r.skipped)notes.push(`${f.name}: تم تجاوز ${r.skipped} صفحة لتجاوز حد ${MAX_PAGES} صفحة للطلب`);
    }catch(e){notes.push(f.name+': '+(e?.message||'تعذر فتح PDF'))}
    await tick();
   }
  }catch(e){notes.push('تعذر تحميل محرك PDF: '+(e?.message||e))}
  finally{setBusy(false)}
  if(files.length)await original(files);
  if(notes.length||!rendered)msg((rendered?`تم تحويل ${rendered} صفحة PDF إلى أوراق. `:'لم تُستورد صفحات PDF. ')+notes.join(' — '));
 };
 window.ZwayaPdf={isPdf,maxPages:MAX_PAGES};
})();
