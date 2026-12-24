import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
R=48000;N=36*R;B=.6;rng=np.random.default_rng(4)
dry=np.zeros((N+R*3,2));wet=np.zeros_like(dry)
m=lambda n:440*2**((n-69)/12)
def put(x,t,g=1,pan=0,rv=.25):
    i=int(t*R)
    if i<0:x=x[-i:];i=0
    x=x[:len(dry)-i];st=np.stack([x*np.sqrt((1-pan)/2),x*np.sqrt((1+pan)/2)],1)*g*1.41
    dry[i:i+len(x)]+=st;wet[i:i+len(x)]+=st*rv
def T(d):return np.arange(int(d*R))/R
def f(x,c,k='low'):return sosfilt(butter(2,c,k,fs=R,output='sos'),x)
def mar(n,d=1.1):
    t=T(d);w=m(n);return (np.sin(2*np.pi*w*t)*np.exp(-t*5)+.35*np.sin(2*np.pi*w*3.98*t)*np.exp(-t*18)+.12*np.sin(2*np.pi*w*9.2*t)*np.exp(-t*45))*np.minimum(1,t/.003)
def pad(n,d):
    t=T(d);x=sum(((m(n)*(1+e)*t+p)%1*2-1) for e,p in((-.003,.1),(.0,.4),(.003,.8)))/3
    return f(f(x,1000),1800)*np.minimum(1,t/.35)*np.minimum(1,(d-t)/.35)
def bass(n,d):
    t=T(d);x=np.sin(2*np.pi*m(n)*t)+.3*np.sin(4*np.pi*m(n)*t);return np.tanh(x*1.3)*np.minimum(1,t/.006)*np.minimum(1,(d-t)/.05)*np.exp(-t*1.2)
def kick():t=T(.32);return np.sin(2*np.pi*(48*t+(95/30)*(1-np.exp(-30*t))))*np.exp(-t*11)
def clap():
    t=T(.25);x=f(rng.normal(size=len(t)),[1000,5200],'band');return x*(np.exp(-t*24)+.6*np.exp(-np.abs(t-.012)*300))
def shk():t=T(.07);return f(rng.normal(size=len(t)),7500,'high')*np.exp(-t*60)*np.minimum(1,t/.008)
def coin(a=83,b=88):
    x=np.zeros(int(1.6*R))
    for n,o,d in((a,0,14),(b,.075,4.2)):
        t=T(1.6-o);w=m(n);y=sum(g*np.sin(2*np.pi*w*q*t)*np.exp(-t*d*z) for q,g,z in((1,1,1),(2.76,.35,1.8),(5.4,.18,3)))*np.minimum(1,t/.001);x[int(o*R):int(o*R)+len(y)]+=y[:len(x)-int(o*R)]
    return x
def thud():t=T(.22);return np.sin(2*np.pi*150*t*np.exp(-t*2))*np.exp(-t*26)+.25*f(rng.normal(size=len(t)),900)*np.exp(-t*50)
def whoosh(d=.7):
    t=T(d);p=t/d;x=rng.normal(size=len(t));lo=f(x,900);hi=f(x,[900,4500],'band');return (lo*(1-p)+hi*p)*np.sin(np.pi*p)**2
CH=[(48,[60,64,67,71]),(43,[59,62,67,74]),(45,[60,64,69,72]),(41,[57,60,65,69])]
PAT=[0,2,1,3,2,1,3,2]
for b in range(15):
    t0=b*4*B;r,c=CH[b%4]
    if b==14:r,c=48,[60,64,67,72]
    if b==13:r,c=41,[57,60,65,67]
    brk=b==6;full=b>=2 and not brk and b<14
    for n in c:put(pad(n,2.6),t0-.1 if b else 0,.05 if b<2 or brk else .04,rng.uniform(-.6,.6),.5)
    if b==14:
        for i,n in enumerate([60,64,67,72,76,79,84]):put(mar(n,2),t0+i*.07,.2,(i-3)/5,.6)
        put(bass(36,2.3),t0,.3,0,.1);continue
    for i,k in enumerate(PAT):
        if brk and i%2:continue
        put(mar(c[k]+12),t0+i*B/2,(.17 if i%2==0 else .11),(-1)**i*.35,.4)
        if b>=8 and i in(0,3,6):put(mar(c[k]+24,.6),t0+i*B/2,.06,.5,.6)
    if full or b<2 and b:
        for bt,d in((0,.85),(1.5,.4),(2.5,.7)) :put(bass(r-(12 if r>45 else 0),d),t0+bt*B,.3,0,.03)
    elif b==0:put(bass(36,2),t0,.2,0,.1)
    if full:
        for i in range(4):put(kick(),t0+i*B,.42,0,.02)
        for i in(1,3):put(clap(),t0+i*B,.13,.05,.3)
        for i in range(8):put(shk(),t0+(i+.5*0)*B/2,.05 if i%2==0 else .11,.3,.1)
drops=[1.2,2.4,3.6,8.4,30,31.2,32.4]
for t in drops:put(thud(),t+.06,.4,0,.15);put(coin(),t,.15,0,.6)
for i in range(4):put(mar([84,86,88,91][i],.7),[9.6,10.8,12,13.2][i],.16,0,.6)
put(coin(88,95),14.9,.17,0,.8);put(thud(),14.72,.4)
for i,t in enumerate((24.97,26.17,27.37)):put(coin(79+[0,2,5][i],84+[0,2,4][i]),t,.1,0,.5)
t=T(.04);put(np.sin(2*np.pi*1500*t)*np.exp(-t*120),6.6,.2)
for t in(4.45,9.4,14.2,18.95,23.8,28.6):put(whoosh(),t,.13,0,.3)
# reverb
L=int(1.8*R);tt=np.arange(L)/R;ir=rng.normal(size=(L,2))*np.exp(-tt*3.6)[:,None];ir=np.stack([f(f(ir[:,i],5500),250,'high') for i in(0,1)],1);ir/=np.sqrt((ir**2).sum(0))
rev=np.stack([fftconvolve(wet[:,i],ir[:,i])[:len(dry)] for i in(0,1)],1)
x=(dry+rev*.55)[:N];x[-int(1.2*R):]*=np.linspace(1,0,int(1.2*R))[:,None]**1.3
x=np.tanh(x/np.abs(x).max()*1.5);x*=.89/np.abs(x).max()
wavfile.write('audio.wav',R,(x*32767).astype(np.int16))
