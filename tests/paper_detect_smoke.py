from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFilter
from io import BytesIO
import random, math

random.seed(7)
W,H=960,1280
# True sheet corners (TL, TR, BR, BL): tilted, slightly perspective, fully inside the frame.
CORNERS=[(150,120),(830,190),(780,1170),(90,1080)]

def background():
    im=Image.new('RGB',(W,H),(22,22,24));d=ImageDraw.Draw(im)
    for y in range(0,H,46):
        for x in range(0,W,58):
            g=random.randint(30,95);d.rounded_rectangle([x+4,y+4,x+50,y+40],6,fill=(g,g,g+4))
            d.text((x+14,y+12),random.choice('ABCDEFGHZ'),fill=(200,200,200))
    return im

def sheet(im,corners,shade=(184,184,176)):
    d=ImageDraw.Draw(im);d.polygon(corners,fill=shade)
    (x0,y0),(x1,y1),(x2,y2),(x3,y3)=corners
    for k in range(4,24):  # handwriting-like lines inside the sheet
        t=k/26
        a=(x0+(x3-x0)*t,y0+(y3-y0)*t);b=(x1+(x2-x1)*t,y1+(y2-y1)*t)
        for s in range(10):
            u=.08+s*.085;p=(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u)
            d.line([p,(p[0]+38,p[1]+random.randint(-4,4))],fill=(176,40,70),width=3)
    return im

def shadow(im):
    m=Image.new('L',(W,H),0);ImageDraw.Draw(m).rounded_rectangle([300,820,620,1280],90,fill=150)
    m=m.filter(ImageFilter.GaussianBlur(6))
    return Image.composite(Image.new('RGB',(W,H),(40,38,30)),im,m)

def png(im,name):
    b=BytesIO();im.save(b,format='JPEG',quality=90);return dict(name=name,mimeType='image/jpeg',buffer=b.getvalue())

inside=shadow(sheet(background(),CORNERS))
# Sheet runs past the right and bottom edges of the photo.
past=shadow(sheet(background(),[(150,120),(1100,170),(1150,1500),(90,1400)]))
sky=Image.new('RGB',(W,H));d=ImageDraw.Draw(sky)
for y in range(H):d.line([(0,y),(W,y)],fill=(205+int(40*y/H),215,235) if y<700 else (70,95,40))
for i in range(30):x,y=random.randint(0,W),random.randint(0,650);d.ellipse([x,y,x+120,y+50],fill=(245,245,248))
sky=sky.filter(ImageFilter.GaussianBlur(3))

with sync_playwright() as p:
    browser=p.chromium.launch();page=browser.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto('http://localhost:8765/');page.wait_for_function('typeof add==="function"')
    page.locator('#files').set_input_files([png(inside,'inside.jpg'),png(past,'past.jpg'),png(sky,'sky.jpg')])
    page.wait_for_function('!busy && items.length===3')

    # 1. Grey, tilted sheet on a keyboard: hull found, background hidden, nothing warped automatically.
    info=page.evaluate("items.map(i=>({hull:!!i.hull,quad:!!i.quad,crop:i.crop,note:i.note}))")
    assert info[0]['hull'] and not info[0]['quad'] and 'أُخفيت الخلفية' in info[0]['note'],info[0]
    assert info[1]['hull'] and not info[1]['quad'] and 'تتجاوز إطار الصورة' in info[1]['note'],info[1]
    # Never whiten ordinary photos.
    assert not info[2]['hull'],info[2]

    page.evaluate('select(items[0])');page.wait_for_function('src!==null && selected===items[0]')
    px=page.evaluate("""(()=>{const c=processed(src,selected,0),g=c.getContext('2d'),[l,t,r,b]=selected.crop,
        at=(x,y)=>{const sx=Math.round((x/960-l)/(r-l)*c.width),sy=Math.round((y/1280-t)/(b-t)*c.height);const d=g.getImageData(Math.max(0,Math.min(c.width-1,sx)),Math.max(0,Math.min(c.height-1,sy)),1,1).data;return [d[0],d[1],d[2]]};
        return {bg:at(100,140),bg2:at(845,600),paper:at(150,640)}})()""")
    assert min(px['bg'])>=245 and min(px['bg2'])>=245,px     # keyboard outside the sheet is white
    assert 150<=px['paper'][0]<=215,px                         # sheet pixels untouched in the original mode

    # 2. Corner suggestion on a sheet fully in frame: matches the true corners.
    page.locator('#perspectiveSuggest').click()
    pending=page.evaluate("""(()=>{const c=document.createElement('canvas'),k=Math.min(1,480/Math.max(src.width,src.height));c.width=Math.round(src.width*k);c.height=Math.round(src.height*k);const g=c.getContext('2d');g.drawImage(src,0,0,c.width,c.height);return ZwayaPerspective.paper(g.getImageData(0,0,c.width,c.height).data,c.width,c.height)})()""")
    assert pending['inside'],pending
    err=max(math.hypot(a[0]*W-b[0],a[1]*H-b[1]) for a,b in zip(pending['quad'],CORNERS))
    assert err<=0.025*H,(err,pending['quad'])
    assert page.locator('#perspectiveApply').is_enabled()
    page.locator('#perspectiveApply').click()
    out=page.evaluate("(()=>{const c=processed(src,selected,0);return [c.width,c.height]})()")
    side=lambda a,b:math.dist(CORNERS[a],CORNERS[b])
    want=((side(0,1)+side(3,2))/2)/((side(0,3)+side(1,2))/2)
    assert abs(out[0]/out[1]-want)<.04,(out,want)

    # 3. Sheet past the frame: no automatic perspective (it would distort content).
    page.evaluate('select(items[1])');page.wait_for_function('src!==null && selected===items[1]')
    page.locator('#perspectiveSuggest').click()
    assert 'تتجاوز إطار الصورة' in page.locator('#message').inner_text()
    assert page.locator('#perspectiveApply').is_disabled() and not page.evaluate('!!selected.quad')

    # 4. Rotate and restore-original drop the detected sheet outline.
    page.locator('#rotate').click();page.wait_for_function('src!==null');assert not page.evaluate('!!items[1].hull')
    page.evaluate('select(items[0])');page.wait_for_function('src!==null && selected===items[0]')
    page.locator('#reset').click();page.wait_for_function('src!==null');assert not page.evaluate('!!items[0].hull||!!items[0].quad')

    # 5. Re-running automatic crop for all restores the outline on unrotated sheets.
    page.locator('#auto').click();page.wait_for_function('!busy')
    assert page.evaluate('!!items[0].hull && !items[2].hull')
    assert not errors,errors
    browser.close()
print(f'corner error px: {err:.1f}')
print('PASS: adaptive paper detection (grey tilted sheet, shadow, keyboard background, sheet past frame, photo protection, rotate/reset)')
