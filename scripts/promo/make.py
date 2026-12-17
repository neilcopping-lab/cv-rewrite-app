import glob,os,re,subprocess,sys,shutil
from PIL import Image
from playwright.sync_api import sync_playwright
W='/tmp/web';APP='/home/claude/cv-rewrite-app';SITE='/home/claude/comquat-site';H=os.path.dirname(os.path.abspath(__file__))
O=H+'/img';shutil.rmtree(O,ignore_errors=True);os.makedirs(O)
sys.path.insert(0,APP)
D=[('s-classic','The Classic','safe','Traditional, done well. Answers the advert line by line.'),
('s-short','The Short One','safe',"Tight and easy to skim, for when you know they're busy."),
('s-boardroom','The Boardroom','turn','Your career as tasks with results, then a grilling.'),
('s-front-page','The Front Page','turn',"You're the news. Comes with a corrections column."),
('s-course','The Course','turn','One line through your life, ending at their door.'),
('s-report','The Annual Report','turn','Properly corporate, straight face, principal risks included.'),
('s-verbs','The Verbs','turn','What you do, not where you did it. Good for a change of direction.'),
('s-fanzine','The Fanzine','all','Cut out, stuck down, photocopied. Greatest hits and the tour so far.'),
('s-plain','No Synergy','all','The buzzwords crossed out, with what really happened next to them.'),
('s-form','The Form','all','An official permit to employ you. Every red tick is true.')]
def webp(src,dst,w,q=82):
    im=Image.open(src).convert('RGB'); im.resize((w,round(im.height*w/im.width)),Image.LANCZOS).save(f'{O}/{dst}.webp',quality=q,method=6)
n={}
for id,*_ in D:
    ps=sorted(glob.glob(f'{W}/p/{id}-*.png')); n[id]=len(ps)
    webp(ps[0],f'{id}-1',640)
    for i,p in enumerate(ps,1): webp(p,f'{id}-{i}-big',1000,78)
webp(W+'/before.png','before',640)
strip=[]
for p in sorted(glob.glob(APP+'/public/img/thumbs/*.png')):
    b=os.path.basename(p)[:-4]
    if b[:2] in('s-','f-'): continue
    webp(p,'t-'+b,224); strip.append(b)
assert len(strip)==21
# Example Live CV, with a line that says she's made up
s=open(W+'/live.html').read()
note='<p style="margin:0;padding:12px 20px;background:#17191C;color:#fff;font:500 16px/1.4 system-ui,sans-serif;text-align:center">This is an example. Priya is made up. <a href="/" style="color:#FFB547">Make your own, free</a></p>'
s=re.sub(r'(<body[^>]*>)',lambda m:m.group(1)+note,s,1)
open(APP+'/public/example-live-cv.html','w').write(s)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':900,'height':900},device_scale_factor=2)
    pg.goto('file://'+APP+'/public/example-live-cv.html'); pg.get_by_role('button',name="What haven't you done?").click(); pg.wait_for_timeout(700)
    sec=pg.locator('section',has=pg.locator('#qi')).first; sec.screenshot(path=W+'/liveshot.png'); b.close()
webp(W+'/liveshot.png','live-cv',900,86); lh=Image.open(O+'/live-cv.webp').height
F=open(H+'/fragment.html').read()
def frag(img,app,btn):
    cards='\n'.join(f'    <button type="button" class="cvx-card" data-loud="{l}" data-name="{nm}" data-pages="{n[i]}" data-img="{img}{i}"><img src="{img}{i}-1.webp" width="640" height="905" alt="" loading="lazy"><b>{nm}</b><span>{t}</span></button>' for i,nm,l,t in D)
    st='\n'.join(f'      <img src="{img}t-{b}.webp" width="112" height="158" alt="" loading="lazy">' for b in strip)
    return F.replace('%CARDS%',cards).replace('%STRIP%',st).replace('%IMG%',img).replace('%APP%',app).replace('%BTN%',btn).replace('%LIVEH%',str(lh))
open(H+'/app.html','w').write(frag('/img/promo/','','accent'))
open(SITE+'/cv-rewrite-sections.inc','w').write(frag('img/promo/','https://cv.the-common-people.com','dark'))
for d in(APP+'/public/img/promo',SITE+'/img/promo'): shutil.rmtree(d,ignore_errors=True); shutil.copytree(O,d)
for d,c in((APP+'/public/css/',APP+'/public/js/'),(SITE+'/',SITE+'/')): shutil.copy(H+'/cvx.css',d); shutil.copy(H+'/cvx.js',c)
print(n,lh); os.system(f'du -sh {O}')
