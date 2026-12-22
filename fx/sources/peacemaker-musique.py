# Peacemaker (série et saison 1) : musique et bruitages originaux, 52 s, 120 BPM, Mi mineur.
# Pour la refaire : gcc -O3 -ffast-math -shared -fPIC -o ks.so ks.c -lm ; python3 peacemaker-musique.py 2.5 ; ffmpeg -i mix.wav -b:a 192k ../peacemaker.mp3
# Tout est synthétisé ici : cordes à modèle physique -> ampli -> baffle, batterie en couches, chœurs à formants, bruitages.
import numpy as np, ctypes, json, sys
from scipy import signal
from scipy.io import wavfile
SR=44100; T=52.0; N=int(SR*T); rng=np.random.default_rng(1986)
lib=ctypes.CDLL('./ks.so'); D=ctypes.c_double; PD=np.ctypeslib.ndpointer(np.float64,flags='C')
lib.pluck.argtypes=[PD,ctypes.c_int,D,D,D,D,D,D,ctypes.c_int,D]
lib.lead.argtypes=[PD,ctypes.c_int,D,PD,PD,PD,D]
lib.saw.argtypes=[PD,ctypes.c_int,D,PD,D,D]
lib.limiter.argtypes=[PD,PD,ctypes.c_int,D,ctypes.c_int,D]
mf=lambda m:440*2**((m-69)/12)
buf=lambda:np.zeros((2,N))
def add(b,t,x,g=1.0,pan=0.0):
    i=int(round(t*SR))
    if x.ndim==1:
        a=(pan+1)*np.pi/4; x=np.vstack([x*np.cos(a)*1.414,x*np.sin(a)*1.414])
    if i<0: x=x[:,-i:]; i=0
    n=min(x.shape[1],N-i)
    if n>0: b[:,i:i+n]+=g*x[:,:n]
def env(n,a,r):
    e=np.ones(n); a=max(1,int(a*SR)); r=max(1,int(r*SR)); e[:min(a,n)]*=np.linspace(0,1,a)[:min(a,n)]; k=min(r,n); e[-k:]*=np.linspace(1,0,r)[-k:] if k<r else np.linspace(1,0,k); return e
def bq(kind,f,x,order=2): return signal.sosfilt(signal.butter(order,np.clip(np.array(f)/(SR/2),1e-4,.98),kind,output='sos'),x)
def peak(x,f,g,q):
    A=10**(g/40); w=2*np.pi*f/SR; al=np.sin(w)/(2*q); c=np.cos(w)
    b=[1+al*A,-2*c,1-al*A]; a=[1+al/A,-2*c,1-al/A]; return signal.lfilter(np.array(b)/a[0],np.array(a)/a[0],x)
def reso(x,f,q): b,a=signal.iirpeak(min(f,SR*.49)/(SR/2),q); return signal.lfilter(b,a,x)
def noise(n): return rng.standard_normal(n)
def tvec(d): return np.arange(int(d*SR))/SR

# ---------- réverbérations ----------
def ir(dur,t60,lo,hi,pre=0.012,gate=None):
    n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((2,n+int(pre*SR)))
    for c in range(2):
        x=noise(n)*(10**(-3*t/t60) if gate is None else np.where(t<gate,10**(-0.35*t/gate),np.exp(-(t-gate)/0.012)))
        x=bq('band',[lo,hi],x,1); out[c,int(pre*SR):]=x
    return out/np.sqrt((out**2).sum()/2)
HALL=ir(3.4,3.2,180,6500,.028); ROOM=ir(.6,.45,120,8000,.004); GATE=ir(.42,1,260,7500,.006,.27); PLATE=ir(2.2,2.0,350,8500,.01)
def conv(x,I):
    return np.vstack([signal.fftconvolve(x[c],I[c])[:x.shape[1]] for c in range(2)])

# ---------- guitares ----------
def amp(x,drive=26,tight=120,bright=1.0):
    x=bq('high',tight,x,1); x=peak(x,750,7,.7); x=peak(x,1800,4*bright,.8)
    u=signal.resample_poly(x,4,1); u=np.tanh(u*drive+.18)-np.tanh(.18)
    b,a=signal.butter(1,[60/(SR*2),9000/(SR*2)],'band'); u=signal.lfilter(b,a,u); u=np.tanh(u*2.4)
    y=signal.resample_poly(u,1,4)[:len(x)]
    return cab(y)
def cab(y):
    y=bq('high',85,y,2); y=peak(y,125,3.5,1.1); y=peak(y,420,-2.5,.8); y=peak(y,1150,-2.5,.9); y=peak(y,2700,5,1.1); y=peak(y,3900,3.5,1.6)
    y=bq('low',5800,y,4); y=bq('low',7500,y,2); return y
def strum(b,t,notes,dur,seed,mute=False,amp_=1.0,det=0.0,spread=.004,bright=.75):
    n=int((dur+.03)*SR)
    for k,m in enumerate(notes):
        x=np.zeros(n); f=mf(m)*2**(det/1200)*(1+rng.normal(0,.0006))
        lib.pluck(x,n,SR,f,.28 if mute else 5.5,.35 if mute else bright,.13+.03*k,.62 if mute else .93,seed*31+k,amp_*(1.15 if mute else 1)*(1.0-.12*k))
        if not mute: x+=np.interp(np.arange(n),[0,int(.004*SR),int(.02*SR)],[0,1,0])*noise(n)*.05
        x*=env(n,.0008,.018 if mute else .03); i=int((t+k*spread)*SR); e=min(n,N-i); b[i:i+e]+=x[:e]
P=lambda r:[r,r+7,r+12]
# riffs : (pas de double-croche, durée, fondamentale, type p/m)
RA=[(0,3,40,'p'),(3,3,43,'p'),(6,2,45,'p'),(8,1,40,'m'),(9,1,40,'m'),(10,2,50,'p'),(12,2,48,'p'),(14,2,50,'p')]
RB=[(0,3,40,'p'),(3,3,43,'p'),(6,2,45,'p'),(8,1,40,'m'),(9,1,40,'m'),(10,3,47,'p'),(13,1,40,'m'),(14,2,45,'p')]
RC=[(0,3,48,'p'),(3,3,48,'p'),(6,2,43,'p'),(8,6,50,'p'),(14,2,47,'p')]
GR1=[(2,1,52,'p'),(4,1,40,'m'),(6,2,52,'p'),(10,1,52,'p'),(12,1,40,'m'),(14,2,50,'p')]
GR2=[(2,1,43,'p'),(4,1,43,'m'),(6,2,43,'p'),(10,1,50,'p'),(12,1,50,'m'),(14,2,50,'p')]
GR3=[(2,1,48,'p'),(4,1,48,'m'),(6,2,48,'p'),(10,1,50,'p'),(12,1,50,'m'),(14,2,47,'p')]
CH=[(0,2,40,'p'),(2,1,40,'m'),(3,1,40,'m'),(4,1,40,'m'),(5,1,40,'m'),(6,2,46,'p'),(8,1,40,'m'),(9,1,40,'m'),(10,2,45,'p'),(12,1,40,'m'),(13,1,40,'m'),(14,2,43,'p')]
CH2=[(0,2,40,'p'),(2,1,40,'m'),(3,1,40,'m'),(4,2,43,'p'),(6,1,40,'m'),(7,1,40,'m'),(8,2,45,'p'),(10,1,40,'m'),(11,1,40,'m'),(12,2,46,'p'),(14,2,45,'p')]
def full(r): return [(0,16,r,'p')]
ST=.125
SONG=[(4,RA),(6,RB),(8,RC),(10,GR1),(12,GR2),(14,GR3),(16,[(0,1,40,'p')]),(17,CH),(19,CH2),(21,[(0,9,40,'p')]),(23,RA),(25,RB),(27,RA),(29,RC),
      (37,[(0,8,40,'p'),(8,1,40,'m'),(9,1,40,'m'),(10,6,43,'p')]),(39,[(0,8,48,'p'),(8,1,48,'m'),(9,1,48,'m'),(10,6,43,'p')]),(41,[(0,8,50,'p'),(8,1,50,'m'),(9,1,50,'m'),(10,6,45,'p')]),(43,[(0,4,47,'p'),(4,4,47,'p')]),
      (44,[(0,6,40,'p'),(6,2,40,'p'),(8,6,48,'p'),(14,2,48,'p')]),(46,[(0,6,43,'p'),(6,2,43,'p'),(8,4,50,'p'),(12,4,47,'p')]),(48,[(0,10,40,'p')])]
rhy=[]
for side in (0,1):
    dry=np.zeros(N)
    for t0,R in SONG:
        for s,d,r,ty in R:
            t=t0+s*ST+(.006 if side else 0)+rng.normal(0,.0022)
            lead_in=29<=t0<31; det=(4 if side else -4)
            if t0>=25 and t0<31: det+=(-14 if side else 18)*(t0+s*ST-25)/6   # la contamination désaccorde
            if ty=='m': strum(dry,t,[r,r+7],d*ST,int(t*1000)+side*5,True,1.0,det)
            else:
                nn=P(r) if r>=43 else [r,r+7,r+12]
                if t0==48: nn=[40,47,52,56,59,64]
                strum(dry,t,nn,d*ST*.97 if t0 not in(21,) else 1.15,int(t*1000)+side*7,False,1.0,det,.003 if t0<48 else .012)
    y=amp(dry,30 if side else 26,115 if side else 130,1.0 if side else .8)
    rhy.append(y)
rhy=np.vstack(rhy)
# contamination : le filtre se referme de 28 à 31
def closing(x,t0,t1,f0,f1):
    out=x.copy(); H=2048; w=np.hanning(H*2)
    for c in range(2):
        a=int(t0*SR); b=int(t1*SR)+H*2; seg=np.zeros(b-a+H*2)
        for i in range(0,b-a,H):
            k=np.clip(i/((t1-t0)*SR),0,1); f=f0*(f1/f0)**k; fr=x[c,a+i-0:a+i+H*2]; 
            if len(fr)<H*2: break
            X=np.fft.rfft(fr*w); fq=np.fft.rfftfreq(H*2,1/SR); X/=np.sqrt(1+(fq/f)**6); seg[i:i+H*2]+=np.fft.irfft(X)
        L=int((t1-t0)*SR); fi=np.minimum(1,np.arange(L)/2048); out[c,a:a+L]=x[c,a:a+L]*(1-fi)+seg[:L]*fi
    return out

# ---------- guitare solo ----------
def solo(notes,drive=34,gain_hold=.99985):
    """notes : (t, durée, midi, {b: demi-tons de bend de départ, bt: durée du bend, v: vibrato, a: attaque, h: harmonique})"""
    n=N; fq=np.full(n,mf(76)); exc=np.zeros(n); g=np.full(n,.90)
    for t,d,m,o in notes:
        i=int(t*SR); L=int(d*SR); L=min(L,n-i); tt=np.arange(L)/SR
        b=o.get('b',0); bt=o.get('bt',.09); c=np.where(tt<bt,b*(1-np.sin(np.pi/2*np.clip(tt/bt,0,1))),0.0)
        if 'to' in o: c=c+o['to']*np.clip((tt-o.get('td',.1))/.12,0,1)   # bend vers le haut
        if 'dive' in o: c=c+o['dive']*np.clip((tt-.12)/(d-.12),0,1)**1.4
        v=o.get('v',0); c=c+v*np.sin(2*np.pi*5.8*tt)*np.clip((tt-.16)/.18,0,1)
        c=c+o.get('det',0)
        fq[i:i+L]=mf(m+c); g[i:i+L]=o.get('g',.9997)
        a=o.get('a',.9); P0=int(SR/mf(m)); e=noise(P0+40)*a; e=signal.lfilter([.6],[1,-.4],e); k=max(2,int(P0*(.5 if o.get('h') else .17))); e2=e.copy(); e2[k:]-=e[:-k]
        exc[i:i+len(e2)]+=e2[:max(0,min(len(e2),n-i))]*.5
    fq=signal.lfilter([.02],[1,-.98],fq,zi=[fq[0]*.98])[0]
    x=np.zeros(n); lib.lead(x,n,SR,fq,exc,g,.92)
    gate=np.zeros(n)
    for t,d,m,o in notes: i=int(t*SR); gate[i:i+int(d*SR)]=1
    gate=signal.lfilter([.004],[1,-.996],gate)
    return x*gate,drive
def lamp(x,drive=34):
    y=bq('high',180,x,1); y=peak(y,900,6,.7); u=signal.resample_poly(y,4,1); u=np.tanh(u*drive+.1); u=np.tanh(1.8*signal.lfilter(*signal.butter(1,[90/(SR*2),7000/(SR*2)],'band'),u)); y=signal.resample_poly(u,1,4)[:len(x)]
    y=cab(y); return peak(y,2200,2,.9)
def L(t0,seq): return [(t0+s*ST,d*ST,m,o) for s,d,m,o in seq]
HOOK=[(0,3,71,{}),(3,3,76,{}),(6,2,78,{}),(8,4,79,{'v':.18}),(12,2,78,{}),(14,2,76,{})],[(0,6,74,{'v':.2}),(6,2,76,{}),(8,8,71,{'v':.25})],[(0,3,72,{}),(3,3,76,{}),(6,2,79,{}),(8,4,81,{'v':.2}),(12,4,78,{'v':.25})]
def shift(seq,k,det=0): 
    sc=[0,2,3,5,7,8,10]   # tierce diatonique en Mi mineur
    out=[]
    for s,d,m,o in seq:
        q=(m-64)%12; o2=dict(o); o2['det']=det+o.get('det',0)
        if q in sc: i=sc.index(q); j=i+k; m2=m-q+sc[j%7]+12*(j//7)
        else: m2=m+(4 if k>0 else 0)
        out.append((s,d,m2 if k else m,o2))
    return out
n1=L(6,HOOK[0])+L(8,HOOK[2]); n2=L(6,shift(HOOK[0],2))+L(8,shift(HOOK[2],2))
sd=lambda t:-.55*(max(0,t-25)/6)
def contam(t0,seq,k): return [(t,d,m,{**o,'det':sd(t)*(1 if k==0 else -1.2),'v':.18+.12*(t-25)}) for t,d,m,o in L(t0,shift(seq,k))]
n1+=contam(25,HOOK[1],0)+contam(27,HOOK[0],0); n2+=contam(25,HOOK[1],2)+contam(27,HOOK[0],2)
SX=ST*4/6
sx=[]
for b,arp in enumerate([(88,79,76),(88,79,76),(91,83,79),(93,84,81)]):
    for k in range(6): sx.append((39+b*.5+k*SX,SX,arp[k%3],{'a':.75 if k%3==0 else .45,'g':.998}))
S1=[(37.0,.78,86,{'to':2,'td':.05,'v':.45,'a':1.2}),(37.75,.125,91,{}),(37.875,.125,90,{}),(38.0,.25,88,{'v':.2}),(38.25,.25,86,{}),(38.5,.125,83,{}),(38.625,.125,86,{}),(38.75,.25,88,{'to':2,'td':.02})]+sx+\
   [(41.0,.5,88,{'to':2,'td':.04,'v':.4,'a':1.1}),(41.5,.25,93,{}),(41.75,.25,90,{}),(42.0,.375,86,{'v':.3}),(42.375,.125,91,{'h':1}),(42.5,.5,95,{'v':.5,'h':1,'a':1.2})]+\
   [(43+k*.0625,.0625,m,{'a':.6}) for k,m in enumerate([83,84,87,88,90,87,88,90,91,90,91,93])]+[(43.75,.25,94,{'to':1,'td':.02,'a':1.1})]
n1+=S1
R1=[(0,4,83,{'v':.25}),(4,4,88,{'v':.25}),(8,6,91,{'v':.3}),(14,2,90,{})]; R2=[(0,4,91,{'v':.3}),(4,4,90,{'v':.2}),(8,4,86,{'v':.25}),(12,4,90,{'v':.3})]
n1+=L(44,R1)+L(46,R2)+[(48,1.0,88,{'v':.5,'a':1.2})]
n2+=L(44,shift(R1,-2))+L(46,shift(R2,-2))+[(48,1.0,83,{'v':.45})]
lead1=lamp(*solo(n1)); lead2=lamp(*solo(n2),)
# les notes aiguës du solo, pour l'image
SOLO_J=[[round(t,3),m] for t,d,m,o in S1]
def delay(x,dt,fb,lo=400,hi=4200,n=5):
    out=np.zeros((2,N)); y=x.copy()
    for k in range(1,n+1):
        y=bq('band',[lo,hi],y,1)*fb; d=int(k*dt*SR); out[k%2,d:]+=y[:N-d]*1.3; out[(k+1)%2,d:]+=y[:N-d]*.45
    return out

# ---------- guitare claire ----------
clean=np.zeros(N)
ARP=[(31,[52,59,64,66,71,66,64,59]),(33,[48,55,64,67,71,67,64,55]),(35,[43,50,59,62,66,62,59,50])]
for t0,A in ARP:
    for k,m in enumerate(A):
        for dt,oct_ in ((0,0),):
            n=int(3.2*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m)*(1+rng.normal(0,.0004)),4.2,.42,.22,.88,int(t0*100+k),.9 if k in(0,4) else .62)
            x*=env(n,.002,.6); i=int((t0+k*.25+rng.normal(0,.006))*SR); e=min(n,N-i); clean[i:i+e]+=x[:e]
mel=[(32.5,71,1.6),(34.0,74,.9),(34.5,71,1.5),(36.0,69,1.6)]
for t,m,d in mel:
    n=int(d*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m),4,.6,.12,.9,int(t*77),.75); x*=env(n,.002,.4); i=int(t*SR); clean[i:i+n]+=x
clean=np.tanh(clean*1.3)/1.3; clean=peak(bq('low',6500,bq('high',90,clean,1),1),2600,3,1)
tt=np.arange(N)/SR
def chorus(x,rate,depth,base):
    out=[]
    for ph in (0,np.pi*.6):
        dl=(base+depth*np.sin(2*np.pi*rate*tt+ph))*SR; out.append(.75*x+.65*np.interp(np.arange(N)-dl,np.arange(N),x))
    return np.vstack(out)
cleanS=chorus(clean,.7,.0022,.012)

# ---------- basse ----------
bd=np.zeros(N)
def bn(t,m,d,a=1.0,seed=0):
    n=int((d+.02)*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m),2.2,.5,.1,.78,int(t*991)+seed,a); x*=env(n,.001,.02); i=int(t*SR); e=min(n,N-i); bd[i:i+e]+=x[:e]
def low(r): return r-12 if r-12>=28 else r
for t0,R in SONG:
    if t0 in(10,12,14):
        r={10:(40,40),12:(43,38),14:(36,38)}[t0]
        for s in range(8): bn(t0+s*.25,(r[0] if s<4 else r[1])-(12 if r[0]>=40 and s<4 else 0)+(12 if s%2 else 0),.22,1.05 if s%2==0 else .8)
    else:
        for s,d,r,ty in R: bn(t0+s*ST,low(r),(d*ST*.95) if t0!=21 else 1.15,1.0 if ty=='p' else .85)
for t,m in((31,28),(33,36),(35,31)): bn(t,m,1.9,.55,3)
bdl=bq('low',220,bd,2); bdh=np.tanh(bq('band',[220,2600],bd,1)*5)*.35; bass=np.tanh((bdl*1.5+bdh)*1.1); bass=peak(bass,85,2,1); bass=peak(bass,900,2,1)

# ---------- batterie ----------
def kick():
    t=tvec(.42); f=48+130*np.exp(-t/.022)+40*np.exp(-t/.006); x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.13); x+=bq('band',[2500,6500],noise(len(t)),1)*np.exp(-t/.005)*.9; x+=np.sin(2*np.pi*3200*t)*np.exp(-t/.0025)*.25; return np.tanh(x*1.7)*.75
def snare(v=0):
    t=tvec(.4); x=(np.sin(2*np.pi*np.cumsum(185+70*np.exp(-t/.012))/SR)*np.exp(-t/.075)+.55*np.sin(2*np.pi*331*t)*np.exp(-t/.05)); nz=bq('high',1400,noise(len(t)),1); x=x*.8+nz*(np.exp(-t/.085)*.42+np.exp(-t/.012)*.6); return np.tanh(x*1.5)*.7
def tom(f):
    t=tvec(.7); x=np.sin(2*np.pi*np.cumsum(f*(1+.55*np.exp(-t/.03)))/SR)*np.exp(-t/.2)+.3*np.sin(2*np.pi*np.cumsum(f*1.59*(1+.3*np.exp(-t/.03)))/SR)*np.exp(-t/.09)+bq('band',[800,5000],noise(len(t)),1)*np.exp(-t/.012)*.7; return np.tanh(x*1.4)*.7
MET=np.array([263.,400,421,474,587,845,1123,1371,1743,2117,2689,3331])
def metal(d,hp,dec,seed,br=.35):
    r=np.random.default_rng(seed); t=tvec(d); x=np.zeros(len(t))
    for f in MET*r.uniform(1.5,2.4): x+=np.sign(np.sin(2*np.pi*f*t+r.uniform(0,6)))*r.uniform(.4,1)
    x=x/6*(1-br)+r.standard_normal(len(t))*br*1.6; x=bq('high',hp,x,3); e=np.zeros(len(t))
    for a,q in dec: e+=a*np.exp(-t/q)
    return x*e*np.minimum(1,t/.0008)
HH=[metal(.14,7000,[(1,.022)],s) for s in range(4)]; HO=metal(.5,6500,[(1,.17)],9); CR=[metal(2.8,2600,[(.75,.9),(.8,.12)],s,.55) for s in(11,12,13)]; RD=metal(1.1,4200,[(.5,.35),(.8,.03)],21,.15)
K,S=kick(),[snare() for _ in range(3)]
drum=buf(); snr=buf(); cym=buf()
KL=[];SL=[]
def k(t,v=1):
    add(drum,t,K,v)
    if v>.45: KL.append(round(t,3))
def s(t,v=1):
    add(snr,t,S[int(t*8)%3],v,.04)
    if v>.6: SL.append(round(t,3))
def h(t,v=.5,o=False): add(cym,t,HO if o else HH[int(t*16)%4],v*.5,.35)
def cr(t,v=1,p=-.4): add(cym,t,CR[int(t*3)%3],v*.42,p)
def tm(t,j,v=1): add(drum,t,tom([165,135,105,82][j]),v,[.5,.15,-.2,-.5][j])
def beat(t0,kp,sp=(4,12),hat=2,v=1,n=16,op=()):
    for q in kp:
        if q<n: k(t0+q*ST,v)
    for q in sp:
        if q<n: s(t0+q*ST,v)
    for q in range(0,n,hat): h(t0+q*ST,.62 if q%4==0 else .42,q in op)
cr(4,1.2);cr(4,1.0,.5)
beat(4,(0,3,6,8,10));beat(6,(0,3,6,8,10));beat(8,(0,3,6,8),(4,12),2)
cr(6,.8,.4);cr(8,.8)
for q,j in((10,0),(11,0),(13,2),(14,3),(15,3)): tm(8+q*ST,j,.9)
for t0 in(10,12,14):                                   # le groove dansant
    beat(t0,(0,4,8,12),(4,12),2,1,16,(2,6,10,14)); cr(t0,.7,.4 if t0!=12 else -.4)
    for q in(4,12):
        for z in range(3): add(snr,t0+q*ST+z*.011,bq('band',[900,3200],noise(int(.09*SR)),1)*np.exp(-tvec(.09)/.02),.55,(-.5,.5,0)[z])
    for q in range(0,16,4): tt2=tvec(.22); add(drum,t0+q*ST,(np.sign(np.sin(2*np.pi*587*tt2))+np.sign(np.sin(2*np.pi*845*tt2)))*.14*np.exp(-tt2/.05),.55,-.3)   # la cloche
for q,j in((12,0),(13,1),(14,2),(15,3)): tm(14+q*ST,j,.8)
k(16,1.1);s(16,1.0);cr(16,.5)
s(17,1.55);k(17,1.2);cr(17,1.1);cr(17,.9,.5)
for t0 in(17,19):
    for q in(0,2,3,6,8,10,11,14): k(t0+q*ST,.95)
    for q in((4,12) if t0==17 else (4,12)): s(t0+q*ST,1.05)
    for q in range(0,16,4): add(cym,t0+q*ST,CR[2],.16,.4)
    for q in range(2,16,4): h(t0+q*ST,.5,True)
cr(19,.9)
for q in range(8): tm(20.5+q*.0625,min(3,q//2),.55+.06*q)
k(21,1.1);cr(21,1.0);cr(21,.8,.5)
for t0 in(23,25): beat(t0,(0,2,3,6,8,10,11),(4,12),2,1.05)
cr(23,1.25);cr(23,1.1,.5);cr(25,.8,.4)
beat(27,(0,6,10),(8,),4,.95);cr(27,.7);beat(29,(0,7,10),(8,),4,.7,14)
for q in range(20): s(36.0+q*.05,.05+.045*q*q/20) if q>7 else None
for q in range(8): tm(36.5+q*.0625,min(3,q//2),.5+.07*q)
cr(37,1.3);cr(37,1.1,.5)
for t0 in(37,39,41): beat(t0,(0,2,6,8,10,14),(4,12),2,1.05,16,(14,)); cr(t0,.9,.4); cr(t0+1.25,.6)
beat(43,(0,2,4),(),2,1,8)
for q in range(8): (s if q%2 else (lambda t,v:tm(t,q//2,v)))(43.5+q*.0625,.6+.06*q); 
cr(44,1.3);cr(44,1.1,.5)
beat(44,(0,3,6,8,11,14),(4,12),2,1.1);cr(45,.8);beat(46,(0,3,6,8,10),(4,),2,1.1,8);cr(46,1,.4)
for q in range(16): s(47+q*.0625,.35+.045*q); k(47+q*.0625,.35) if q%2==0 else None
for q in range(8): tm(47.5+q*.0625,q//2,.7+.05*q)
for q in range(4): k(48+q*.0,.5)
cr(48,1.5);cr(48,1.4,.6);s(48,1.1)
for q in range(2,16): tm(48+q*.0625,q%4,.32+.01*q); k(48+q*.0625,.3)
snr_g=conv(snr,GATE); dr_room=conv(drum+snr*.6+cym*.4,ROOM)
drums=drum*.95+snr*.85+snr_g*.62+cym*.55+dr_room*.35

# ---------- synthés ----------
def supersaw(notes,t,d,cut,a=.3,r=.4,g=1.0,vo=6,det=9,lfo=0):
    n=int((d+r)*SR); out=np.zeros((2,n))
    for m in notes:
        for v in range(vo):
            f=np.full(n,mf(m)*2**(((v/(vo-1))*2-1)*det/1200)); 
            if lfo: f*=2**(lfo*np.sin(2*np.pi*.37*np.arange(n)/SR+v)/12)
            x=np.zeros(n); lib.saw(x,n,SR,f,rng.random(),1/vo); out[v%2]+=x
    out=np.vstack([bq('low',cut,bq('high',120,out[c],1),2) for c in(0,1)]); return out*env(n,a,r)*g
syn=buf(); sat=lambda t,x,g=1:add(syn,t,x,g)
for t,nn in((4,[52,59,64]),(5,[55,62,67]),(5.5,[57,64,69]),(6,[52,59,64]),(7.25,[59,63,66]),(8,[60,64,67]),(9,[62,66,69])): sat(t,supersaw(nn,t,.9 if t!=6 else 1.2,3200,.01,.25,.5),.55)
for t0,nn in((10,[64,67,71]),(12,[62,67,71]),(14,[60,64,67])):
    for q in(2,6,10,14): sat(t0+q*ST,supersaw([x+(2 if (t0==14 and q>=8) else 0) for x in nn],0,.13,4200,.004,.08,.6),.6)
for t,nn,d in((31,[52,59,66,71],2.2),(33,[48,55,64,71],2.2),(35,[43,50,59,66],2.1)): sat(t,supersaw(nn,t,d,1100,.7,.9,.55),.5)
for t,nn,d in((37,[52,59,64,67],2),(39,[48,60,64,67],2),(41,[50,57,62,66],2),(43,[47,59,63,66],1)): sat(t,supersaw(nn,t,d,3000,.05,.15,.5),.5)
for t,nn,d in((44,[52,59,64,67],1),(45,[48,60,64,67],1),(46,[55,62,67,71],1),(47,[50,57,62,66],.5),(47.5,[47,59,63,66],.5),(48,[52,59,64,68,71],1.0)): sat(t,supersaw(nn,t,d,5200,.02,.1,.6),.62)
for t in(29.0,): sat(t,supersaw([40,46],t,2.0,900,.8,.2,.6,6,24,.6),.6)

# ---------- chœurs de stade ----------
FORM={'o':[(450,1,9),(800,.6,9),(2830,.12,12),(3500,.08,14)],'a':[(730,1,8),(1150,.7,9),(2600,.22,12),(3400,.12,14)],'e':[(530,1,9),(1840,.35,12),(2480,.2,12)]}
def choir(notes,t,d,v0='o',v1='a',g=1.0,vo=7,a=.05,r=.16,scoop=.7):
    n=int((d+r)*SR); q=np.arange(n)/SR; L_=np.zeros((2,n))
    for m in notes:
        for v in range(vo):
            dl=rng.uniform(0,.03); f=mf(m)*2**((rng.normal(0,7)+9*np.sin(2*np.pi*rng.uniform(4.8,5.8)*q+rng.uniform(0,6))*np.clip(q-.2,0,1)-scoop*100*np.exp(-(q+.0)/.05)+6*np.interp(q,np.linspace(0,d+r,9),rng.standard_normal(9)))/1200)
            x=np.zeros(n); lib.saw(x,n,SR,f.astype(np.float64),rng.random(),1.0); x+=bq('high',2500,noise(n),1)*.05; x*=np.clip((q-dl)/a,0,1); p=rng.uniform(.15,.85); L_[0]+=x*np.sqrt(1-p); L_[1]+=x*np.sqrt(p)
    L_=signal.lfilter([1],[1,-.75],L_)/vo
    def fm(k): return np.vstack([sum(gn*reso(L_[c],f,Q) for f,gn,Q in FORM[k]) for c in(0,1)])
    w=np.clip(q/(d*.55),0,1); y=fm(v0)*(1-w)+fm(v1)*w+L_*.03
    return bq('high',160,y,1)*env(n,.02,r)*g
cho=buf()
def gang(t0,seq,g=1.0,octs=(0,-12)):
    for s_,d,m,a,b in seq: add(cho,t0+s_*ST,choir([m+o for o in octs],0,d*ST*.93,a,b),g)
gang(6,[(0,3,64,'o','o'),(3,3,67,'o','a'),(8,6,71,'o','a')],.8); gang(8,[(0,6,72,'o','a'),(8,7,69,'o','a')],.8)
for t in(23.0,24.0): gang(t,[(0,2,64,'e','e'),(2,2,67,'e','e')],.75)
gang(44,[(0,4,71,'o','o'),(4,4,76,'o','a'),(8,6,79,'o','a'),(14,2,78,'o','o')],1.0,(0,-12,-5)); gang(46,[(0,4,79,'o','a'),(4,4,78,'o','o'),(8,4,74,'o','a'),(12,4,75,'o','a')],1.0,(0,-12,-4)); add(cho,48,choir([52,59,64,68,71,76],0,1.0,'o','a',1.15,8,.03,.02,.9),1.1)

# ---------- bruitages ----------
fx=buf(); fxr=buf()     # fxr : envoyé dans la grande réverbération
def F(t,x,g=1,p=0,rv=.25): add(fx,t,x,g,p); add(fxr,t,x,g*rv,p)
def sweepn(d,f0,f1,q=1.2,shape=None):
    n=int(d*SR); x=noise(n); out=np.zeros(n); H=512; w=np.hanning(H*2)
    for i in range(0,n-H*2,H):
        kk=i/n; f=f0*(f1/f0)**kk; X=np.fft.rfft(x[i:i+H*2]*w); fq=np.fft.rfftfreq(H*2,1/SR); X*=np.exp(-(np.log((fq+1)/f)/(.6/q))**2); out[i:i+H*2]+=np.fft.irfft(X)
    e=shape if shape is not None else np.sin(np.pi*np.linspace(0,1,n)**1.0)**1.4; return out*e
def clack(v=1): t=tvec(.16); return (bq('band',[900,5200],noise(len(t)),1)*np.exp(-t/.005)*1.2+np.sin(2*np.pi*190*t)*np.exp(-t/.03)*.7+np.sin(2*np.pi*1240*t)*np.exp(-t/.012)*.35)*v
def boom(d=2.4,f=46,v=1):
    t=tvec(d); x=np.sin(2*np.pi*np.cumsum(f*(1+1.6*np.exp(-t/.045)))/SR)*np.exp(-t/(d*.22)); nz=bq('low',900,noise(len(t)),1)*np.exp(-t/(d*.13))*1.1+bq('band',[900,6000],noise(len(t)),1)*np.exp(-t/.05)*.8; return np.tanh((x*1.1+nz)*1.5)*v*.8
def crackle(d,rate,v=1,dec=None):
    n=int(d*SR); x=np.zeros(n); m=rng.poisson(rate*d)
    for i in rng.integers(0,n-400,m): L2=rng.integers(20,260); x[i:i+L2]+=noise(L2)*np.exp(-np.arange(L2)/(L2*.2))*rng.uniform(.2,1)
    x=bq('band',[1200,9000],x,1); 
    if dec: x*=np.exp(-np.arange(n)/SR/dec)
    return x*v
def gerb(d=1.6,v=1): n=int(d*SR); q=np.arange(n)/SR; return (bq('high',2800,noise(n),1)*np.minimum(1,q/.02)*np.exp(-q/(d*.32))*.55+crackle(d,120,.8,d*.4))*v
def ting(f,v=1,d=.7):
    t=tvec(d); x=np.zeros(len(t))
    for r_,a_,q_ in((1,1,.28),(2.71,.6,.16),(5.15,.35,.09),(1.47,.3,.2),(8.2,.15,.04)):
        if f*r_<18000: x+=a_*np.sin(2*np.pi*f*r_*t+rng.uniform(0,6))*np.exp(-t/(q_*d/.7))
    x[:80]+=noise(80)*.6*np.linspace(1,0,80); return x*v*.4
def tone(f,d,v=1,a=.005,r=.05): n=int(d*SR); return np.sin(2*np.pi*np.cumsum(np.broadcast_to(f,n))/SR)*env(n,a,r)*v
# 0-4 : ampli à lampes, salle vide, projecteur, jack, larsen
def hum(d,v=1):
    t=tvec(d); x=sum(a*np.sin(2*np.pi*f*t+p) for f,a,p in((50,.5,0),(100,1,.3),(150,.35,1),(200,.45,2),(300,.3,.5),(400,.15,1),(600,.08,0),(900,.04,0))); return (np.tanh(x*.9)*.5+bq('band',[2000,7000],noise(len(t)),1)*.05)*v
F(0,hum(4.0)*env(int(4*SR),.25,.02),.05,0,.1); F(0,bq('band',[90,700],noise(int(4*SR)),1)*env(int(4*SR),.6,.02),.035,0,.5)
for t in(.35,.62,.7,1.5,1.9): F(t,crackle(.12,90),.12,rng.uniform(-.4,.4))
F(1.0,clack(),.75,0,1.1); F(1.03,tone(118,.5,1,.002,.4),.12,0,.6)
t=tvec(.5); pp=(np.sign(np.sin(2*np.pi*70*t))*np.exp(-t/.02)+np.sin(2*np.pi*62*t)*np.exp(-t/.09)*1.4+bq('high',1500,noise(len(t)),1)*np.exp(-t/.004)); F(2.2,np.tanh(pp*2)*.8,.95,0,.9); F(2.13,crackle(.08,300),.35); F(2.26,crackle(.2,160),.2)
n=int(1.28*SR); q=np.arange(n)/SR; fb=np.zeros(n)
for f0,a,on in((659.3,.55,0),(1318.5,.8,.25),(1977.5,.45,.5),(2637,.5,.7)): fb+=a*np.sin(2*np.pi*np.cumsum(f0*(1+.0016*np.sin(2*np.pi*5.1*q)*q))/SR)*np.clip((q-on)/.6,0,1)**2
F(2.32,np.tanh(fb*(.2+1.6*(q/1.28)**2))*env(n,.05,.012),.26,0,.55)
# 4 : déflagration, gerbes, claquements de rampes
F(4,boom(2.2),.75); F(4,gerb(1.8),.42,-.85); F(4,gerb(1.8),.42,.85)
for t in(4.375,4.75,5.0,5.25,5.5,5.75,6.0,6.375,6.75,7.0,7.25): F(t,clack(),.13,rng.uniform(-.7,.7),.5)
for i in range(26): F(4.3+i*.055,ting(5200+i*70,.5,.12),.05,-.8+i*.063,.2)     # les ampoules, une à une
F(4.5,sweepn(1.6,300,1500),.35,-.5); F(4.8,sweepn(1.6,300,1500),.35,.5)
for t,p in((5.2,-1),(6.6,1),(8.1,-1),(9.0,1)):
    x=sweepn(.7,1500,3800,1.6); pn=np.linspace(p,-p,len(x)); F(t,np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)]),.28); F(t+.3,ting(3300,.6,.5),.08,0,.8)
F(9.35,sweepn(.9,900,180),.35)
# 10-17 : poids des objets, puis le retardataire
def thunk(f=74,v=1): t=tvec(.2); return (np.sin(2*np.pi*f*(1+.5*np.exp(-t/.01))*t)*np.exp(-t/.04)+bq('band',[300,1800],noise(len(t)),1)*np.exp(-t/.01)*.6)*v
for i in range(12): F(10+i*.5+.02,thunk(),.3,0,.4); F(10+i*.5+.02,ting(1900,.3,.15),.06,(-1)**i*.6)
for t in(12.0,13.0): F(t,sweepn(.5,500,1600),.22,-.4); F(t,sweepn(.5,500,1600),.22,.4)
F(16.02,hum(.9)*env(int(.9*SR),.1,.05),.05); F(16.42,sweepn(.12,500,900),.1,.1); F(16.55,thunk(150,.7),.55,.08,.8); t=tvec(.4); F(16.57,(np.sin(2*np.pi*415*t)+.5*np.sin(2*np.pi*837*t))*np.exp(-t/.07),.14,.08,.8)
# 17-24 : douilles, trajectoires, fleur, oiseau, explosion
F(16.93,sweepn(.6,2500,300),.4); F(17,boom(1.8,52),.45)
for i in range(38): F(17.3+rng.uniform(0,4.2),ting(rng.uniform(2600,5200),rng.uniform(.4,1),.8),.11,rng.uniform(-.9,.9),.9)
for t,p in((17.75,1),(18.25,-1),(18.75,1),(19.5,-1),(20.0,1),(20.5,-1)):
    x=sweepn(.42,5200,900,2.2); pn=np.linspace(p,-p,len(x)); F(t,np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)]),.5)
for i in range(30): F(19.4+i*.07,ting(3000+i*60,.8,.4),.1,np.sin(i)*.7,.6)      # elles s'emboîtent
for i in range(5): F(21.62+i*.1,ting(1046*[1,1.26,1.5,2,2.52][i],.6,1.2),.12,0,1.6)
def bird():
    out=np.zeros(int(.75*SR))
    for t0,f0,f1,d in((0,3400,4300,.07),(.1,4300,3500,.06),(.19,3600,4700,.09),(.36,4500,3300,.05),(.43,4500,3300,.05),(.5,4600,5200,.13)):
        q=tvec(d); x=np.sin(2*np.pi*np.cumsum(np.linspace(f0,f1,len(q))+180*np.sin(2*np.pi*34*q))/SR)*np.sin(np.pi*q/d)**.8; i=int(t0*SR); out[i:i+len(x)]+=x
    return out
F(22.27,bird(),.2,.15,1.0)
F(23,boom(3.0,41),1.05,0,.6); F(23.02,crackle(2.2,160,1,.7),.5,0,.5)
for i in range(46): F(23.05+rng.exponential(.5),ting(rng.uniform(2400,6000),1,.5),.12,rng.uniform(-1,1),.4)
# 24-31 : néons qui lâchent, papillons
def buzz(d): t=tvec(d); x=signal.sawtooth(2*np.pi*100*t)+.6*signal.sawtooth(2*np.pi*200.7*t); return bq('band',[900,5200],x,1)*env(len(t),.004,.02)
for t in(24.6,24.9,25.7,26.3,26.45,27.4,28.0,28.1,28.9,29.3,29.6,30.0): F(t,buzz(rng.uniform(.05,.22)),.16,rng.uniform(-.8,.8)); 
for t in(27.0,28.0,28.75,29.25,29.75,30.25): F(t,clack(),.22,rng.uniform(-.8,.8),.8); F(t+.01,tone(np.linspace(320,60,int(.5*SR)),.5,1,.003,.3),.08)
def wing(d,rate,v=1): t=tvec(d); return bq('band',[250,2600],noise(len(t)),1)*(.5+.5*np.sin(2*np.pi*rate*t))**3*v
x=wing(4.6,13)*np.interp(tvec(4.6),[0,1.2,2.6,4.6],[.1,1,.8,.2]); pn=np.linspace(-.9,.8,len(x)); F(24.6,np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)]),.3)
def alien(d,seed,base=900):
    r=np.random.default_rng(seed); n=int(d*SR); q=np.arange(n)/SR; m=int(d*13)+2; st=np.repeat(r.uniform(-9,14,m),n//m+1)[:n]; st=signal.lfilter([.01],[1,-.99],st); f=base*2**(st/12)
    car=np.sin(2*np.pi*np.cumsum(f)/SR+3.2*np.sin(2*np.pi*np.cumsum(f*1.41)/SR)*(.5+.5*np.sin(2*np.pi*3.1*q))); gt=np.repeat((r.random(m)>.3).astype(float),n//m+1)[:n]; gt=signal.lfilter([.02],[1,-.98],gt); return reso(car,1700,2)*gt*np.sin(np.pi*q/d)**.5+car*gt*.15
for t0,d,sd_,b,p,g_ in((25.2,.8,1,900,-.6,.12),(26.6,.9,2,1300,.7,.14),(27.8,.8,3,700,-.8,.16),(28.6,1.0,4,1100,.5,.18),(29.3,1.2,5,820,-.3,.2),(29.8,1.1,6,1500,.8,.17)): F(t0,alien(d,sd_,b),g_*1.2,p,.9)
def click(f,v=1): t=tvec(.03); return reso(np.concatenate([noise(30),np.zeros(len(t)-30)]),f,14)*v*2.2
T0=25.0
while T0<30.9:
    dens=.02+.22*np.clip((30-T0)/5,0,1); F(T0,click(rng.uniform(1800,6200)),.35*rng.uniform(.4,1),rng.uniform(-1,1),.3); T0+=rng.exponential(dens)
x=wing(2.4,21)+.7*wing(2.4,27)+.6*wing(2.4,17); F(28.9,x*np.interp(tvec(2.4),[0,1.5,2.05,2.4],[0,.6,1,0]),.55); F(30.1,sweepn(1.0,300,3200),.6,0,.6)
# 31-37 : le vent, le feu, la canette, l'enseigne, le grondement
n=int(6.3*SR); q=np.arange(n)/SR
for c in(-.6,.6):
    x=bq('band',[260,1500],noise(n),1)*(.55+.45*np.sin(2*np.pi*.23*q+c*2))*env(n,1.0,.3); F(30.8,x,.085,c,.3)
F(31.2,crackle(5.4,16),.3,.12,.15); F(31,bq('low',300,noise(int(5.8*SR)),1)*env(int(5.8*SR),.6,.4),.03,.12)
for t in(31.9,32.0,33.4,34.6,34.7,35.5): F(t,buzz(.09),.05,.7,.8)
for i in range(9): F(32.3+i*.19+rng.uniform(-.03,.03),ting(1650+rng.uniform(-120,260),1,.22)*.6+thunk(420,.3)[:int(.2*SR)].sum()*0,.13*(1-i*.06),-.5+i*.05,.35)
for i in range(3): t0=33.2+i*.9; F(t0,tone(3950+20*np.sin(np.arange(int(.35*SR))/40.),.35,1,.05,.1)*(.5+.5*np.sign(np.sin(2*np.pi*28*tvec(.35)))),.012,.8-.3*i,.8)   # un grillon
F(34.4,sweepn(.5,900,500),.03,0,.4)
n=int(1.85*SR); q=np.arange(n)/SR; F(35.15,(np.sin(2*np.pi*36*q+2*np.sin(2*np.pi*3.3*q))+bq('low',110,noise(n),1)*1.5)*(q/1.85)**2.2*env(n,.01,.01),.6,0,.2)
F(36.0,sweepn(1.02,250,5200,1,np.linspace(0,1,int(1.02*SR))**2.4),.7,0,.4); rc=CR[0][:int(1.0*SR)][::-1]*np.linspace(0,1,int(1.0*SR))**1.5; F(36.0,rc,.5)
# 37-44 : feux d'artifice, éclairs, plongée
FW=[37.0,37.75,38.5,39.5,40.5,41.0,41.75,42.5,43.0,43.5]
for i,t in enumerate(FW): F(t,boom(1.5,60),.4 if i else .8,(-1)**i*.6,.5); F(t+.15,crackle(1.1,150,1,.4),.32,(-1)**i*.6,.4)
for t in(38.1,40.1,42.1): F(t,bq('low',500,noise(int(1.6*SR)),1)*np.exp(-tvec(1.6)/.5)*np.minimum(1,tvec(1.6)/.02),.5,rng.uniform(-.6,.6),.6)
F(40.4,sweepn(3.6,250,3800,.9,np.interp(np.linspace(0,1,int(3.6*SR)),[0,.7,.97,1],[0,.7,1,0])),.4,0,.3)
for t,p in((40.8,1),(41.3,-1),(41.9,1),(42.3,-1),(42.9,1),(43.3,-1)):
    x=sweepn(.35,2500,700,1.8); pn=np.linspace(p,-p,len(x)); F(t,np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)]),.4)
F(42.0,alien(1.6,9,1200),.09,0,.8)
# 44-49 : retour triomphal, dernières gerbes, le cri de l'aigle
F(44,boom(2.2),.8); F(44,gerb(1.6),.35,-.8); F(44,gerb(1.6),.35,.8)
F(48,boom(2.6,42),1.0); 
for p in(-.9,-.4,.4,.9): F(48+abs(p)*.03,gerb(1.6),.42,p)
def eagle(d=.98):
    n=int(d*SR); q=np.arange(n)/SR; f=np.interp(q/d,[0,.07,.25,.7,1],[2300,3350,3150,2450,2050])*(1+.012*np.sin(2*np.pi*31*q)+.004*noise(n).cumsum()/np.sqrt(np.arange(1,n+1))); ph=2*np.pi*np.cumsum(f)/SR
    x=np.sin(ph)+.45*np.sin(2*ph+.4)+.22*np.sin(3*ph)+.35*np.sin(ph*.5); x=np.tanh(x*1.3*(1+.35*np.sin(2*np.pi*62*q)))+.25*reso(noise(n),2800,3); return x*np.interp(q/d,[0,.05,.6,1],[0,1,.75,.35])
F(48.06,eagle(),.62,0,.5)
# 49-52 : le gag
fxg=buf()
def G(t,x,g=1,p=0): add(fxg,t,x,g,p)
G(49.0,clack(),.55); G(49.3,hum(2.45)*env(int(2.45*SR),.5,.01),.022)
x=wing(.75,15)*np.linspace(.3,1,int(.75*SR)); pn=np.linspace(.8,0,len(x)); G(50.15,np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)]),.12)
for t,f in((50.95,3100),(51.03,2500),(51.09,3700)): G(t,click(f),.35)
t=tvec(.2); pet=(noise(len(t))*np.exp(-t/.006)*1.4+bq('band',[700,2600],noise(len(t)),1)*np.exp(-t/.02)*1.2+np.sin(2*np.pi*(320*np.exp(-t/.05)+90)*t)*np.exp(-t/.03)*.5); G(51.2,np.tanh(pet*1.6),.5)
G(51.24,crackle(.35,60,1,.12),.16); G(51.78,clack(),.62)
gag=fxg+conv(fxg,HALL)*.10

# ---------- mixage ----------
rhyW=closing(rhy,27.5,31.0,9000,300)
l1=np.vstack([lead1*.8,lead1*.62]); l2=np.vstack([lead2*.5,lead2*.75]); leads=l1+l2*.62
ld=delay(lead1+lead2*.5,.375,.42)
sw=np.interp(tt,[30.6,31.0],[1,0]); sw=np.where(tt>=36.9,1,sw)   # tout s'efface avant la clairière
bassS=np.vstack([bass,bass])
# chaque piste est ramenée à un niveau de référence mesuré là où elle joue, puis dosée en dB
def nrm(x,a,b): return 1/np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())
dB=lambda v:10**(v/20)
g_rh=nrm(rhyW,4,10)*dB(-19.0); g_ba=nrm(bassS,4,10)*dB(-18.5); g_dr=nrm(drums,4,10)*dB(-16.0); g_ld=nrm(leads,37,44)*dB(-18.0); g_ch=nrm(cho,44,49)*dB(-20.0); g_sy=nrm(syn,4,10)*dB(-25.5); g_cl=nrm(cleanS,31,36)*dB(-25.5)
rhyW*=g_rh; bassS=bassS*g_ba; drums*=g_dr; leads*=g_ld; ld*=g_ld; cho*=g_ch; syn*=g_sy; cleanS*=g_cl; g_dl=g_dr; snr=snr*g_dr; cym=cym*g_dr
rhd=np.interp(tt,[36.95,37,43.95,44],[1,.72,.72,1]); syd=np.where((tt>31)&(tt<37),1.1,1)
STEMS=dict(guitares=rhyW*sw*rhd,basse=bassS*np.where((tt>31)&(tt<36.9),.75,1),batterie=drums*np.where((tt>30.95)&(tt<35.9),0,1),solo=leads*sw+ld*.42*np.where((tt>31.2)&(tt<37),0,1),claire=cleanS,synthe=syn*syd,choeurs=cho)
mix=sum(STEMS.values())
send=(leads*.30*sw+cleanS*.75+cho*.45+snr*.10+syn*.35*syd+rhyW*.05*sw+cym*.05)
wet=conv(send,HALL)*.55+conv(cleanS*.25+leads*.12*sw,PLATE)
FXG=.40
mix=mix+wet+fx*FXG+conv(fxr,HALL)*FXG*.5
# silences voulus
def cut(x,a,b,fi=.004,fo=.004,fl=0.0):
    e=np.interp(tt,[a-fi,a,b-fo,b],[1,fl,fl,1]); return x*e
S_int=mix.copy()
mix=cut(mix,3.62,3.995,.012,.004,.012)
mix=cut(mix,16.14,16.38,.03,.02,.10)
mix[:,int(22.2*SR):int(22.25*SR)]*=np.linspace(1,.0,int(22.25*SR)-int(22.2*SR))
mus=mix[:,int(22.25*SR):int(22.995*SR)]; brd=(fx*FXG*1.6+conv(fxr,HALL)*FXG*.8)[:,int(22.25*SR):int(22.995*SR)]; mix[:,int(22.25*SR):int(22.995*SR)]=brd*np.interp(np.arange(brd.shape[1]),[0,200,brd.shape[1]-300,brd.shape[1]],[0,1,1,.2])
z=int(48.985*SR); mix[:,z:z+int(.015*SR)]*=np.linspace(1,0,int(.015*SR)); mix[:,z+int(.015*SR):]=0
mix+=gag*.45
# matriçage
mix=np.vstack([bq('high',28,mix[c],2) for c in(0,1)]); mix=np.vstack([peak(peak(mix[c],240,-2,.8),8500,4,.6) for c in(0,1)])
mix/=np.abs(mix).max(); 
auto=np.interp(tt,[0,3.99,4,30.9,31.4,35.5,36.9,37,48.98,49.0,52],[1.25,1.25,1,1,1,1,1,1,1.05,1.2,1.2]); mix*=auto
drive=float(sys.argv[1]) if len(sys.argv)>1 else 3.0
mix=np.tanh(mix*drive*.72)/np.tanh(1.0*max(1,drive*.72))
l_,r_=mix[0].copy(),mix[1].copy(); lib.limiter(l_,r_,N,.82,96,.00025); mix=np.vstack([l_,r_])
e=np.ones(N); e[-int(.05*SR):]=np.linspace(1,0,int(.05*SR)); mix*=e
wavfile.write('mix.wav',SR,(mix.T*32767).astype(np.int16)); np.save('/tmp/pm_mix.npy',mix.astype(np.float32))
rms=lambda a,b:20*np.log10(np.sqrt((mix[:,int(a*SR):int(b*SR)]**2).mean())+1e-9)
print(' '.join('%.1f:%d'%(a,rms(a,a+.5)) for a in np.arange(0,52,.5))); print('crête',np.abs(mix).max())
STEMS['bruitages']=fx*FXG
for nm,x in STEMS.items(): print(nm,[round(20*np.log10(np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())+1e-9),1) for a,b in((4,10),(10,16),(17,21),(25,29),(31,36),(37,43),(44,48))])

json.dump({'solo':SOLO_J,'kick':sorted(set(KL)),'snare':sorted(set(SL))},open('reperes.json','w'))
