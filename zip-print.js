'use strict';
(()=>{
 const original=add;
 add=async function(input){
  if(busy)return;
  const incoming=Array.from(input);
  if(!incoming.some(ZwayaZip.isZip))return original(incoming);
  setBusy(true);msg('فك ملفات ZIP داخل الذاكرة…');let result;
  try{result=await ZwayaZip.expand(incoming,'print',items.map(it=>it.file))}
  catch(e){msg('تعذر فك الضغط: '+e.message);return}
  finally{setBusy(false)}
  if(result.files.length)await original(result.files);
  const note=[result.ignored?'تم تجاوز '+result.ignored+' ملف غير مدعوم':'',...result.errors].filter(Boolean).join(' — ');
  if(note||!result.files.length)msg((result.files.length?'تم استيراد '+result.files.length+' ملف من الاختيار. ':'لم تُستورد صور. ')+note);
 };
})();