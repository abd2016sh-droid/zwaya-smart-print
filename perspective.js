'use strict';
(function(root){
const finite=Number.isFinite;
function valid(q){
 if(!Array.isArray(q)||q.length!==4||!q.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>finite(v)&&v>=0&&v<=1)))return false;
 let a=0;for(let i=0;i<4;i++){const p=q[i],r=q[(i+1)%4],s=q[(i+2)%4];if((r[0]-p[0])*(s[1]-r[1])-(r[1]-p[1])*(s[0]-r[0])<.002)return false;a+=p[0]*r[1]-p[1]*r[0]}
 return a/2>.025;
}
function mapping(q){
 if(!valid(q))return null;
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 if(Math.abs(det)<1e-9)return null;
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 if([1,1+g,1+h,1+g+h].some(v=>v<=.04))return null;
 const a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;
 return (u,v)=>{const z=1+g*u+h*v;return [(a*u+b*v+x0)/z,(d*u+e*v+y0)/z]};
}
function suggest(data,w,h){
 if(w<16||h<16)return null;
 const n=w*h,mark=new Uint8Array(n),queue=new Int32Array(n);
 for(let i=0;i<n;i++){const j=i*4,r=data[j],g=data[j+1],b=data[j+2];if(Math.min(r,g,b)>=155&&Math.max(r,g,b)-Math.min(r,g,b)<=55)mark[i]=1}
 let best=null,bestN=0;
 for(let i=0;i<n;i++){if(mark[i]!==1)continue;let head=0,tail=1;queue[0]=i;mark[i]=2;let edge=false;const scores=[Infinity,-Infinity,-Infinity,Infinity],corners=[null,null,null,null];
 while(head<tail){const j=queue[head++],x=j%w,y=Math.floor(j/w);if(x<2||y<2||x>=w-2||y>=h-2)edge=true;const u=x/(w-1),v=y/(h-1),z=[u+v,u-v,u+v,u-v];for(let k=0;k<4;k++){if((k===0||k===3)?z[k]<scores[k]:z[k]>scores[k]){scores[k]=z[k];corners[k]=[u,v]}}
 for(const p of [x>0?j-1:-1,x<w-1?j+1:-1,y>0?j-w:-1,y<h-1?j+w:-1])if(p>=0&&mark[p]===1){mark[p]=2;queue[tail++]=p}}
 if(!edge&&tail>bestN&&valid(corners)&&mapping(corners)){let area=0;for(let k=0;k<4;k++){const a=corners[k],b=corners[(k+1)%4];area+=a[0]*b[1]-a[1]*b[0]}area/=2;if(area>=.22&&tail/n>=.16&&tail/n/area>=.65){best=corners;bestN=tail}}
 }
 return best;
}
function warp(s,q,max){
 const map=mapping(q);if(!map)throw Error('زوايا غير صالحة');
 const dist=(a,b)=>Math.hypot((a[0]-b[0])*s.width,(a[1]-b[1])*s.height);
 let w=(dist(q[0],q[1])+dist(q[3],q[2]))/2,h=(dist(q[0],q[3])+dist(q[1],q[2]))/2,scale=Math.min(1,(max||4200)/Math.max(w,h));w=Math.max(2,Math.round(w*scale));h=Math.max(2,Math.round(h*scale));
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),src=s.getContext('2d').getImageData(0,0,s.width,s.height).data,img=ctx.createImageData(w,h),dst=img.data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [u,v]=map(x/(w-1),y/(h-1)),fx=Math.max(0,Math.min(s.width-1,u*(s.width-1))),fy=Math.max(0,Math.min(s.height-1,v*(s.height-1))),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(s.width-1,x0+1),y1=Math.min(s.height-1,y0+1),dx=fx-x0,dy=fy-y0,p=(y*w+x)*4;for(let k=0;k<3;k++){const a=src[(y0*s.width+x0)*4+k]*(1-dx)+src[(y0*s.width+x1)*4+k]*dx,b=src[(y1*s.width+x0)*4+k]*(1-dx)+src[(y1*s.width+x1)*4+k]*dx;dst[p+k]=a*(1-dy)+b*dy}dst[p+3]=255}
 ctx.putImageData(img,0,0);return c;
}
root.ZwayaPerspective={valid,mapping,suggest,warp};
if(typeof document==='undefined'||typeof processed!=='function')return;
let pending=null;
const actions=$('cropMode').parentElement;
function button(id,label,fn){const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=fn;actions.append(b);return b}
function notify(){refresh();paintOriginal()}
const manual=button('perspectiveManual','تحديد زوايا الورقة',()=>{if(!selected||!src||selected.masks.length)return;pending=[];msg('انقر بالترتيب: أعلى يسار، أعلى يمين، أسفل يمين، أسفل يسار.');notify();oc.scrollIntoView({block:'center',inline:'nearest'})});
const auto=button('perspectiveSuggest','اقتراح حدود الورقة',()=>{if(!src||!selected||selected.masks.length)return;const c=document.createElement('canvas'),k=Math.min(1,480/Math.max(src.width,src.height));c.width=Math.max(1,Math.round(src.width*k));c.height=Math.max(1,Math.round(src.height*k));const g=c.getContext('2d');g.drawImage(src,0,0,c.width,c.height);const q=suggest(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);if(!q){pending=null;msg('لم تظهر أربعة حدود موثوقة؛ حدد الزوايا الظاهرة يدويًا أو احتفظ بالصورة.');notify();return}pending=q;msg('راجع الحدود المقترحة ثم اضغط تطبيق المنظور. لا يُقص شيء تلقائيًا.');notify()});
const apply=button('perspectiveApply','تطبيق المنظور',()=>{if(!selected||!src||!pending||!mapping(pending)||selected.masks.length)return;selected.quad=pending.map(p=>[...p]);pending=null;edit();selected.note='تصحيح منظور — تحقق من المحتوى';refresh();msg('تم تصحيح منظور الورقة؛ راجع النتيجة قبل الاعتماد.')});
const cancel=button('perspectiveCancel','إلغاء تحديد الزوايا',()=>{pending=null;notify();msg('أُلغي التحديد دون تغيير الورقة.')});
const clear=button('perspectiveClear','إلغاء تصحيح المنظور',()=>{if(!selected)return;pending=null;delete selected.quad;edit();msg('أعيد القص السابق دون تغيير الأصل.')});
const oldProcessed=processed;processed=function(s,it,max=0){if(!it.quad)return oldProcessed(s,it,max);const c=warp(s,it.quad,max);try{return oldProcessed(c,{...it,crop:full(),masks:[]},max)}finally{c.width=c.height=1}};
const oldPaint=paintOriginal;paintOriginal=function(){oldPaint();if(!selected||!src)return;const q=pending||selected.quad;if(!q?.length)return;const g=oc.getContext('2d');g.strokeStyle='#0a9a70';g.lineWidth=Math.max(2,oc.width/220);g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0]*oc.width,p[1]*oc.height):g.moveTo(p[0]*oc.width,p[1]*oc.height));if(q.length===4)g.closePath();g.stroke();q.forEach((p,i)=>{g.fillStyle='#0a9a70';g.beginPath();g.arc(p[0]*oc.width,p[1]*oc.height,Math.max(5,oc.width/100),0,Math.PI*2);g.fill();g.fillStyle='#fff';g.font=Math.max(10,oc.width/70)+'px Arial';g.fillText(String(i+1),p[0]*oc.width+6,p[1]*oc.height-5)})};
const oldSelect=select;select=async function(it){pending=null;return oldSelect(it)};
const oldRefresh=refresh;refresh=function(){oldRefresh();if(!selected)pending=null;const locked=busy||!selected||!src,has=!!selected?.quad,drawing=pending!==null,masked=!!selected?.masks.length;manual.disabled=auto.disabled=locked||masked;apply.disabled=locked||!mapping(pending)||masked;cancel.disabled=locked||!drawing;clear.disabled=locked||!has;for(const id of ['cropMode','maskMode','apply','undoMask','same','saveCrop'])if(has||drawing)$(id).disabled=true;if(drawing)for(const id of ['pdf','print','approve','approveAll','rotate','reset','auto','applyCrop'])$(id).disabled=true};
for(const ev of ['pointerdown','pointermove','pointerup','pointercancel'])oc.addEventListener(ev,e=>{if(pending===null&&!selected?.quad)return;e.stopImmediatePropagation();e.preventDefault();if(ev==='pointerdown'&&pending!==null&&!busy&&src&&pending.length<4){pending.push(point(e));notify();if(pending.length===4)msg(mapping(pending)?'راجع الزوايا ثم اضغط تطبيق المنظور.':'ترتيب الزوايا غير صالح؛ أعد التحديد.')}},true);
refresh();
})(globalThis);
