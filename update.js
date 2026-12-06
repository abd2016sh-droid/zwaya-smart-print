'use strict';
(()=>{
 const header=document.querySelector('header'), b=document.createElement('button');
 b.id='checkUpdate'; b.textContent='فحص التحديث'; b.title='يعمل بعد إنهاء الطلب الحالي';header.append(b);
 let reg=null,checking=false,reloadRequested=false;
 function safe(){return !busy&&items.length===0&&!window.ZwayaCustomerQR?.hasPending()}
 function show(){b.disabled=checking||!safe();b.textContent=checking?'جارٍ الفحص…':reg?.waiting?'تثبيت التحديث':'فحص التحديث'}
 const old=refresh;refresh=function(){old();show()};
 if(!('serviceWorker' in navigator)||!isSecureContext){b.hidden=true;return}
 function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{show();if(worker.state==='installed'&&reg?.waiting)msg('يتوفر تحديث جديد؛ ثبّته بعد إنهاء الطلب.')})}
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloadRequested&&safe()){location.reload()}else if(reloadRequested){reloadRequested=false;msg('التحديث جاهز؛ أنهِ الطلب ثم اضغط فحص التحديث.')}});
 b.onclick=async()=>{if(!safe()||checking)return;checking=true;show();try{if(!reg)reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await reg.update();if(reg.waiting&&safe()){reloadRequested=true;reg.waiting.postMessage({type:'SKIP_WAITING'});msg('جارٍ تفعيل التحديث…')}else if(reg.installing){watch(reg.installing);msg('جارٍ تنزيل التحديث؛ اضغط تثبيت التحديث عند توفره.')}else{msg('لا يوجد تحديث منتظر. إذا بقي الإصدار قديمًا، استخدم رابط حل مشكلة فتح التطبيق بعد تفريغ الطلب.')}}catch{msg('تعذر فحص التحديث؛ تحقق من اتصال الإنترنت.')}finally{checking=false;show()}};
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{reg=r;show();watch(r.installing);r.addEventListener('updatefound',()=>watch(r.installing));return r.update()}).catch(()=>{});
 show();
})();
