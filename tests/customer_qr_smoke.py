from playwright.sync_api import sync_playwright
from PIL import Image
from io import BytesIO
import base64
import zxingcpp

URL = 'https://drive.google.com/drive/folders/test-folder'
def decode(page):
    data = page.locator('#qrCanvas').evaluate("(c)=>c.toDataURL('image/png').split(',')[1]")
    img = Image.open(BytesIO(base64.b64decode(data))).convert('RGB')
    result = zxingcpp.read_barcode(img)
    assert result is not None
    return result.text

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto('http://localhost:8765/')
    page.evaluate("navigator.serviceWorker.ready")
    page.reload()
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=15000)
    assert page.title() == 'Zwaya'
    assert page.locator('#qrClient').input_value() == '285848807826-a7qov2favs33c925b20g3nr40hoe4n75.apps.googleusercontent.com'
    page.locator('#customerQR > summary').click()
    page.locator('#qrLink').fill('http://example.com')
    page.locator('#qrGenerate').click()
    assert page.locator('#qrSave').is_disabled()
    page.locator('#qrLink').fill(URL)
    page.locator('#qrGenerate').click()
    assert decode(page) == URL
    assert page.locator('#checkUpdate').is_disabled()
    with page.expect_download() as dl:
        page.locator('#qrSave').click()
    assert dl.value.suggested_filename == 'Zwaya_QR.png'
    page.locator('#qrClear').click()
    assert page.locator('#qrSave').is_disabled()
    assert page.locator('#checkUpdate').is_enabled()
    assert page.locator('#qrCanvas').evaluate('(c)=>c.width===1 && c.height===1')
    # Drive responses are mocks; no external request or real account is used.
    page.locator('#customerQR details > summary').click()
    assert not page.locator('#qrShare').is_checked()
    page.evaluate("""()=>{
        const scope='https://www.googleapis.com/auth/drive.file';
        window.google={accounts:{oauth2:{
          initTokenClient:cfg=>({requestAccessToken:()=>cfg.callback({access_token:'fake',expires_in:3600,scope})}),
          revoke:(t,cb)=>cb()
        }}};
        const real=window.fetch.bind(window);
        window.calls=[]; window.failUpload=false;
        window.fetch=async(url,opts)=>{
          if(!String(url).startsWith('https://www.googleapis.com/'))return real(url,opts);
          if(opts.headers.Authorization!=='Bearer fake')throw Error('missing token');
          const u=new URL(url);
          let kind;
          if(u.pathname.endsWith('/permissions'))kind='share';
          else if(u.pathname.startsWith('/upload/'))kind='upload';
          else kind='folder';
          window.calls.push(kind);
          if(kind==='upload' && window.failUpload)return new Response('{}',{status:500});
          if(kind==='folder')return Response.json({id:'test-folder'});
          if(kind==='upload')return Response.json({id:'test-file',name:'sample.pdf'});
          return Response.json({id:'permission'});
        };
    }""")
    page.locator('#qrClient').fill('test.apps.googleusercontent.com')
    page.locator('#qrConnect').click()
    sample = {'name':'sample.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 test'}
    page.locator('#qrFiles').set_input_files(sample)
    page.locator('#qrUpload').click()
    page.wait_for_function("document.querySelector('#qrStatus').textContent.includes('تم رفع 1 ملف وإنشاء')")
    assert page.evaluate("calls.join(',')") == 'folder,upload'
    assert decode(page) == URL
    assert page.locator('#qrFiles').evaluate('(e)=>e.files.length') == 0
    page.locator('#qrClear').click()
    page.locator('#qrFiles').set_input_files([sample, dict(sample,name='second.pdf')])
    page.locator('#qrShare').check()
    page.locator('#qrUpload').click()
    page.wait_for_function("document.querySelector('#qrStatus').textContent.includes('تم رفع 2 ملف وإنشاء')")
    assert page.evaluate("calls.slice(-4).join(',')") == 'folder,upload,upload,share'
    assert decode(page) == URL
    page.locator('#qrClear').click()
    page.evaluate('window.failUpload=true')
    page.locator('#qrFiles').set_input_files(sample)
    page.locator('#qrShare').check()
    page.locator('#qrUpload').click()
    page.wait_for_function("document.querySelector('#qrStatus').textContent.includes('تعذر إكمال الطلب')")
    assert page.evaluate("calls.slice(-2).join(',')") == 'folder,upload'
    assert page.locator('#qrSave').is_disabled()
    assert page.locator('#checkUpdate').is_disabled()
    page.locator('#qrClear').click()
    page.locator('#qrDisconnect').click()
    assert page.locator('#qrUpload').is_disabled()
    assert page.evaluate("!Object.keys(localStorage).length && !Object.keys(sessionStorage).length")
    ctx.set_offline(True)
    page.reload()
    page.locator('#customerQR > summary').click()
    page.locator('#qrLink').fill(URL)
    page.locator('#qrGenerate').click()
    assert decode(page) == URL
    assert not errors, errors
    print('PASS: real QR decoding, PNG, offline, mocked Drive batch/privacy/error, update guard')
    browser.close()
