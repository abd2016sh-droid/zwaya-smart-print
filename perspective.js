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
// Adaptive paper detection for phone photos: brightness is judged relative to the photo (Otsu),
// the sheet may run past the frame, and shadows inside the sheet are bridged by the convex hull.
// Returns {quad, hull} in normalized coordinates, or null when the result is not trustworthy.
function paper(data,w,h){
 if(w<32||h<32)return null;
 const n=w*h,L=new Uint8Array(n),hist=new Float64Array(256);
 for(let i=0;i<n;i++){const j=i*4,r=data[j],g=data[j+1],b=data[j+2],v=Math.round(.299*r+.587*g+.114*b);L[i]=v;hist[v]++}
 let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sb=0,wb=0,best=-1,T=128;
 for(let t=0;t<256;t++){wb+=hist[t];if(!wb)continue;const wf=n-wb;if(!wf)break;sb+=t*hist[t];const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);if(v>best){best=v;T=t}}
 T=Math.max(T+1,90);
 let m=new Uint8Array(n);for(let i=0;i<n;i++){const j=i*4,r=data[j],g=data[j+1],b=data[j+2];if(L[i]>=T&&Math.max(r,g,b)-Math.min(r,g,b)<=70)m[i]=1}
 const r=Math.max(1,Math.round(Math.min(w,h)*.012));
 const box=(a,max)=>{const t=new Uint8Array(n),o=new Uint8Array(n);for(let y=0;y<h;y++){let c=0;const row=y*w;for(let x=-r;x<w+r;x++){if(x+r<w&&x+r>=0)c+=a[row+x+r]?1:0;if(x-r-1>=0&&x-r-1<w)c-=a[row+x-r-1]?1:0;if(x>=0&&x<w){const span=Math.min(w-1,x+r)-Math.max(0,x-r)+1;t[row+x]=max?(c>0?1:0):(c===span?1:0)}}}
  for(let x=0;x<w;x++){let c=0;for(let y=-r;y<h+r;y++){if(y+r<h&&y+r>=0)c+=t[(y+r)*w+x];if(y-r-1>=0&&y-r-1<h)c-=t[(y-r-1)*w+x];if(y>=0&&y<h){const span=Math.min(h-1,y+r)-Math.max(0,y-r)+1;o[y*w+x]=max?(c>0?1:0):(c===span?1:0)}}}return o};
 const raw=m;m=box(box(m,true),false);m=box(box(m,false),true); // close strokes, then drop small bright specks glued to the edge
 const lab=new Int32Array(n),queue=new Int32Array(n);let bestLab=0,bestN=0,id=0;
 for(let i=0;i<n;i++){if(!m[i]||lab[i])continue;id++;let head=0,tail=1;queue[0]=i;lab[i]=id;while(head<tail){const j=queue[head++],x=j%w;if(x>0&&m[j-1]&&!lab[j-1]){lab[j-1]=id;queue[tail++]=j-1}if(x<w-1&&m[j+1]&&!lab[j+1]){lab[j+1]=id;queue[tail++]=j+1}if(j>=w&&m[j-w]&&!lab[j-w]){lab[j-w]=id;queue[tail++]=j-w}if(j<n-w&&m[j+w]&&!lab[j+w]){lab[j+w]=id;queue[tail++]=j+w}}if(tail>bestN){bestN=tail;bestLab=id}}
 if(bestN<n*.18)return null;
 // A sheet carries writing: strokes are the gaps that closing filled inside it. Skies and walls do not.
 let ink=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-2;x++){const i=y*w+x;if(lab[i]!==bestLab)continue;const j=i*4,sat=Math.max(data[j],data[j+1],data[j+2])-Math.min(data[j],data[j+1],data[j+2]);if(Math.abs(L[i-1]-L[i+2])>22||Math.abs(L[i-w]-L[i+w])>22||(!raw[i]&&sat>45))ink++}const inkRatio=ink/bestN;if(inkRatio<.03||inkRatio>.35)return null;
 const pts=[];for(let y=0;y<h;y++){let a=-1,b=-1;for(let x=0;x<w;x++)if(lab[y*w+x]===bestLab){if(a<0)a=x;b=x}if(a>=0){pts.push([a,y]);pts.push([b+1,y])}}
 // Close the pixel footprint: rows cover [y,y+1).
 const P=[];for(const [x,y] of pts){P.push([x,y]);P.push([x,y+1])}
 const hull=convex(P);if(hull.length<3)return null;
 const area=poly=>{let a=0;for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p[0]*q[1]-p[1]*q[0]}return Math.abs(a)/2};
 const hullArea=area(hull);if(bestN/hullArea<.6||hullArea<n*.2)return null;
 let quad=reduce(hull,w,h);if(!quad)return null;quad=refine(quad,hull)||quad;
 const qa=area(quad);if(qa>hullArea*1.2)return null;
 const norm=p=>[Math.max(0,Math.min(1,p[0]/w)),Math.max(0,Math.min(1,p[1]/h))];
 const cx=quad.reduce((s,p)=>s+p[0],0)/4,cy=quad.reduce((s,p)=>s+p[1],0)/4;
 let q=quad.map(norm).sort((a,b)=>Math.atan2(a[1]-cy/h,a[0]-cx/w)-Math.atan2(b[1]-cy/h,b[0]-cx/w));
 const k=q.reduce((bi,p,i)=>p[0]+p[1]<q[bi][0]+q[bi][1]?i:bi,0);q=q.slice(k).concat(q.slice(0,k));
 if(!valid(q)||!mapping(q))return null;
 const full=area(q)>.975&&hullArea/n>.975;
 // Length of hull boundary lying on the frame border: the sheet runs past the photo there.
 let per=0,onFrame=0;for(let i=0;i<hull.length;i++){const a=hull[i],b=hull[(i+1)%hull.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);per+=len;const e=(x,lim)=>Math.abs(x-lim)<=1.5;if((e(a[0],0)&&e(b[0],0))||(e(a[0],w)&&e(b[0],w))||(e(a[1],0)&&e(b[1],0))||(e(a[1],h)&&e(b[1],h)))onFrame+=len}
 return {quad:q,hull:hull.map(norm),full,inside:onFrame<=per*.03,ink:inkRatio};
}
// Fit each side as a straight line through the hull edges running along it (length-weighted,
// total least squares), then intersect neighbouring sides. Tolerates small bumps at corners.
function refine(quad,hull){
 const lines=[];
 for(let k=0;k<4;k++){const a=quad[k],b=quad[(k+1)%4],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(!len)return null;const ux=dx/len,uy=dy/len,tol=Math.max(3,len*.04);
  let W=0,mx=0,my=0;const seg=[];
  for(let i=0;i<hull.length;i++){const p=hull[i],q=hull[(i+1)%hull.length],ex=q[0]-p[0],ey=q[1]-p[1],el=Math.hypot(ex,ey);if(el<1)continue;if(Math.abs(ex*uy-ey*ux)/el>.17)continue;
   const d1=Math.abs((p[0]-a[0])*uy-(p[1]-a[1])*ux),d2=Math.abs((q[0]-a[0])*uy-(q[1]-a[1])*ux);if(d1>tol||d2>tol)continue;seg.push([p,q,el]);W+=el;mx+=(p[0]+q[0])/2*el;my+=(p[1]+q[1])/2*el}
  if(W<len*.25)return null;mx/=W;my/=W;let sxx=0,syy=0,sxy=0;
  for(const [p,q,el] of seg)for(const r of [p,q]){const x=r[0]-mx,y=r[1]-my;sxx+=x*x*el;syy+=y*y*el;sxy+=x*y*el}
  const th=.5*Math.atan2(2*sxy,sxx-syy);lines.push([mx,my,Math.cos(th),Math.sin(th)])}
 const out=[];for(let k=0;k<4;k++){const [x1,y1,a1,b1]=lines[(k+3)%4],[x2,y2,a2,b2]=lines[k],den=a1*b2-b1*a2;if(Math.abs(den)<1e-6)return null;const t=((x2-x1)*b2-(y2-y1)*a2)/den;out.push([x1+t*a1,y1+t*b1])}
 for(let k=0;k<4;k++)if(Math.hypot(out[k][0]-quad[k][0],out[k][1]-quad[k][1])>Math.hypot(quad[k][0]-quad[(k+2)%4][0],quad[k][1]-quad[(k+2)%4][1])*.15)return null;
 return out;
}
function convex(P){
 const pts=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],hi=[];
 for(const p of pts){while(lo.length>=2&&cross(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
 for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(hi.length>=2&&cross(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p)}
 lo.pop();hi.pop();return lo.concat(hi);
}
// Reduce a convex polygon to 4 corners by repeatedly replacing the edge whose removal (extending its
// neighbours to their intersection) adds the least area, so the sheet stays inside the quadrilateral.
function reduce(poly,w,h){
 let p=poly.slice();
 const tri=(a,b,c)=>Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
 const meet=(a,b,c,d)=>{const r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-9)return null;const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den;return t<1?null:[a[0]+t*r[0],a[1]+t*r[1]]};
 const inside=x=>x[0]>=-w*.08&&x[0]<=w*1.08&&x[1]>=-h*.08&&x[1]<=h*1.08;
 while(p.length>4){
  const N=p.length;let bi=-1,bc=Infinity,bx=null;
  for(let i=0;i<N;i++){const a=p[(i-1+N)%N],b=p[i],c=p[(i+1)%N],d=p[(i+2)%N],x=meet(a,b,d,c);if(!x||!inside(x))continue;const cost=tri(b,x,c);if(cost<bc){bc=cost;bi=i;bx=x}}
  if(bi<0){let vi=0,vc=Infinity;for(let i=0;i<N;i++){const c=tri(p[(i-1+N)%N],p[i],p[(i+1)%N]);if(c<vc){vc=c;vi=i}}p.splice(vi,1);continue}
  const N2=p.length;p[bi]=bx;p.splice((bi+1)%N2,1);
 }
 return p.length===4?p:null;
}
function warp(s,q,max){
 const map=mapping(q);if(!map)throw Error('زوايا غير صالحة');
 const dist=(a,b)=>Math.hypot((a[0]-b[0])*s.width,(a[1]-b[1])*s.height);
 let w=(dist(q[0],q[1])+dist(q[3],q[2]))/2,h=(dist(q[0],q[3])+dist(q[1],q[2]))/2,scale=Math.min(1,(max||4200)/Math.max(w,h));w=Math.max(2,Math.round(w*scale));h=Math.max(2,Math.round(h*scale));
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),src=s.getContext('2d').getImageData(0,0,s.width,s.height).data,img=ctx.createImageData(w,h),dst=img.data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [u,v]=map(x/(w-1),y/(h-1)),fx=Math.max(0,Math.min(s.width-1,u*(s.width-1))),fy=Math.max(0,Math.min(s.height-1,v*(s.height-1))),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(s.width-1,x0+1),y1=Math.min(s.height-1,y0+1),dx=fx-x0,dy=fy-y0,p=(y*w+x)*4;for(let k=0;k<3;k++){const a=src[(y0*s.width+x0)*4+k]*(1-dx)+src[(y0*s.width+x1)*4+k]*dx,b=src[(y1*s.width+x0)*4+k]*(1-dx)+src[(y1*s.width+x1)*4+k]*dx;dst[p+k]=a*(1-dy)+b*dy}dst[p+3]=255}
 ctx.putImageData(img,0,0);return c;
}
root.ZwayaPerspective={valid,mapping,suggest,paper,warp};
if(typeof document==='undefined'||typeof processed!=='function')return;
let pending=null,pendingHull=null;
const actions=$('cropMode').parentElement;
function button(id,label,fn){const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=fn;actions.append(b);return b}
function notify(){refresh();paintOriginal()}
const manual=button('perspectiveManual','تحديد زوايا الورقة',()=>{if(!selected||!src||selected.masks.length)return;pending=[];pendingHull=null;msg('انقر بالترتيب: أعلى يسار، أعلى يمين، أسفل يمين، أسفل يسار.');notify();oc.scrollIntoView({block:'center',inline:'nearest'})});
const auto=button('perspectiveSuggest','اقتراح حدود الورقة',()=>{if(!src||!selected||selected.masks.length)return;const c=document.createElement('canvas'),k=Math.min(1,480/Math.max(src.width,src.height));c.width=Math.max(1,Math.round(src.width*k));c.height=Math.max(1,Math.round(src.height*k));const g=c.getContext('2d');g.drawImage(src,0,0,c.width,c.height);let q=suggest(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);if(!q){const r=paper(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);if(r&&!r.full&&r.inside){q=r.quad;pendingHull=r.hull}else if(r&&!r.full){pending=null;msg('الورقة تتجاوز إطار الصورة فلا تظهر زواياها الأربع؛ لا يُصحَّح المنظور تلقائيًا تجنبًا لتشويه المحتوى. حدد الزوايا يدويًا إن كانت ظاهرة.');notify();return}}if(!q){pending=null;msg('لم تظهر أربعة حدود موثوقة؛ حدد الزوايا الظاهرة يدويًا أو احتفظ بالصورة.');notify();return}pending=q;msg('راجع الحدود المقترحة ثم اضغط تطبيق المنظور. لا يُقص شيء تلقائيًا.');notify()});
const apply=button('perspectiveApply','تطبيق المنظور',()=>{if(!selected||!src||!pending||!mapping(pending)||selected.masks.length)return;selected.quad=pending.map(p=>[...p]);if(pendingHull)selected.hull=pendingHull;pending=null;pendingHull=null;edit();selected.note='تصحيح منظور — تحقق من المحتوى';refresh();msg('تم تصحيح منظور الورقة؛ راجع النتيجة قبل الاعتماد.')});
const cancel=button('perspectiveCancel','إلغاء تحديد الزوايا',()=>{pending=null;pendingHull=null;notify();msg('أُلغي التحديد دون تغيير الورقة.')});
const clear=button('perspectiveClear','إلغاء تصحيح المنظور',()=>{if(!selected)return;pending=null;delete selected.quad;edit();msg('أعيد القص السابق دون تغيير الأصل.')});
// Hide what lies outside the detected sheet (keyboard, desk) without moving any pixel of the sheet.
function whiten(s,hull){const c=document.createElement('canvas');c.width=s.width;c.height=s.height;const g=c.getContext('2d');g.drawImage(s,0,0);g.fillStyle='#fff';g.beginPath();g.rect(0,0,c.width,c.height);hull.forEach((p,i)=>i?g.lineTo(p[0]*c.width,p[1]*c.height):g.moveTo(p[0]*c.width,p[1]*c.height));g.closePath();g.fill('evenodd');return c}
function sample(im){const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,k=Math.min(1,480/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,c.width,c.height);return paper(g.getImageData(0,0,c.width,c.height).data,c.width,c.height)}
const oldDetect=detect;detect=function(im){const d=oldDetect(im),f=full();if(d.crop.some((v,i)=>v!==f[i])||/صفحة كاملة/.test(d.note))return d;let r=null;try{r=sample(im)}catch{}if(!r||r.full)return d;
 const xs=r.hull.map(p=>p[0]),ys=r.hull.map(p=>p[1]),pad=.004,crop=[Math.max(0,Math.min(...xs)-pad),Math.max(0,Math.min(...ys)-pad),Math.min(1,Math.max(...xs)+pad),Math.min(1,Math.max(...ys)+pad)];
 return {crop,hull:r.hull,note:r.inside?'أُخفيت الخلفية حول الورقة — إن كانت مائلة استخدم اقتراح حدود الورقة':'أُخفيت الخلفية حول الورقة دون تغيير المحتوى — الورقة تتجاوز إطار الصورة، راجع الحدود'}};
const baseProcessed=processed;processed=function(s,it,max=0){if(!it.hull?.length)return baseProcessed(s,it,max);const c=whiten(s,it.hull);try{return baseProcessed(c,it,max)}finally{c.width=c.height=1}};
const oldProcessed=processed;processed=function(s,it,max=0){if(!it.quad)return oldProcessed(s,it,max);const w0=it.hull?.length?whiten(s,it.hull):s,c=warp(w0,it.quad,max);if(w0!==s)w0.width=w0.height=1;try{return oldProcessed(c,{...it,crop:full(),masks:[],hull:null},max)}finally{c.width=c.height=1}};
const oldPaint=paintOriginal;paintOriginal=function(){oldPaint();if(!selected||!src)return;const hl=selected.hull;if(hl?.length&&!pending){const g=oc.getContext('2d');g.save();g.setLineDash([Math.max(6,oc.width/90),Math.max(4,oc.width/140)]);g.strokeStyle='#1f6fd1';g.lineWidth=Math.max(2,oc.width/300);g.beginPath();hl.forEach((p,i)=>i?g.lineTo(p[0]*oc.width,p[1]*oc.height):g.moveTo(p[0]*oc.width,p[1]*oc.height));g.closePath();g.stroke();g.restore()}const q=pending||selected.quad;if(!q?.length)return;const g=oc.getContext('2d');g.strokeStyle='#0a9a70';g.lineWidth=Math.max(2,oc.width/220);g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0]*oc.width,p[1]*oc.height):g.moveTo(p[0]*oc.width,p[1]*oc.height));if(q.length===4)g.closePath();g.stroke();q.forEach((p,i)=>{g.fillStyle='#0a9a70';g.beginPath();g.arc(p[0]*oc.width,p[1]*oc.height,Math.max(5,oc.width/100),0,Math.PI*2);g.fill();g.fillStyle='#fff';g.font=Math.max(10,oc.width/70)+'px Arial';g.fillText(String(i+1),p[0]*oc.width+6,p[1]*oc.height-5)})};
const oldSelect=select;select=async function(it){pending=null;pendingHull=null;return oldSelect(it)};
const oldRefresh=refresh;refresh=function(){oldRefresh();if(!selected)pending=null;const locked=busy||!selected||!src,has=!!selected?.quad,drawing=pending!==null,masked=!!selected?.masks.length;manual.disabled=auto.disabled=locked||masked;apply.disabled=locked||!mapping(pending)||masked;cancel.disabled=locked||!drawing;clear.disabled=locked||!has;for(const id of ['cropMode','maskMode','apply','undoMask','same','saveCrop'])if(has||drawing)$(id).disabled=true;if(drawing)for(const id of ['pdf','print','approve','approveAll','rotate','reset','auto','applyCrop'])$(id).disabled=true};
for(const ev of ['pointerdown','pointermove','pointerup','pointercancel'])oc.addEventListener(ev,e=>{if(pending===null&&!selected?.quad)return;e.stopImmediatePropagation();e.preventDefault();if(ev==='pointerdown'&&pending!==null&&!busy&&src&&pending.length<4){pending.push(point(e));notify();if(pending.length===4)msg(mapping(pending)?'راجع الزوايا ثم اضغط تطبيق المنظور.':'ترتيب الزوايا غير صالح؛ أعد التحديد.')}},true);
refresh();
})(globalThis);
