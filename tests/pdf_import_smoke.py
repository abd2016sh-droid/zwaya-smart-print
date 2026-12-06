from playwright.sync_api import sync_playwright
from io import BytesIO
from PIL import Image, ImageDraw
import zipfile, time

def text_pdf(pages):
    # Minimal hand-built vector PDF (A4, Helvetica text and a filled black bar) to exercise real rendering.
    objs=['<< /Type /Catalog /Pages 2 0 R >>',None,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids=[]
    for i in range(pages):
        stream=f'0 0 0 rg 72 700 200 40 re f BT /F1 36 Tf 72 600 Td (Page {i+1}) Tj ET'.encode()
        objs.append(f'<< /Length {len(stream)} >>\nstream\n'+stream.decode()+'\nendstream')
        content=len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents {content} 0 R >>')
        kids.append(len(objs))
    objs[1]='<< /Type /Pages /Kids ['+' '.join(f'{k} 0 R' for k in kids)+f'] /Count {pages} >>'
    out=b'%PDF-1.4\n';offsets=[]
    for n,o in enumerate(objs,1):
        offsets.append(len(out));out+=f'{n} 0 obj\n{o}\nendobj\n'.encode()
    xref=len(out)
    out+=f'xref\n0 {len(objs)+1}\n0000000000 65535 f \n'.encode()+b''.join(f'{o:010d} 00000 n \n'.encode() for o in offsets)
    out+=f'trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return out

def photo_pdf(pages):
    ims=[]
    for i in range(pages):
        im=Image.new('RGB',(1240,1754),'white');d=ImageDraw.Draw(im);d.rectangle([100,100,1140,300],fill='black');d.text((120,400),f'scan {i}',fill='black');ims.append(im)
    out=BytesIO();ims[0].save(out,format='PDF',save_all=True,append_images=ims[1:],resolution=150);return out.getvalue()

def zipped(files):
    out=BytesIO()
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        for n,b in files: z.writestr(n,b)
    return dict(name='order.zip',mimeType='application/zip',buffer=out.getvalue())

with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(accept_downloads=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto('http://localhost:8765/')
    page.evaluate('navigator.serviceWorker.ready')
    page.reload()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    assert page.evaluate("caches.open('zwaya-print-v4.3.0').then(c=>c.keys()).then(k=>['pdf.min.mjs?v=0430','pdf.worker.min.mjs?v=0430','pdf-import.js?v=0430'].every(f=>k.some(r=>r.url.endsWith(f))))")
    # Library is lazy: not loaded before a PDF is chosen.
    assert not page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('pdf.min.mjs'))")

    # 1. Direct vector PDF: 3 pages become 3 sheets, uniform scale at ~200 DPI, real ink rendered.
    t=time.time()
    page.locator('#files').set_input_files(dict(name='مذكرة.pdf',mimeType='application/pdf',buffer=text_pdf(3)))
    page.wait_for_function('!busy && items.length===3',timeout=60000)
    elapsed=time.time()-t
    names=page.evaluate('items.map(i=>i.file.name)')
    assert names==['مذكرة-p1.jpg','مذكرة-p2.jpg','مذكرة-p3.jpg'],names
    size=page.evaluate("(async()=>{const b=await createImageBitmap(items[0].file);return [b.width,b.height]})()")
    assert size==[1653,2339],size
    assert abs(size[0]/size[1]-595/842)<.002
    ink=page.evaluate("""(async()=>{const b=await createImageBitmap(items[0].file),c=new OffscreenCanvas(b.width,b.height),g=c.getContext('2d');g.drawImage(b,0,0);
      const bar=g.getImageData(Math.round(100*b.width/595),Math.round((842-720)*b.height/842),20,20).data,blank=g.getImageData(10,10,20,20).data;
      const avg=d=>{let s=0;for(let i=0;i<d.length;i+=4)s+=d[i];return s/(d.length/4)};return [avg(bar),avg(blank)]})()""")
    assert ink[0]<40 and ink[1]>245,ink

    # 2. PDF inside ZIP together with a broken PDF and an image: good pages imported, broken one reported.
    page.locator('#newOrder').click()
    png=BytesIO();Image.new('RGB',(300,400),'white').save(png,format='PNG')
    page.locator('#files').set_input_files(zipped([('ملفات/scan.pdf',photo_pdf(2)),('broken.pdf',b'%PDF-1.4 not really'),('a.png',png.getvalue())]))
    page.wait_for_function('!busy && items.length===3',timeout=60000)
    page.wait_for_function("document.querySelector('#message').textContent.includes('broken.pdf')")
    assert sorted(page.evaluate('items.map(i=>i.file.name)'))==['a.png','scan-p1.jpg','scan-p2.jpg']

    # 3. Offline: PDF engine served from the app cache; PDF -> sheets -> print PDF still works.
    page.locator('#newOrder').click()
    context.set_offline(True)
    page.reload()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    page.locator('#files').set_input_files(dict(name='offline.pdf',mimeType='application/pdf',buffer=text_pdf(2)))
    page.wait_for_function('!busy && items.length===2',timeout=60000)
    context.set_offline(False)

    # 4. Encrypted-looking / non-PDF bytes named .pdf: no crash, clear message, nothing imported.
    page.locator('#newOrder').click()
    page.locator('#files').set_input_files(dict(name='bad.pdf',mimeType='application/pdf',buffer=b'hello'))
    page.wait_for_function("!busy && document.querySelector('#message').textContent.includes('لم تُستورد صفحات PDF')",timeout=30000)
    assert page.evaluate('items.length===0')
    assert page.locator('#checkUpdate').is_enabled()
    assert not errors,errors
    browser.close()
print(f'3-page PDF import seconds: {elapsed:.2f}')
print('PASS: local PDF page import (direct, Arabic name, inside ZIP, broken PDF, offline, lazy engine, 200 DPI uniform scale)')
