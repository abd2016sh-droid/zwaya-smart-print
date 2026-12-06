from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
from io import BytesIO
from pathlib import Path
import re, zipfile, time
with sync_playwright() as p:
    browser=p.chromium.launch()
    ctx=browser.new_context(accept_downloads=True)
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto('http://localhost:8765/')
    assert page.evaluate("""()=>{
      const f=ZwayaPageFill,c=document.createElement('canvas');c.width=1000;c.height=1400;
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1000,1400);
      g.fillStyle='#000';g.fillRect(100,100,800,1200);
      let b=f.bounds(c,true);if(!(b.x>0&&b.y>0&&b.x<=100&&b.y<=100&&b.x+b.w>=900&&b.y+b.h>=1300))return false;
      g.fillStyle='rgb(254,254,254)';g.fillRect(0,0,1,1);b=f.bounds(c,true);
      if(b.x!==0||b.y!==0)return false;
      const l=f.layout(1000,1400,'A4','portrait',2);
      return Math.abs(l.dw/l.dh-1000/1400)<1e-9&&l.dw<=l.pw&&l.dh<=l.ph&&l.x>=0&&l.y>=0;
    }""")
    img=Image.new('RGB',(1000,1400),'white');d=ImageDraw.Draw(img);d.rectangle((100,100,899,1299),fill='black');out=BytesIO();img.save(out,format='PNG')
    page.locator('#files').set_input_files(dict(name='sheet.png',mimeType='image/png',buffer=out.getvalue()))
    page.wait_for_function('!busy && items.length===1 && src!==null')
    page.locator('#reset').click()
    page.wait_for_function('src!==null')
    page.locator('#pageFill').select_option('smart')
    assert page.locator('#margin').input_value()=='2'
    assert page.locator('#pagePreview').is_visible()
    with page.expect_download() as dl: page.locator('#pdf').click()
    data=Path(dl.value.path()).read_bytes()
    m=re.search(rb'/Width (\d+) /Height (\d+) /ColorSpace',data)
    assert m
    w,h=map(int,m.groups());assert w<1000 and h<1400
    q=re.search(rb'([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm',data)
    assert q
    dw,dh,x,y=map(float,q.groups())
    assert abs(dw/dh-w/h)<.0001 and x>=5.66 and y>=5.66 and dw+2*x<=595.277 and dh+2*y<=841.891
    page.locator('#newOrder').click()
    assert page.locator('#pagePreview').is_hidden()
    # Direct pixel tests: uniform black/green/gray margins; protected faint and edge marks; full frame; low light.
    assert page.evaluate("""()=>{
      const f=ZwayaPageFill, canvas=(bg='#fff')=>{const c=document.createElement('canvas');c.width=1000;c.height=1400;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);return [c,g]};
      let [c,g]=canvas();g.fillStyle='#172b20';g.fillRect(0,0,12,1400);g.fillStyle='#000';g.fillRect(100,100,500,10);
      let b=f.edgeBounds(c);if(b.edges.join(',')!=='12,0,0,0')return false;
      g.fillStyle='#444';g.fillRect(0,0,1000,9);b=f.edgeBounds(c);if(b.edges.join(',')!=='12,9,0,0')return false;
      [c,g]=canvas();g.fillStyle='#000';g.fillRect(0,0,12,1400);g.fillRect(12,600,12,5);if(f.edgeBounds(c).edges.some(Boolean))return false;
      [c,g]=canvas();g.fillStyle='#000';g.fillRect(0,0,1000,8);g.fillRect(0,1392,1000,8);g.fillRect(0,0,8,1400);g.fillRect(992,0,8,1400);if(f.edgeBounds(c).edges.some(Boolean))return false;
      [c,g]=canvas('#777');g.fillStyle='#222';g.fillRect(0,0,12,1400);if(f.edgeBounds(c).edges.some(Boolean))return false;
      [c,g]=canvas();if(f.edgeBounds(c).edges.some(Boolean))return false;
      g.fillStyle='#000';g.fillRect(0,300,12,300);if(f.edgeBounds(c).edges.some(Boolean))return false;
      return true;
    }""")
    # 21 synthetic photos in ZIP, full output with edge mode, identical scale in both axes.
    photo=Image.new('RGB',(500,700),'white');d=ImageDraw.Draw(photo)
    d.rectangle((0,0,7,699),fill=(22,40,31));d.rectangle((60,70,430,620),outline='black',width=2)
    b=BytesIO();photo.save(b,format='PNG')
    archive=BytesIO()
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for i in range(21):z.writestr(f'page-{i}.png',b.getvalue())
    start=time.monotonic()
    page.locator('#files').set_input_files(dict(name='21.zip',mimeType='application/zip',buffer=archive.getvalue()))
    page.wait_for_function('!busy && items.length===21 && src!==null',timeout=60000)
    page.locator('#reset').click()
    page.wait_for_function('src!==null')
    page.locator('#pageFill').select_option('edges')
    assert page.evaluate("""()=>{
        const c=processed(src,selected,0);
        const result=c.width===492&&c.height===700;
        c.width=c.height=1;
        return result;
    }"""), 'Expected the exact 8-pixel external band to be removed from full crop'
    assert page.locator('#pagePreview').is_visible()
    page.locator('#orientation').select_option('portrait')
    with page.expect_download(timeout=60000) as dl:page.locator('#pdf').click()
    data=Path(dl.value.path()).read_bytes()
    dims=re.findall(rb'/Width (\d+) /Height (\d+) /ColorSpace',data)
    matrices=re.findall(rb'([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm',data)
    assert len(dims)==len(matrices)==21
    for (w,h),(dw,dh,x,y) in zip(dims,matrices):
        w,h=int(w),int(h);dw,dh,x,y=map(float,(dw,dh,x,y))
        assert abs(dw/dh-w/h)<.0001 and x>=0 and y>=0
    print('21-page ZIP to PDF elapsed seconds:',round(time.monotonic()-start,2))
    page.locator('#newOrder').click()
    assert page.locator('#pagePreview').is_hidden()
    assert page.evaluate('items.length===0 && src===null')
    assert not errors,errors
    print('PASS: white-only trim, faint pixel retention, proportional placement, PDF geometry and preview reset')
    browser.close()
