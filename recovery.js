'use strict';
(function(root){
function correct(data,w,h,mode){
 if(!['clean','ink','scan-gray'].includes(mode)||!w||!h)return data;
 const scale=Math.min(1,320/Math.max(w,h)),gw=Math.max(1,Math.round(w*scale)),gh=Math.max(1,Math.round(h*scale)),n=gw*gh;
 const radius=Math.max(1,Math.round(Math.min(gw,gh)*.018));
 function pass(a,r,axis,max){const b=new Float32Array(n);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let v=max?0:255;for(let k=-r;k<=r;k++){const xx=axis===0?Math.max(0,Math.min(gw-1,x+k)):x,yy=axis===1?Math.max(0,Math.min(gh-1,y+k)):y;v=max?Math.max(v,a[yy*gw+xx]):Math.min(v,a[yy*gw+xx])}b[y*gw+x]=v}return b}
 const fields=[];
 for(let c=0;c<3;c++){const a=new Float32Array(n);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let sum=0,count=0;for(let yy=Math.floor(y*h/gh);yy<Math.max(Math.floor(y*h/gh)+1,Math.floor((y+1)*h/gh));yy++)for(let xx=Math.floor(x*w/gw);xx<Math.max(Math.floor(x*w/gw)+1,Math.floor((x+1)*w/gw));xx++){sum+=data[(yy*w+xx)*4+c];count++}a[y*gw+x]=sum/count}fields.push(pass(pass(pass(pass(a,radius,0,true),radius,1,true),radius,0,false),radius,1,false))}
 const mix=mode==='ink'?.98:.9;
 for(let y=0;y<h;y++){const fy=Math.max(0,Math.min(gh-1,(y+.5)*gh/h-.5)),y0=Math.floor(fy),y1=Math.min(gh-1,y0+1),dy=fy-y0;for(let x=0;x<w;x++){const fx=Math.max(0,Math.min(gw-1,(x+.5)*gw/w-.5)),x0=Math.floor(fx),x1=Math.min(gw-1,x0+1),dx=fx-x0,p=(y*w+x)*4;let v=[0,0,0];for(let c=0;c<3;c++){const f=fields[c],bg=(f[y0*gw+x0]*(1-dx)+f[y0*gw+x1]*dx)*(1-dy)+(f[y1*gw+x0]*(1-dx)+f[y1*gw+x1]*dx)*dy;const ratio=data[p+c]/Math.max(55,bg);const q=Math.min(255,250*Math.pow(Math.max(0,ratio),mode==='ink'?1.55:1.15));v[c]=Math.round(data[p+c]*(1-mix)+q*mix)}if(mode==='scan-gray'){const q=Math.round(.2126*v[0]+.7152*v[1]+.0722*v[2]);v=[q,q,q]}for(let c=0;c<3;c++)data[p+c]=v[c]}}
 return data;
}
root.ZwayaRecovery={correct};
if(typeof document!=='undefined'&&typeof processed==='function'){const previous=processed;processed=function(s,it,max=0){const c=previous(s,it,max),mode=$('enhance').value;if(!['clean','ink','scan-gray'].includes(mode))return c;const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height);correct(d.data,c.width,c.height,mode);g.putImageData(d,0,0);return c}}
})(globalThis);
