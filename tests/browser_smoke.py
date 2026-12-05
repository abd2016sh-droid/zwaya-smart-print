from playwright.sync_api import sync_playwright
import base64, re
from pathlib import Path
with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(accept_downloads=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto('http://localhost:8765/')
    assert page.evaluate('isSecureContext && !!crypto.subtle')
    page.wait_for_function("navigator.serviceWorker.controller !== null",timeout=10000) if page.evaluate("!!navigator.serviceWorker.controller") else page.evaluate("navigator.serviceWorker.ready")
    page.reload()
    page.wait_for_function("navigator.serviceWorker.controller !== null",timeout=15000)
    images=page.evaluate("""()=>Array.from({length:21},(_,i)=>{const c=document.createElement('canvas');c.width=i===20?950:740;c.height=1600;const g=c.getContext('2d');g.fillStyle='#186b63';g.fillRect(0,0,c.width,c.height);g.fillStyle='white';g.fillRect(50,200,c.width-100,900);g.fillStyle='black';g.font='24px Arial';g.fillText('Worksheet '+i,90,260);return c.toDataURL('image/png').split(',')[1]})""")
    files=[dict(name=f'page-{i}.png',mimeType='image/png',buffer=base64.b64decode(s)) for i,s in enumerate(images+images[:1]*3)]
    page.locator('#files').set_input_files(files)
    page.wait_for_function("!busy && items.length===24 && document.querySelector('#stats').textContent.includes('نسخ مطابقة: 3')",timeout=60000)
    page.locator('#removeDuplicates').click()
    page.wait_for_function('items.length===21')
    # Verify actual recovery algorithm and integration without real customer data.
    assert page.evaluate("""()=>{const w=180,h=120,a=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=(y*w+x)*4,s=x<90?.5:1;a[p]=230*s;a[p+1]=220*s;a[p+2]=210*s;a[p+3]=255;if(y===40&&x>20&&x<70){a[p]=180*s;a[p+1]=55*s;a[p+2]=60*s}}ZwayaRecovery.correct(a,w,h,'ink');const p=(40*w+35)*4,q=(65*w+35)*4,r=(65*w+145)*4;return a[q]>225&&Math.abs(a[q]-a[r])<20&&a[p]-a[p+1]>60&&a[p+3]===255}""")
    page.locator('#enhance').select_option('clean')
    page.wait_for_function('!busy')
    assert page.evaluate("typeof ZwayaRecovery.correct==='function' && items.length===21")
    page.locator('#enhance').select_option('none')
    page.wait_for_function('!busy')
    page.locator('#approve').click()
    page.locator('#saveCrop').click()
    assert page.evaluate("!!localStorage.getItem('zwaya-print-crop-v1')")
    page.locator('#applyCrop').click()
    page.wait_for_function("!busy && document.querySelector('#message').textContent.includes('تم تجاوز')")
    assert page.evaluate("items.filter(i=>i.note==='قالب محفوظ — راجع حدود الورقة').length===20")
    page.locator('#approve').click()
    page.locator('#nextReview').click()
    page.wait_for_function('selected===items[1] && src!==null')
    page.locator('#approveAll').click()
    page.locator('#orientation').select_option('portrait')
    with page.expect_download(timeout=60000) as dl: page.locator('#pdf').click()
    data=Path(dl.value.path()).read_bytes()
    assert data.startswith(b'%PDF-') and re.search(rb'/Count 21\b',data)
    assert len(re.findall(rb'/MediaBox \[0 0 595\.276 841\.890\]',data))==21
    # Verify print handoff clears customer image references without saving to storage.
    page.evaluate("""()=>{window.open=()=>({closed:false,document:{body:{}},location:{},close(){this.closed=true}})}""")
    page.locator('#print').click()
    page.wait_for_function("!busy && items.length===0 && selected===null && src===null")
    assert page.locator('#items .item').count()==0
    assert page.locator('#original').evaluate('(c)=>c.width===320 && c.height===240')
    assert page.locator('#files').evaluate('(e)=>e.files.length===0')
    assert page.evaluate("!Object.keys(localStorage).some(k=>k!=='zwaya-print-crop-v1')")
    context.set_offline(True)
    page.reload()
    page.wait_for_selector('#applyCrop')
    assert page.evaluate("!!localStorage.getItem('zwaya-print-crop-v1')")
    assert not errors, errors
    print('PASS: 24 images, real SHA-256, 3 duplicates, saved template, 21 A4 PDF pages, offline reload and local storage')
    browser.close()
