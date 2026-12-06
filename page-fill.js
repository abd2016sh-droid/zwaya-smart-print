'use strict';
(()=>{
const mm=72/25.4, sizes={A4:[210,297],A3:[297,420],A5:[148,210]};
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
const enabled=()=>mode.value==='smart';
window.ZwayaPageFill={bounds,trim,layout,enabled};
function draw(){
 if(!selected||!src){preview.hidden=true;note.textContent='';return}
 preview.hidden=false;
 const c=trim(rc,enabled()),p=layout(c.width,c.height,$('paper').value,$('orientation').value,margin.value);
 const k=360/Math.max(p.pw,p.ph);preview.width=Math.round(p.pw*k);preview.height=Math.round(p.ph*k);
 const g=preview.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,preview.width,preview.height);g.drawImage(c,p.x*k,p.y*k,p.dw*k,p.dh*k);
 g.strokeStyle='#d2d2d2';g.strokeRect(.5,.5,preview.width-1,preview.height-1);
 note.textContent='معاينة تقريبية — استغلال مساحة الورقة '+Math.round(p.coverage)+'٪. لا تمديد ولا قص للمحتوى.'+(enabled()?' تزال الهوامش البيضاء الصرفة فقط عند وجودها.':'');
 if(c!==rc)c.width=c.height=1;
}
const oldPaint=paintResult;paintResult=function(){oldPaint();draw()};
const oldRefresh=refresh;refresh=function(){oldRefresh();mode.disabled=busy;if(!selected||!src){preview.hidden=true;preview.width=preview.height=1;note.textContent=''}};
mode.addEventListener('change',()=>{if(enabled()&&Number(margin.value)===5)margin.value='2';else if(!enabled()&&Number(margin.value)===2)margin.value='5';draw()});
for(const id of ['paper','orientation','margin'])$(id).addEventListener('input',draw);
refresh();
})();