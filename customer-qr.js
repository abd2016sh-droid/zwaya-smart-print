'use strict';
(()=>{
const el=id=>document.getElementById(id), status=msg=>{el('qrStatus').textContent=msg};
let token='', expires=0, uploading=false, connecting=false, ready=false, rendered='', gisPromise, preparing=false, selectedFiles=[];
const files=()=>selectedFiles.slice();
function authorized(){return !!token&&Date.now()<expires}
function controls(){
 el('qrUpload').disabled=uploading||connecting||preparing||!authorized()||!files().length;
 el('qrConnect').disabled=uploading||connecting||preparing;
 el('qrDisconnect').disabled=uploading||connecting||preparing||!token;
 for(const id of ['qrClear','qrFiles','qrCustomer','qrParent','qrShare','qrClient','qrLink','qrGenerate','qrSave','qrPrint']) el(id).disabled=uploading||connecting||preparing||(['qrSave','qrPrint'].includes(id)&&!ready);
 if(typeof refresh==='function')refresh();
}
window.ZwayaCustomerQR={clear,isBusy:()=>uploading||connecting||preparing,hasPending:()=>uploading||connecting||preparing||!!files().length||ready||!!el('qrResults').childElementCount};
function resetQR(){
 ready=false;rendered='';const c=el('qrCanvas');c.width=c.height=1;el('qrOutput').hidden=true;
}
function clear(){
 if(uploading||connecting||preparing)return;
 resetQR();selectedFiles=[];el('qrFileCount').textContent='';el('qrFiles').value='';el('qrCustomer').value='';el('qrLink').value='';el('qrShare').checked=false;el('qrResults').replaceChildren();status('تم تفريغ بيانات الطلب من الواجهة؛ لا تُحذف ملفات Drive.');controls();
}
function generate(value){
 const url=new URL(value.trim());
 if(url.protocol!=='https:'||url.username||url.password||url.href.length>1200)throw Error('أدخل رابط HTTPS صالحًا لا يتجاوز 1200 حرفًا.');
 const q=qrcode(0,'M');q.addData(url.href);q.make();const n=q.getModuleCount(),scale=8,c=el('qrCanvas');c.width=c.height=(n+8)*scale;
 const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
 ready=true;rendered=url.href;el('qrLink').value=rendered;el('qrOutput').hidden=false;controls();
}
el('qrGenerate').onclick=()=>{try{generate(el('qrLink').value);status('تم إنشاء QR داخل المتصفح.')}catch(e){resetQR();controls();status(e.message)}};
el('qrLink').oninput=()=>{resetQR();controls()};
el('qrSave').onclick=()=>{if(!ready||uploading)return;const a=document.createElement('a');a.href=el('qrCanvas').toDataURL('image/png');a.download='Zwaya_QR.png';a.click()};
el('qrPrint').onclick=()=>{if(!ready||uploading)return;const w=window.open('','_blank');if(!w){status('اسمح بالنوافذ المنبثقة للطباعة.');return}const d=w.document;d.title='Zwaya QR';const img=d.createElement('img');img.style.width='50mm';img.onload=()=>{w.focus();w.addEventListener('afterprint',()=>w.close(),{once:true});w.print()};img.onerror=()=>{w.close();status('تعذر تجهيز الرمز للطباعة. أعد المحاولة.')};d.body.append(img);img.src=el('qrCanvas').toDataURL('image/png');clear()};
el('qrClear').onclick=clear;
el('qrFiles').onchange=async()=>{
 if(uploading||connecting||preparing)return;
 const incoming=Array.from(el('qrFiles').files||[]);
 selectedFiles=[];preparing=true;controls();status('تجهيز ملفات الطلب…');
 try{
 const r=await ZwayaZip.expand(incoming,'drive');selectedFiles=r.files;
 el('qrFileCount').textContent=selectedFiles.length+' ملف جاهز للرفع';
 status([r.ignored?'تم تجاوز '+r.ignored+' ملف غير مدعوم':'',...r.errors].filter(Boolean).join(' — ')||'الملفات جاهزة للرفع بعد موافقتك.');
 }catch(e){status('تعذر تجهيز الملفات: '+e.message)}
 finally{preparing=false;controls()}
};
function loadGIS(){
 if(window.google?.accounts?.oauth2)return Promise.resolve();
 if(!gisPromise)gisPromise=new Promise((resolve,reject)=>{
 const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
 s.onload=resolve;s.onerror=()=>{gisPromise=null;s.remove();reject(Error('تعذر تحميل خدمة Google.'))};document.head.append(s);
 });return gisPromise;
}
el('qrConnect').onclick=async()=>{
 if(uploading||connecting||preparing)return;
 const id=el('qrClient').value.trim();if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)){status('أدخل OAuth Client ID صحيحًا.');return}
 // Load the SDK first; request the popup on a second user gesture if needed.
 if(!window.google?.accounts?.oauth2){connecting=true;controls();try{await loadGIS();status('خدمة Google جاهزة. اضغط اتصال مرة أخرى لفتح نافذة التفويض.')}catch(e){status(e.message)}finally{connecting=false;controls()}return}
 connecting=true;controls();
 const finish=()=>{connecting=false;controls()};
 try{const client=google.accounts.oauth2.initTokenClient({client_id:id,scope:'https://www.googleapis.com/auth/drive.file',
 callback:r=>{if(r.error||!r.access_token||!String(r.scope||'').split(/\s+/).includes('https://www.googleapis.com/auth/drive.file')){token='';expires=0;status('لم يتم منح صلاحية Drive.')}else{token=r.access_token;expires=Date.now()+Number(r.expires_in||3600)*1000-30000;status('تم الاتصال بـ Google Drive؛ اختر الملفات.')}finish()},
 error_callback:()=>{status('أُلغيت أو تعذرت نافذة التفويض.');finish()}});
 client.requestAccessToken({prompt:''});}catch(e){status(e.message);finish()}
};
el('qrDisconnect').onclick=()=>{if(uploading||connecting||preparing)return;const old=token;token='';expires=0;if(old&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(old,()=>{});status('تم قطع الاتصال محليًا.');controls()};
async function request(url,method='GET',body,headers={}){
 if(!authorized())throw Error('انتهت صلاحية التفويض؛ أعد الاتصال.');
 const u=new URL(url);
 if(u.protocol!=='https:'||!['www.googleapis.com','content.googleapis.com'].includes(u.hostname))throw Error('عنوان Drive غير متوقع.');
 const r=await fetch(u.href,{method,headers:{Authorization:'Bearer '+token,...headers},body,cache:'no-store',redirect:'error'});
 if(r.status===401){token='';expires=0;throw Error('انتهت صلاحية التفويض؛ أعد الاتصال.')}if(!r.ok)throw Error('Google Drive: HTTP '+r.status);
 return r;
}
const api='https://www.googleapis.com/drive/v3/files';
async function json(url,method,body){return (await request(url,method,JSON.stringify(body),{'Content-Type':'application/json'})).json()}
async function uploadFile(f,parent){
 const metadata={name:f.name,parents:[parent]},type=f.type||'application/octet-stream';
 if(f.size<=5*1024*1024){
 const boundary='zwaya_'+crypto.randomUUID().replaceAll('-','');
 const payload=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: '+type+'\r\n\r\n',f,'\r\n--'+boundary+'--\r\n']);
 return (await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink','POST',payload,{'Content-Type':'multipart/related; boundary='+boundary})).json();
 }
 const init=await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink','POST',JSON.stringify(metadata),{'Content-Type':'application/json','X-Upload-Content-Type':type,'X-Upload-Content-Length':String(f.size)});
 const location=init.headers.get('Location');if(!location)throw Error('تعذر بدء رفع الملف الكبير.');
 return (await request(location,'PUT',f,{'Content-Type':type})).json();
}
function addLink(label,url,withQR=true){
 const row=document.createElement('div'),a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);
 if(withQR){const b=document.createElement('button');b.textContent='QR';b.onclick=()=>{if(uploading)return;try{generate(url);status('تم إنشاء QR للرابط المختار.')}catch(e){status(e.message)}};row.append(' ',b)}
 el('qrResults').append(row);
}
el('qrUpload').onclick=async()=>{
 const batch=files();if(uploading||connecting||preparing||!authorized()||!batch.length)return;
 const share=el('qrShare').checked,parent=el('qrParent').value.trim(),customer=el('qrCustomer').value.trim();
 if(parent&&!/^[A-Za-z0-9_-]+$/.test(parent)){status('معرّف المجلد الأب غير صالح.');return}
 if(!confirm('رفع '+batch.length+' ملف إلى Google Drive؟'+(share?' سيتم جعل مجلد الطلب متاحًا لكل من لديه الرابط.':' سيبقى المجلد خاصًا ما لم يرث صلاحيات من المجلد الأب.')))return;
 uploading=true;controls();resetQR();el('qrResults').replaceChildren();let folder=null,count=0;
 try{
 if(parent){const p=await(await request(api+'/'+encodeURIComponent(parent)+'?fields=id,mimeType,capabilities(canAddChildren)')).json();if(p.mimeType!=='application/vnd.google-apps.folder'||!p.capabilities?.canAddChildren)throw Error('المجلد الأب غير مفوّض أو غير قابل للكتابة.')}
 const name=(customer||'طلب زبون')+' — '+new Date().toISOString().replace(/[:.]/g,'-');
 folder=await json(api+'?fields=id,name,webViewLink','POST',{name,mimeType:'application/vnd.google-apps.folder',...(parent?{parents:[parent]}:{})});
 const folderUrl='https://drive.google.com/drive/folders/'+encodeURIComponent(folder.id);addLink('مجلد الطلب',folderUrl);
 for(const f of batch){status('رفع '+(count+1)+' من '+batch.length+'…');const result=await uploadFile(f,folder.id);count++;addLink(result.name||f.name,'https://drive.google.com/open?id='+encodeURIComponent(result.id))}
 if(share)await json(api+'/'+encodeURIComponent(folder.id)+'/permissions','POST',{type:'anyone',role:'reader'});
 generate(folderUrl);selectedFiles=[];el('qrFileCount').textContent='';el('qrFiles').value='';el('qrCustomer').value='';el('qrShare').checked=false;
 status('تم رفع '+count+' ملف وإنشاء QR للمجلد. '+(share?'تم تفعيل المشاركة بالرابط.':'تحقق من صلاحية وصول الزبون قبل تسليمه الرمز.'));
 }catch(e){status('تعذر إكمال الطلب: '+e.message+' — تم رفع '+count+' من '+batch.length+'. '+(folder?'راجع المجلد الجزئي الظاهر أعلاه قبل إعادة المحاولة.':''));}
 finally{uploading=false;controls()}
};
controls();
})();