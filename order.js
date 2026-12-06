'use strict';
(()=>{
 const b=document.createElement('button');b.id='newOrder';b.textContent='طلب زبون جديد';b.className='primary';document.querySelector('header').append(b);
 const qr=window.ZwayaCustomerQR;
 function blocked(){return busy||qr?.isBusy()}
 function reset(){
  if(blocked())return;
  if((items.length||qr?.hasPending())&&!confirm('تفريغ الطلب الحالي وبدء طلب زبون جديد؟ لن تُحذف الملفات الأصلية أو ملفات Google Drive.'))return;
  clearPrintedOrder();qr?.clear();
  const cm=$('cropMode');if(cm&&!cm.disabled)cm.click();
  msg('البرنامج جاهز لطلب زبون جديد.');refresh();
 }
 b.onclick=reset;$('clear').onclick=reset;
 const prev=refresh;refresh=function(){prev();b.disabled=!!blocked();$('clear').disabled=!!blocked()||(!items.length&&!qr?.hasPending())};
 refresh();
})();