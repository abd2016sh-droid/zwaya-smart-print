'use strict';
(()=>{
const mm=72/25.4, sizes={A4:[210,297],A3:[297,420],A5:[148,210]};
// Conservative detector on the unenhanced crop. Only continuous uniform edge bands with a light separating strip qualify.
function edgeBounds(c,x=0,y=0,w=c.width,h=c.height){
 const full={x,y,w,h,edges:[0,0,0,0]};
 if(w<80||h<80||w*h>24000000)return full;
 const g=c.getContext('2d'),depth=Math.min(96,Math.floor(Math.min(w,h)*.055)),gap=Math.max(3,Math.ceil(Math.min(w,h)*.008));
 if(depth<4)return full;
 function inspect(side){
  const vertical=side===0||side===2,span=vertical?h:w,reverse=side===2||side===3,n=depth+gap;
  const a=g.getImageData(vertical?(reverse?x+w-n:x):x,vertical?y:(reverse?y+h-n:y),vertical?n:w,vertical?h:n).data;
  const at=(d,j)=>{const v=reverse?n-1-d:d;return 4*(vertical?j*n+v:v*span+j)};
  const lo=Math.floor(span*.06),hi=span-lo;
  const dark=p=>Math.max(a[p],a[p+1],a[p+2])<=110&&a[p+3]===255;
  const light=p=>Math.min(a[p],a[p+1],a[p+2])>=165&&a[p+3]===255;
  let count=0,ref=null;
  for(let d=0;d<=depth;d++){
   let mn=[255,255,255],mx=[0,0,0],ok=true;
   for(let j=lo;j<hi;j++){const p=at(d,j);if(!dark(p)){ok=false;break}for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],a[p+k]);mx[k]=Math.max(mx[k],a[p+k])}}
   if(!ok||mx.some((v,k)=>v-mn[k]>24))break;
   const avg=mn.map((v,k)=>(v+mx[k])/2);
   if(ref&&avg.some((v,k)=>Math.abs(v-ref[k])>20))break;
   ref=ref||avg;count++;
  }
  if(count<Math.max(3,Math.ceil(Math.min(w,h)*.003))||count>depth)return {count:0};
  for(let d=count;d<count+gap;d++)for(let j=lo;j<hi;j++)if(!light(at(d,j)))return {count:0};
  // Validate the full span after other candidate edge strips are accounted for.
  return {count,check:(start,end)=>{for(let d=0;d<count;d++)for(let j=start;j<end;j++){const p=at(d,j);if(!dark(p)||[0,1,2].some(k=>Math.abs(a[p+k]-ref[k])>30))return false}for(let d=count;d<count+gap;d++)for(let j=start;j<end;j++)if(!light(at(d,j)))return false;return true}};
 }
 try{
  const s=[0,1,2,3].map(inspect),q=s.map(v=>v.count);
  // A complete, similarly thick perimeter could be an intentional printed frame.
  if(q.every(Boolean)&&Math.max(...q)<=Math.min(...q)*1.6)return full;
  for(let pass=0;pass<4;pass++){let changed=false;for(let i=0;i<4;i++){if(!q[i])continue;const v=i%2===0,start=q[v?1:0],end=(v?h:w)-q[v?3:2];if(!s[i].check(start,end)){q[i]=0;changed=true}}if(!changed)break}
  return {x:x+q[0],y:y+q[1],w:w-q[0]-q[2],h:h-q[1]-q[3],edges:q};
 }catch{return full}
}
function bounds(c,enabled){
 const w=c.width,h=c.height,full={x:0,y:0,w,h};
 if(!enabled||w*h>24000000||w<20||h<20)return full;
 let l=w,r=-1,t=h,b=-1;
 try{
 const g=c.getContext('2d');
 for(let y=0;y<h;y+=64){
 const rows=Math.min(64,h-y),d=g.getImageData(0,y,w,rows).data;
 for(let j=0;j<rows;j++)for(let x=0;x<w;x++){
 const p=(j*w+x)*4;
 if(d[p]!==255||d[p+1]!==255||d[p+2]!==255||d[p+3]!==255){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y+j);b=Math.max(b,y+j)}
 }}
 }catch{return full}
 if(r<l||b<t)return full;
 // Only exactly white outer pixels may be removed. Retain a safety border and cap trimming at 15% per side.
 const px=Math.max(3,Math.ceil(w*.015)),py=Math.max(3,Math.ceil(h*.015));
 const x=Math.min(Math.floor(w*.15),Math.max(0,l-px)),y=Math.min(Math.floor(h*.15),Math.max(0,t-py));
 const right=Math.max(w-Math.floor(w*.15),Math.min(w,r+1+px)),bottom=Math.max(h-Math.floor(h*.15),Math.min(h,b+1+py));
 return {x,y,w:right-x,h:bottom-y};
}
function trim(c,enabled){
 const b=bounds(c,enabled);
 if(b.x===0&&b.y===0&&b.w===c.width&&b.h===c.height)return c;
 const out=document.createElement('canvas');out.width=b.w;out.height=b.h;
 out.getContext('2d').drawImage(c,b.x,b.y,b.w,b.h,0,0,b.w,b.h);
 return out;
}
function layout(w,h,paper,orient,marginMm){
 const base=sizes[paper]||sizes.A4,land=orient==='landscape'||(orient==='auto'&&w>h);
 const [pw,ph]=(land?[base[1],base[0]]:base).map(v=>v*mm);
 const m=Math.min(25,Math.max(0,Number(marginMm)||0))*mm;
 const scale=Math.min((pw-2*m)/w,(ph-2*m)/h);
 const dw=w*scale,dh=h*scale;
 return {pw,ph,dw,dh,x:(pw-dw)/2,y:(ph-dh)/2,coverage:100*dw*dh/(pw*ph)};
}
const mode=$('pageFill'),margin=$('margin'),preview=$('pagePreview'),note=$('pageFillInfo');
const enabled=()=>mode.value!=='fit';
const edgesEnabled=()=>mode.value==='edges';
window.ZwayaPageFill={bounds,trim,layout,enabled,edgeBounds,edgesEnabled};
function draw(){
 if(!selected||!src){preview.hidden=true;note.textContent='';return}
 preview.hidden=false;
 const c=trim(rc,enabled()),p=layout(c.width,c.height,$('paper').value,$('orientation').value,margin.value);
 const k=360/Math.max(p.pw,p.ph);preview.width=Math.round(p.pw*k);preview.height=Math.round(p.ph*k);
 const g=preview.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,preview.width,preview.height);g.drawImage(c,p.x*k,p.y*k,p.dw*k,p.dh*k);
 g.strokeStyle='#d2d2d2';g.strokeRect(.5,.5,preview.width-1,preview.height-1);
 note.textContent='معاينة تقريبية — استغلال مساحة الورقة '+Math.round(p.coverage)+'٪. تكبير متناسب؛ راجع النتيجة قبل الطباعة.'+(edgesEnabled()?' تنظيف الحواف محافظ؛ استعمل الاحتواء الكامل إذا كان الإطار مقصودًا.':enabled()?' تزال الهوامش البيضاء الصرفة فقط عند وجودها.':'');
 if(c!==rc)c.width=c.height=1;
}
const oldPaint=paintResult;paintResult=function(){oldPaint();draw()};
const oldRefresh=refresh;refresh=function(){oldRefresh();mode.disabled=busy;if(!selected||!src){preview.hidden=true;preview.width=preview.height=1;note.textContent=''}};
let automaticMargin=false;
mode.addEventListener('change',()=>{if(enabled()&&Number(margin.value)===5){margin.value='2';automaticMargin=true}else if(!enabled()&&automaticMargin){margin.value='5';automaticMargin=false}for(const it of items)it.approved=false;refresh();paintResult()});
margin.addEventListener('input',()=>{automaticMargin=false});
for(const id of ['paper','orientation','margin'])$(id).addEventListener('input',draw);
refresh();
})();