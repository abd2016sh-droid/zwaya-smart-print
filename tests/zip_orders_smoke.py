from playwright.sync_api import sync_playwright
from io import BytesIO
from PIL import Image
import zipfile, re
from pathlib import Path

def archive(files, compression=zipfile.ZIP_DEFLATED):
    out=BytesIO()
    with zipfile.ZipFile(out,'w',compression=compression) as z:
        for name,data in files: z.writestr(name,data)
    return dict(name='customer.zip',mimeType='application/zip',buffer=out.getvalue())

img=BytesIO()
Image.new('RGB',(120,180),'white').save(img,format='PNG')
png=img.getvalue()
bundle=archive([('nested/ورقة.png',png),('nested/second.png',png),('note.txt',b'ignore'),('__MACOSX/junk.png',png),('a.pdf',b'%PDF-1.4')])
with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context()
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto('http://localhost:8765/')
    page.evaluate('navigator.serviceWorker.ready')
    page.reload()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    version=re.search(r'نسخة (\d+(?:\.\d+)+)',Path('index.html').read_text(encoding='utf-8')).group(1)
    assert 'نسخة '+version in page.locator('header').inner_text()
    page.locator('#files').set_input_files(bundle)
    page.wait_for_function('!busy && items.length===2')
    assert page.evaluate("items[0].file.name==='ورقة.png'")
    assert page.locator('#checkUpdate').is_disabled()
    page.locator('#customerQR > summary').click()
    page.locator('#customerQR details > summary').click()
    page.locator('#qrFiles').set_input_files(bundle)
    page.wait_for_function("document.querySelector('#qrFileCount').textContent.includes('3')")
    page.locator('#qrLink').fill('https://example.org/test')
    page.locator('#qrGenerate').click()
    assert page.locator('#qrSave').is_enabled()
    page.locator('#newOrder').click()
    assert page.evaluate('items.length===0 && selected===null && src===null')
    assert page.locator('#qrFiles').evaluate('(e)=>e.files.length===0')
    assert page.locator('#qrSave').is_disabled()
    assert page.locator('#checkUpdate').is_enabled()
    page.locator('#files').set_input_files(archive([('second.png',png)],zipfile.ZIP_STORED))
    page.wait_for_function('!busy && items.length===1')
    page.locator('#newOrder').click()
    page.locator('#files').set_input_files(dict(name='broken.zip',mimeType='application/zip',buffer=b'bad zip'))
    page.wait_for_function("!busy && document.querySelector('#message').textContent.includes('تالف')")
    assert page.evaluate('items.length===0')
    context.set_offline(True)
    page.reload()
    page.locator('#files').set_input_files(bundle)
    page.wait_for_function('!busy && items.length===2')
    assert not errors, errors
    print('PASS: ZIP deflate/stored, nested Arabic filename, filtering, broken ZIP, unified order reset, offline')
    browser.close()
