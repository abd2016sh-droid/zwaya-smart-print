'use strict';
(()=>{
const MAX_ARCHIVE=256*1024*1024, MAX_TOTAL=256*1024*1024, MAX_FILE=40*1024*1024, MAX_ENTRIES=2000, MAX_FILES=200;
const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',avif:'image/avif',tif:'image/tiff',tiff:'image/tiff',heic:'image/heic',heif:'image/heif',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const ext=s=>s.split('.').pop().toLowerCase(), isZip=f=>/\.zip$/i.test(f.name)||['application/zip','application/x-zip-compressed'].includes(f.type);
const accepted=(name,mode)=>Object.hasOwn(types,ext(name))&&(mode==='drive'||types[ext(name)].startsWith('image/')||(mode==='print'&&ext(name)==='pdf'));
const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function invalid(){throw Error('ملف ZIP تالف أو غير مدعوم.')}
async function unpack(file,mode,budget){
 if(file.size>MAX_ARCHIVE)throw Error('حجم ZIP يتجاوز 256 ميغابايت.');
 const tailOffset=Math.max(0,file.size-65557),tail=new DataView(await file.slice(tailOffset).arrayBuffer());
 let end=-1;for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){end=i;break}if(end<0)invalid();
 const count=tail.getUint16(end+10,true),size=tail.getUint32(end+12,true),offset=tail.getUint32(end+16,true);
 if(tail.getUint16(end+4,true)||tail.getUint16(end+6,true)||tail.getUint16(end+8,true)!==count||count===65535||size===0xffffffff||offset===0xffffffff)throw Error('ZIP متعدد الأجزاء أو ZIP64 غير مدعوم.');
 if(count>MAX_ENTRIES||size>16*1024*1024||offset+size>tailOffset+end)invalid();
 const buf=await file.slice(offset,offset+size).arrayBuffer(),d=new DataView(buf),bytes=new Uint8Array(buf),entries=[];let p=0,ignored=0;
 for(let i=0;i<count;i++){
  if(p+46>d.byteLength||d.getUint32(p,true)!==0x02014b50)invalid();
  const flag=d.getUint16(p+8,true),method=d.getUint16(p+10,true),checksum=d.getUint32(p+16,true),packed=d.getUint32(p+20,true),length=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),disk=d.getUint16(p+34,true),attrs=d.getUint32(p+38,true),local=d.getUint32(p+42,true),next=p+46+nl+xl+cl;
  if(next>d.byteLength||disk||local===0xffffffff||packed===0xffffffff||length===0xffffffff)invalid();
  const name=new TextDecoder('utf-8').decode(bytes.subarray(p+46,p+46+nl)).replaceAll('\\','/'),parts=name.split('/'),leaf=parts.at(-1);
  p=next;
  if(!leaf||parts.includes('__MACOSX')||leaf.startsWith('.')||((attrs>>>16)&0xf000)===0xa000||!accepted(leaf,mode)){ignored++;continue}
  if(flag&1||flag&64)throw Error('ZIP محمي بكلمة مرور غير مدعوم.');
  if(method!==0&&method!==8)throw Error('طريقة ضغط ZIP غير مدعومة.');
  if(length>MAX_FILE||budget.total+length>MAX_TOTAL||budget.count>=MAX_FILES)throw Error('تجاوز حد الاستيراد: 200 ملف، 40 ميغابايت للملف، 256 ميغابايت للطلب.');
  budget.total+=length;budget.count++;
  if(local+30>offset)invalid();
  entries.push({leaf,flag,method,checksum,packed,length,local});
 }
 const files=[];
 for(const e of entries){
  const h=new DataView(await file.slice(e.local,e.local+30).arrayBuffer());
  if(h.byteLength!==30||h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==e.method||(h.getUint16(6,true)&1))invalid();
  const start=e.local+30+h.getUint16(26,true)+h.getUint16(28,true);
  if(start+e.packed>offset)invalid();
  const blob=file.slice(start,start+e.packed);let out;
  if(e.method===0){if(e.packed!==e.length)invalid();out=new Uint8Array(await blob.arrayBuffer())}
  else{
   if(typeof DecompressionStream!=='function')throw Error('حدّث Chrome أو Edge لدعم فك ZIP.');
   const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   out=new Uint8Array(e.length);let pos=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;if(pos+value.length>out.length)invalid();out.set(value,pos);pos+=value.length}if(pos!==out.length)invalid()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  }
  if(crc(out)!==e.checksum)invalid();
  const clean=e.leaf.replace(/[\u0000-\u001f\u007f]/g,'_');
  files.push(new File([out],clean,{type:types[ext(e.leaf)]}));
 }
 return {files,ignored};
}
async function expand(input,mode='print',existing=[]){
 const output=[],errors=[];let ignored=0;const budget={count:existing.length,total:existing.reduce((n,f)=>n+(f?.size||0),0)};
 for(const f of input){
  if(!isZip(f)){if(!accepted(f.name,mode)&&!(mode==='print'&&f.type.startsWith('image/'))){ignored++;continue}if(budget.count>=MAX_FILES||budget.total+f.size>MAX_TOTAL){errors.push(f.name+': تجاوز حد الطلب');continue}output.push(f);budget.count++;budget.total+=f.size;continue}
  const before={...budget};try{const r=await unpack(f,mode,budget);output.push(...r.files);ignored+=r.ignored;if(!r.files.length)errors.push(f.name+': لا توجد ملفات مدعومة')}catch(e){Object.assign(budget,before);errors.push(f.name+': '+(e.message||'تعذر فك الضغط'))}
 }
 return {files:output,ignored,errors};
}
window.ZwayaZip={expand,isZip};
})();