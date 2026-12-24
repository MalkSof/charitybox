import sys,subprocess,pathlib
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright
HERE=pathlib.Path(__file__).parent.resolve(); FPS=30; DUR=36
def frames(a):
    o,ts,out,fmt=a; w,h=(1080,1920) if o=='v' else (1920,1080)
    with sync_playwright() as p:
        b=p.chromium.launch(); g=b.new_page(viewport=dict(width=w,height=h)); g.on('pageerror',lambda e:print('ERR',e))
        g.goto((HERE/'video.html').as_uri()+f'?o={o}'); g.evaluate('ready')
        for n,t in ts:
            g.evaluate('t=>seek(t)',t); g.screenshot(path=f'{out}/{n:04d}.{fmt}',type='jpeg' if fmt=='jpg' else 'png',**(dict(quality=96) if fmt=='jpg' else {}))
        b.close()
if __name__=='__main__':
    o=sys.argv[1]; d=HERE/('f_'+o); 
    if sys.argv[2]=='sheet':
        d=HERE/('s_'+o); d.mkdir(exist_ok=True); [x.unlink() for x in d.iterdir()]
        frames((o,list(enumerate(map(float,sys.argv[3].split(',')))),str(d),'jpg'))
        c=6; sc='300:-1' if o=='v' else '620:-1'; c=6 if o=='v' else 3
        n=len(sys.argv[3].split(',')); subprocess.run(['ffmpeg','-v','error','-y','-i',str(d/'%04d.jpg'),'-vf',f'scale={sc},tile={c}x{-(-n//c)}:padding=6','-frames:v','1',str(HERE/f'sheet_{o}.png')],check=True)
    else:
        d.mkdir(exist_ok=True); [x.unlink() for x in d.iterdir()]
        T=[(i,i/FPS) for i in range(FPS*DUR)]; k=6
        with ProcessPoolExecutor(k) as ex: list(ex.map(frames,[(o,T[i::k],str(d),'jpg') for i in range(k)]))
