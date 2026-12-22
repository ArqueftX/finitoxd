# Iron Man (2008), « Ce qui frappait bat encore » : musique et bruitages originaux, 38 s en boucle parfaite, 19 mesures à 120 BPM, fa dièse mineur.
# Pour la refaire : gcc -O3 -ffast-math -shared -fPIC -o ks.so ks.c -lm ; python3 iron-man-2008-musique.py ; ffmpeg -i mix.wav -b:a 192k ../iron-man-2008.mp3
# Un coup toutes les deux secondes, du début à la fin : marteau, impulsion électronique, verrouillage, caisse claire doublée d'une enclume, puis cœur.
# Guitares en double piste (cordes à modèle physique, ampli et baffle simulés), basse, batterie, turbine, bourdonnement, forge.
import numpy as np, ctypes, json, sys
from scipy import signal
from scipy.io import wavfile
SR=44100; T=38.0; N=int(SR*T); rng=np.random.default_rng(2008)
lib=ctypes.CDLL('./ks.so'); D=ctypes.c_double; PD=np.ctypeslib.ndpointer(np.float64,flags='C')
lib.pluck.argtypes=[PD,ctypes.c_int,D,D,D,D,D,D,ctypes.c_int,D]; lib.lead.argtypes=[PD,ctypes.c_int,D,PD,PD,PD,D]
lib.saw.argtypes=[PD,ctypes.c_int,D,PD,D,D]; lib.limiter.argtypes=[PD,PD,ctypes.c_int,D,ctypes.c_int,D]
mf=lambda m:440*2**((m-69)/12); buf=lambda:np.zeros((2,N)); dB=lambda v:10**(v/20); tt=np.arange(N)/SR; ST=1/6
def add(b,t,x,g=1.0,pan=0.0):          # écriture circulaire
    if x.ndim==1:
        a=(pan+1)*np.pi/4; x=np.vstack([x*np.cos(a)*1.414,x*np.sin(a)*1.414])
    i=int(round(t*SR)); k=(i+np.arange(x.shape[1]))%N
    np.add.at(b[0],k,g*x[0]); np.add.at(b[1],k,g*x[1])
def add1(b,t,x): np.add.at(b,(int(round(t*SR))+np.arange(len(x)))%N,x)
def circ(f,x,pre=3.0):                 # applique un traitement comme si la boucle tournait déjà
    p=int(pre*SR); return f(np.concatenate([x[-p:],x]))[p:]
def env(n,a,r):
    e=np.ones(n); a=max(1,int(a*SR)); r=max(1,int(r*SR)); e[:min(a,n)]*=np.linspace(0,1,a)[:min(a,n)]; k=min(r,n); e[-k:]*=np.linspace(1,0,r)[-k:]; return e
def bq(kind,f,x,order=2): return signal.sosfilt(signal.butter(order,np.clip(np.array(f)/(SR/2),1e-4,.98),kind,output='sos'),x)
def peak(x,f,g,q):
    A=10**(g/40); w=2*np.pi*f/SR; al=np.sin(w)/(2*q); c=np.cos(w); b=[1+al*A,-2*c,1-al*A]; a=[1+al/A,-2*c,1-al/A]; return signal.lfilter(np.array(b)/a[0],np.array(a)/a[0],x)
def reso(x,f,q): b,a=signal.iirpeak(min(f,SR*.49)/(SR/2),q); return signal.lfilter(b,a,x)
def noise(n): return rng.standard_normal(n)
def tvec(d): return np.arange(int(d*SR))/SR
def panmove(x,p0,p1): pn=np.linspace(p0,p1,len(x)); return np.vstack([x*np.sqrt((1-pn)/2),x*np.sqrt((1+pn)/2)])*1.2
# ---------- réverbérations (convolution circulaire)
def ir(dur,t60,lo,hi,pre=.012,gate=None):
    n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((2,n+int(pre*SR)))
    for c in range(2):
        x=noise(n)*(10**(-3*t/t60) if gate is None else np.where(t<gate,10**(-.35*t/gate),np.exp(-(t-gate)/.012))); out[c,int(pre*SR):]=bq('band',[lo,hi],x,1)
    return out/np.sqrt((out**2).sum()/2)
HALL=ir(4.2,4.0,170,6200,.03); ROOM=ir(.6,.45,120,8000,.004); GATE=ir(.42,1,260,7500,.006,.27); PLATE=ir(2.2,2.0,350,8500,.01); SMALL=ir(.35,.28,250,5200,.003)
def conv(x,I): return np.vstack([np.fft.irfft(np.fft.rfft(x[c])*np.fft.rfft(I[c],N),N) for c in(0,1)])
# ---------- guitares
def cab(y):
    y=bq('high',85,y,2); y=peak(y,125,3.5,1.1); y=peak(y,420,-2.5,.8); y=peak(y,1150,-2,.9); y=peak(y,2600,5,1.1); y=peak(y,3900,3,1.6); y=bq('low',5800,y,4); return bq('low',7500,y,2)
def amp(x,drive=26,tight=120,bright=1.0):
    x=bq('high',tight,x,1); x=peak(x,750,7,.7); x=peak(x,1800,4*bright,.8); u=signal.resample_poly(x,4,1); u=np.tanh(u*drive+.18)-np.tanh(.18)
    b,a=signal.butter(1,[60/(SR*2),9000/(SR*2)],'band'); u=np.tanh(signal.lfilter(b,a,u)*2.4); return cab(signal.resample_poly(u,1,4)[:len(x)])
def lamp(x,drive=34):
    y=bq('high',180,x,1); y=peak(y,900,6,.7); u=signal.resample_poly(y,4,1); u=np.tanh(u*drive+.1); u=np.tanh(1.8*signal.lfilter(*signal.butter(1,[90/(SR*2),7000/(SR*2)],'band'),u)); return peak(cab(signal.resample_poly(u,1,4)[:len(x)]),2200,2,.9)
def strum(b,t,notes,dur,seed,mute=False,det=0.0,spread=.004,bright=.75,a=1.0):
    n=int((dur+.03)*SR)
    for k,m in enumerate(notes):
        x=np.zeros(n); f=mf(m)*2**(det/1200)*(1+rng.normal(0,.0006)); lib.pluck(x,n,SR,f,.28 if mute else 5.5,.35 if mute else bright,.13+.03*k,.62 if mute else .93,seed*31+k,a*(1.15 if mute else 1)*(1-.11*k))
        x*=env(n,.0008,.018 if mute else .03); add1(b,t+k*spread,x)
P=lambda r:[r,r+7,r+12]
def solo(notes):
    n=N+int(3*SR); o0=int(3*SR); fq=np.full(n,mf(76)); exc=np.zeros(n); g=np.full(n,.90); gate=np.zeros(n)
    for t,d,m,o in notes:
        i=o0+int(t*SR); L=min(int(d*SR),n-i); q=np.arange(L)/SR; b=o.get('b',0); bt=o.get('bt',.09); c=np.where(q<bt,b*(1-np.sin(np.pi/2*np.clip(q/bt,0,1))),0.0)
        if 'to' in o: c=c+o['to']*np.clip((q-o.get('td',.1))/.12,0,1)
        c=c+o.get('v',0)*np.sin(2*np.pi*5.6*q)*np.clip((q-.16)/.2,0,1); fq[i:i+L]=mf(m+c); g[i:i+L]=o.get('g',.9997)
        P0=int(SR/mf(m)); e=signal.lfilter([.6],[1,-.4],noise(P0+40)*o.get('a',.9)); k=max(2,int(P0*(.5 if o.get('h') else .17))); e2=e.copy(); e2[k:]-=e[:-k]; exc[i:i+len(e2)]+=e2[:max(0,min(len(e2),n-i))]*.5; gate[i:i+L]=1
    fq=signal.lfilter([.02],[1,-.98],fq,zi=[fq[0]*.98])[0]; x=np.zeros(n); lib.lead(x,n,SR,fq,exc,g,.92); gate=signal.lfilter([.004],[1,-.996],gate); return (x*gate)[o0:]
def delay(x,dt,fb,lo=400,hi=4200,n=5):
    out=buf(); y=x.copy()
    for k in range(1,n+1): y=bq('band',[lo,hi],y,1)*fb; d=int(k*dt*SR); out[k%2]+=np.roll(y,d)*1.3; out[(k+1)%2]+=np.roll(y,d)*.45
    return out
def clean(notes,seed,bright=.45,pos=.2):
    b=np.zeros(N)
    for t,m,d,a in notes:
        n=int((d+.5)*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m)*(1+rng.normal(0,.0003)),4.6,bright,pos,.9,int(t*1000)+seed,a)
        q=np.arange(n)/SR; x=np.interp(q+.00022*np.sin(2*np.pi*5.1*q)*np.clip((q-.25)/.4,0,1)*(d>.6),q,x)      # vibrato du doigt
        add1(b,t,x*env(n,.002,.5))
    def tone(x): x=np.tanh(x*2.1)/1.6; x=peak(x,300,1.5,.8); x=peak(x,2300,3.5,.9); return bq('low',5200,bq('high',95,x,1),2)
    return circ(tone,b)
# 0-4 : la question, seule. Le Rém6 sous la dernière note, et le vide où la réponse devrait venir
def bn(t,m,d,a=1.0): n=int((d+.02)*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m),2.2,.5,.1,.78,int(t*991),a); add1(bd,t,x*env(n,.001,.02))
def bt_(b): l=bq('low',220,b,2); h=np.tanh(bq('band',[220,2600],b,1)*5)*.35; return peak(peak(np.tanh((l*1.5+h)*1.1),85,2,1),900,2,1)
def pno(m,d,v=1.0,bright=1.0):
    f0=mf(m); n=int((d+.35)*SR); q=np.arange(n)/SR; x=np.zeros(n); Bk=.00035*2**((m-60)/14)
    for k in range(1,26):
        f=k*f0*np.sqrt(1+Bk*k*k)
        if f>11000: break
        a=(1/k**(1.05-.25*bright))*abs(np.sin(np.pi*k*.12))*np.exp(-k*.05/bright); de=(2.6*2**(-(m-60)/18))/(1+.28*k)
        for dt in(-.9,.7): x+=a*np.sin(2*np.pi*f*(1+dt*.00028)*q+rng.uniform(0,6))*(np.exp(-q/de)*.7+.3*np.exp(-q/(de*3)))
    x[:int(.02*SR)]+=bq('low',2600,noise(int(.02*SR)),1)*np.exp(-np.arange(int(.02*SR))/SR/.004)*.6; return x*v*.22*env(n,.0012,.32 if d>.4 else .10)
def brass(notes,d,v=1.0,sc=.8):
    n=int((d+.09)*SR); q=np.arange(n)/SR; out=np.zeros((2,n))
    for i,m in enumerate(notes):
        for k in range(3):
            f=mf(m)*2**((rng.normal(0,5)-sc*100*np.exp(-q/.028)+7*np.sin(2*np.pi*5.2*q+k)*np.clip((q-.2)/.2,0,1))/1200); x=np.zeros(n); lib.saw(x,n,SR,f.astype(np.float64),rng.random(),1.0)
            e=np.minimum(1,q/.022)*(.72+.28*np.exp(-q/.09)); lo=bq('low',900,x,2); hi=bq('low',5200,x-lo,2)*np.interp(q,[0,.03,.12,d],[.1,1.25,.85,.7]); y=peak((lo+hi)*e,1350,5,1.1); p=[-.45,.0,.45][k]+(.2 if i%2 else -.2)*.5; out[0]+=y*np.sqrt((1-p)/2); out[1]+=y*np.sqrt((1+p)/2)
    return np.tanh(out/len(notes)*.8)*env(n,.003,.07)*v
FORM={'o':[(450,1,9),(800,.6,9),(2830,.12,12),(3500,.08,14)],'a':[(730,1,8),(1150,.7,9),(2600,.22,12),(3400,.12,14)],'u':[(330,1,9),(700,.35,9),(2500,.05,12)]}
def choir(notes,d,v0='o',v1='a',vo=7,a=.05,r=.16,scoop=.7,gl=0.0):
    n=int((d+r)*SR); q=np.arange(n)/SR; L_=np.zeros((2,n))
    for m in notes:
        for v in range(vo):
            dl=rng.uniform(0,.03); f=mf(m)*2**((rng.normal(0,7)+9*np.sin(2*np.pi*rng.uniform(4.8,5.8)*q+rng.uniform(0,6))*np.clip(q-.2,0,1)-scoop*100*np.exp(-q/.05)+6*np.interp(q,np.linspace(0,d+r,9),rng.standard_normal(9))+gl*100*(q/d)**1.6*rng.uniform(.6,1.4))/1200)
            x=np.zeros(n); lib.saw(x,n,SR,f.astype(np.float64),rng.random(),1.0); x+=bq('high',2500,noise(n),1)*.05; x*=np.clip((q-dl)/a,0,1); p=rng.uniform(.1,.9); L_[0]+=x*np.sqrt(1-p); L_[1]+=x*np.sqrt(p)
    L_=signal.lfilter([1],[1,-.75],L_)/vo; fm=lambda k:np.vstack([sum(gn*reso(L_[c],f,Q) for f,gn,Q in FORM[k]) for c in(0,1)]); w=np.clip(q/(d*.55),0,1); y=fm(v0)*(1-w)+fm(v1)*w+L_*.03; return bq('high',160,y,1)*env(n,.02,r)
def kick(): t=tvec(.42); f=48+130*np.exp(-t/.022)+40*np.exp(-t/.006); x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.13)+bq('band',[2500,6500],noise(len(t)),1)*np.exp(-t/.005)*.9; return np.tanh(x*1.7)*.75
def snare(): t=tvec(.42); x=(np.sin(2*np.pi*np.cumsum(180+70*np.exp(-t/.012))/SR)*np.exp(-t/.08)+.55*np.sin(2*np.pi*322*t)*np.exp(-t/.05)); nz=bq('high',1300,noise(len(t)),1); return np.tanh((x*.85+nz*(np.exp(-t/.10)*.42+np.exp(-t/.012)*.6))*1.5)*.7
def tom(f): t=tvec(.7); x=np.sin(2*np.pi*np.cumsum(f*(1+.55*np.exp(-t/.03)))/SR)*np.exp(-t/.2)+.3*np.sin(2*np.pi*np.cumsum(f*1.59*(1+.3*np.exp(-t/.03)))/SR)*np.exp(-t/.09)+bq('band',[800,5000],noise(len(t)),1)*np.exp(-t/.012)*.7; return np.tanh(x*1.4)*.7
MET=np.array([263.,400,421,474,587,845,1123,1371,1743,2117,2689,3331])
def metal(d,hp,dec,seed,br=.35):
    r=np.random.default_rng(seed); t=tvec(d); x=sum(np.sign(np.sin(2*np.pi*f*t+r.uniform(0,6)))*r.uniform(.4,1) for f in MET*r.uniform(1.5,2.4)); x=x/6*(1-br)+r.standard_normal(len(t))*br*1.6; return bq('high',hp,x,3)*sum(a*np.exp(-t/q) for a,q in dec)*np.minimum(1,t/.0008)
HH=[metal(.14,7000,[(1,.024)],s) for s in range(4)]; HO=metal(.5,6500,[(1,.17)],9); CR=[metal(2.8,2600,[(.75,.9),(.8,.12)],s,.55) for s in(11,12,13)]; K=kick(); S=[snare() for _ in range(3)]; TM=[tom(f) for f in(165,135,105,82)]
def k(t,v=1): add(drum,t,K,v); KL.append(round(t,3)) if v>.5 else None
def s(t,v=1): add(snr,t,S[int(t*8)%3],v,.04); SL.append(round(t,3)) if v>.6 else None
def h(t,v=.5,o=False): add(cym,t,HO if o else HH[int(t*16)%4],v*.5,.35)
def cr(t,v=1,p=-.4): add(cym,t,CR[int(t*3)%3],v*.42,p)
def tm(t,j,v=1): add(drum,t,TM[j],v,[.5,.15,-.2,-.5][j])
def clap(t,v=.5):
    for z in range(4): add(snr,t+z*.010,bq('band',[900,3400],noise(int(.1*SR)),1)*np.exp(-tvec(.1)/.022),v*.55,(-.6,.6,-.2,.3)[z])
fx=buf(); fxr=buf(); fxb=buf()          # fxb : la chambre (petite pièce)
def F(t,x,g=1,p=0,rv=.25): add(fx,t,x,g,p); add(fxr,t,x,g*rv,p)
def R(t,x,g=1,p=0): add(fxb,t,x,g,p)
def sweepn(d,f0,f1,q=1.2,shape=None):
    n=int(d*SR); x=noise(n); out=np.zeros(n); H=512; w=np.hanning(H*2)
    for i in range(0,n-H*2,H): f=f0*(f1/f0)**(i/n); X=np.fft.rfft(x[i:i+H*2]*w); fq=np.fft.rfftfreq(H*2,1/SR); X*=np.exp(-(np.log((fq+1)/f)/(.6/q))**2); out[i:i+H*2]+=np.fft.irfft(X)
    return out*(shape if shape is not None else np.sin(np.pi*np.linspace(0,1,n))**1.4)
def boom(d=2.4,f=46,v=1): t=tvec(d); x=np.sin(2*np.pi*np.cumsum(f*(1+1.6*np.exp(-t/.045)))/SR)*np.exp(-t/(d*.22)); nz=bq('low',900,noise(len(t)),1)*np.exp(-t/(d*.13))*1.1+bq('band',[900,6000],noise(len(t)),1)*np.exp(-t/.05)*.8; return np.tanh((x*1.1+nz)*1.5)*v*.8
def crackle(d,rate,v=1,dec=None):
    n=int(d*SR); x=np.zeros(n)
    for i in rng.integers(0,n-400,rng.poisson(rate*d)): L2=rng.integers(20,260); x[i:i+L2]+=noise(L2)*np.exp(-np.arange(L2)/(L2*.2))*rng.uniform(.2,1)
    x=bq('band',[1200,9000],x,1); return (x*np.exp(-np.arange(n)/SR/dec) if dec else x)*v
def ting(f,v=1,d=.7):
    t=tvec(d); x=np.zeros(len(t))
    for r_,a_,q_ in((1,1,.28),(2.71,.6,.16),(5.15,.35,.09),(1.47,.3,.2),(8.2,.15,.04)):
        if f*r_<18000: x+=a_*np.sin(2*np.pi*f*r_*t+rng.uniform(0,6))*np.exp(-t/(q_*d/.7))
    x[:80]+=noise(80)*.6*np.linspace(1,0,80); return x*v*.4
def tone(f,d,v=1,a=.005,r=.05): n=int(d*SR); return np.sin(2*np.pi*np.cumsum(np.broadcast_to(f,n))/SR)*env(n,a,r)*v
def clunk(f=90,v=1,d=.5): t=tvec(d); return (np.sin(2*np.pi*f*(1+.6*np.exp(-t/.008))*t)*np.exp(-t/.07)*1.1+sum(a*np.sin(2*np.pi*q*t)*np.exp(-t/e) for q,a,e in((311,.5,.09),(523,.4,.12),(1187,.3,.06),(2210,.22,.04)))+bq('band',[500,5200],noise(len(t)),1)*np.exp(-t/.007)*1.1)*v*.6
def slam(v=1,f=70): t=tvec(.6); return np.tanh((np.sin(2*np.pi*np.cumsum(f*(1+1.2*np.exp(-t/.02)))/SR)*np.exp(-t/.09)*1.3+bq('band',[180,2400],noise(len(t)),1)*np.exp(-t/.028)*1.6+bq('high',2500,noise(len(t)),1)*np.exp(-t/.006))*1.3)*v*.7
def creak(d,f0,f1,v=1):                 # charnière : dents irrégulières dans un bois qui résonne
    n=int(d*SR); q=np.arange(n)/SR; r=np.interp(q/d,[0,.5,1],[f0,(f0+f1)/2*1.1,f1])*(1+.06*np.sin(2*np.pi*3.3*q)); ph=np.cumsum(r)/SR; x=np.diff(np.floor(ph),prepend=0)*rng.uniform(.5,1,n); return (reso(x,620,6)+.8*reso(x,1330,8)+.5*reso(x,2450,9))*np.sin(np.pi*q/d)**.6*v*6
# le disque : souffle, craquements ; une poussière revient à chaque tour (16 tours en 29 s)
def zap(d,seed):
    r=np.random.default_rng(seed); n=int(d*SR); q=np.arange(n)/SR; f=np.interp(q,np.linspace(0,d,8),r.uniform(70,150,8)); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); x=bq('band',[800,8000],x,1)+.5*bq('high',3000,noise(n),1)*(np.sin(2*np.pi*np.cumsum(f)/SR)>.3); return x*np.interp(q,np.linspace(0,d,14),np.r_[0,r.uniform(.1,1,12),0])# ================================================================ repères communs à l'image et au son
FA=42                                                       # fa dièse grave
COUPS=[.5,2.5,4.5]; NERV=[14+.5*i for i in range(10)]; ART=[15.25,16.25,17.25]; PIS=[18.75,19.0,19.25,19.5]; CHARGE=[21.5,22.0,22.45,22.85,23.2,23.5,23.75,23.96,24.14,24.3]; X=.125
drum=buf(); snr=buf(); cym=buf(); bd=np.zeros(N); KL=[]; SL=[]
env2=lambda q,P:np.interp(q,[p[0] for p in P],[p[1] for p in P])
# ================================================================ le métal
def enclume(v=1.0,f=1.0,d=3.4,br=1.0):                      # masse sur enclume : partiels inharmoniques, corps grave, contact
    t=tvec(d); x=np.zeros(len(t))
    for r_,a_,q_ in((392,.55,.9),(611,.35,.6),(1046,.9,1.5),(1532,.45,.8),(2093*1.012,.75,1.25),(2791,.4,.7),(3617,.42,.55),(4709,.25,.33),(6120,.18,.2),(7930,.1,.12)):
        for dt in(-1.2,1.1): x+=a_*np.sin(2*np.pi*(r_*f+dt)*t+rng.uniform(0,6))*np.exp(-t/q_)*.5
    x*=br; x+=1.7*np.sin(2*np.pi*np.cumsum(58*(1+1.7*np.exp(-t/.018)))/SR)*np.exp(-t/.20)+bq('band',[250,2600],noise(len(t)),1)*np.exp(-t/.012)*2.0+bq('high',3000,noise(len(t)),1)*np.exp(-t/.004)*1.4
    return np.tanh(x*.9)*v*.62
def coeur(v=1.0):
    t=tvec(.85); o=np.zeros(len(t))
    for d,f,g in((0,44,1.0),(.19,56,.62)): q=np.maximum(0,t-d); o+=g*(t>=d)*(np.sin(2*np.pi*f*q*(1+.5*np.exp(-q/.02)))*np.exp(-q/.085)*np.minimum(1,q/.006)+.5*np.sin(2*np.pi*f*2.1*q)*np.exp(-q/.04))
    o+=bq('low',220,noise(len(t)),2)*(np.exp(-((t-.012)/.02)**2)+.6*np.exp(-((t-.205)/.02)**2))*2.0; return np.tanh(o*1.5)*v
def servo(d,f0,f1,v=1.0):                                   # moteur pas à pas : engrenage, sifflement
    n=int(d*SR); q=np.arange(n)/SR; e=np.sin(np.pi*np.clip(q/d,0,1))**.4; f=np.interp(q/d,[0,.2,.8,1],[f0,f1,f1*1.02,f0*.7]); ph=np.cumsum(f)/SR; x=signal.sawtooth(2*np.pi*ph)*.5+np.sin(2*np.pi*ph*7.03)*.35+np.sign(np.sin(2*np.pi*ph*.25))*.12; x=x*(.75+.25*np.sin(2*np.pi*ph/6)); return (bq('band',[350,6500],x,1)+bq('band',[2000,7000],noise(n),1)*.10)*e*v
def pneu(d=.30,v=1.0): t=tvec(d); return bq('high',1800,noise(len(t)),1)*(np.exp(-t/.05)+.35*np.exp(-t/.14))*np.minimum(1,t/.003)*v*.6
def verrou(f=150,v=1.0): return np.concatenate([clunk(f*1.5,.55*v,.05)[:int(.045*SR)],clunk(f,v,.45)])
def cliquet(n_,sp,f=2400,v=1.0):
    x=np.zeros(int((n_*sp+.15)*SR))
    for i in range(n_): y=ting(f*rng.uniform(.93,1.07),.5,.05); a=int(i*sp*SR); x[a:a+len(y)]+=y[:len(x)-a]*(.6+.4*i/n_)
    return x*v
# ================================================================ guitares, basse, batterie
gd=[]                                                       # (t, durée, fondamentale, type)
RIFF=[(0,3,0,'p'),(3,1,0,'m'),(4,1,0,'m'),(6,2,3,'p'),(8,1,0,'m'),(9,1,0,'m'),(10,2,5,'p'),(12,2,3,'p'),(14,2,-2,'p'),(16,3,0,'p'),(19,1,0,'m'),(20,1,0,'m'),(22,1,6,'p'),(23,3,5,'p'),(26,2,3,'p'),(28,1,0,'m'),(29,1,0,'m'),(30,2,-2,'p')]
def riff(t0,seq=RIFF,v=1): [gd.append((t0+a*X,d*X*(.94 if ty=='p' else .7),FA+r,ty)) for a,d,r,ty in seq]
pm=[(a,1,0,'m') for a in range(16) if a not in(2,5,7,13)]
riff(12,[(a,d,r,'m') for a,d,r,ty in pm]); riff(14,pm[:-3]+[(14,2,3,'p')]); riff(16,[(0,2,0,'p')]+[(a,1,0,'m') for a in(3,4,6,8,9,11,12)]+[(14,2,5,'p')]); riff(18,RIFF[:9]); riff(20,[(0,2,0,'p'),(2,2,3,'p'),(4,3.6,-2,'p')])
gd+=[(25.0,1.0,FA,'p')]
for t0 in(26,30): riff(t0)
gd=[g for g in gd if g[0]<33.0]+[(33.0,.24,FA+5,'p'),(33.25,.24,FA+6,'p'),(33.5,.24,FA+8,'p'),(33.75,.24,FA+10,'p')]
for t,d,r,ty in gd:                                         # la basse suit, une octave dessous
    if t>=14: bn(t,r-12 if r-12>=28 else r,d,1.05 if ty=='p' else .85)
for t in np.arange(27,33,.5): bn(t+.375,FA-12,.10,.5)
bn(34.0,FA-12,2.6,1.1); bn(25.0,FA-12,1.0,1.2)
def groove(t0,v=1.0,plein=True,hc=2):                       # une mesure : la frappe tombe sur les temps 2 et 4 ; au temps 2, l'enclume
    for a in((0,3,6,8,11,14) if plein else (0,8)): k(t0+a*X,v*(1 if a in(0,8) else .72))
    s(t0+.5,v); s(t0+1.5,v*.92)
    for a in range(0,16,hc): h(t0+a*X,(.75 if a%4==0 else .5)*v,plein and a==14)
k(12,.7); k(13,.7); [h(12+a*X,.35 if a%4 else .5) for a in range(0,16,2)]; k(12.5,.6)
groove(14,.72,False); groove(16,.85,False,2); groove(18,1.0,True)
k(20,1.1); s(20,.8); [s(20.25+i*.0625,.45+.13*i) for i in range(4)]; tm(20.125,0,.7); tm(20.1875,1,.7); k(20.5,1.3); s(20.5,1.25); cr(20.5,1.1)
k(25.0,1.4); s(25.0,1.2); cr(25.0,1.5); cr(25.0,1.2,.5)
for i in range(8): tm(25.5+i*.0625,[0,0,1,1,2,2,3,3][i],.7+.05*i)
[s(25.5+i*.125,.5+.12*i) for i in range(4)]
for b in range(4): groove(26+2*b,1.1); cr(26+2*b,1.0 if b%2==0 else .6,-.4 if b%2==0 else .5)
[s(33.0+i*.25,1.0) for i in range(4)]; [k(33.0+i*.25,1.0) for i in range(4)]; [tm(33.5+i*.0625,[0,0,1,1,2,2,3,3][i],.8) for i in range(8)]
k(34.0,1.4); s(34.0,1.0); cr(34.0,1.5); cr(34.0,1.2,.5)
LEAD=[(28.0,.44,73,{'b':-2,'bt':.10,'v':.2}),(28.5,.22,76,{}),(28.75,.70,78,{'v':.35}),(29.5,.22,76,{}),(29.75,.22,73,{}),(30.0,.62,71,{'to':2,'td':.18,'v':.3}),(30.75,.22,69,{}),(31.0,.44,71,{}),(31.5,.45,66,{'v':.3}),(32.0,.44,81,{'b':-2,'bt':.12,'v':.3}),(32.5,.22,78,{}),(32.75,.22,76,{}),(33.0,.24,78,{}),(33.25,.24,79,{}),(33.5,.24,81,{}),(33.75,.24,83,{'to':2,'td':.05}),(34.0,2.9,78,{'v':.38,'b':-1.5,'g':.9998})]
CLR=[(34.9,73,.5,.7),(35.4,76,.5,.6),(35.9,78,1.0,.75),(36.9,69,1.4,.45),(35.9,54,1.6,.6),(34.9,57,.8,.4)]
# ================================================================ 6 - 12 : l'impulsion et la guitare en sourdine
el=buf(); pre=np.zeros(N); pg=[]
def impuls(v=1.0,d=.9): t=tvec(d); x=np.sin(2*np.pi*np.cumsum(46.25*(1+.8*np.exp(-t/.02)))/SR)*np.exp(-t/.22); w=np.zeros(len(t)); lib.saw(w,len(t),SR,np.full(len(t),92.5),.2,1.0); return np.tanh((x*1.4+bq('low',480,w,2)*np.exp(-t/.16)*.8)*1.4)*v*.7
for t in(6.5,8.5,10.5): add(el,t,impuls(1.0)); add(el,t+.19,impuls(.35,.5))
for t in np.arange(7.0,12,.5):
    if t%2!=.5: add(el,t,impuls(.42 if t%1 else .30,.5),1,.0)
for t in np.arange(8.0,12,.125): add(el,t,tone(185,.05,.10,.002,.03)*(t-7)/5,1,.35*np.sin(t*2.1))
for t0 in(8,10): pg+=[(t0+a*X,.8*X,FA+(r if a in(6,7,10,12,14) else 0),'m') for a,d,r,ty in RIFF if a<16]
for t,d,r,ty in pg: strum(pre,t,[r,r+7],d,int(t*811),True,0)
# ================================================================ bruitages
fx=buf(); fxr=buf(); fxb=buf(); grot=buf()
F=lambda t,x,g=1,p=0,rv=.25:(add(fx,t,x,g,p),add(fxr,t,x,g*rv,p))
def C_(t,x,g=1,p=0): add(grot,t,x,g,p)                      # dans la grotte : très longue réverbération
for i,t in enumerate(COUPS): e=enclume(1.0+.08*i,1-.03*i); C_(t,e,1.15,.08-.10*i); F(t,boom(2.6,36,1),.95,0,.3); F(t+.002,crackle(1.5,260,1,.32),.50,[.3,-.3,.1][i],.5); [F(t+.18+rng.exponential(.28),ting(rng.uniform(2600,6200),.5,.16),.075,rng.uniform(-.9,.9),.7) for _ in range(16)]
for t in COUPS: F(t-.30,sweepn(.30,180,900,.8,np.linspace(0,1,int(.30*SR))**2.2),.34,.45,.3)
# forge : le soufflet respire, les braises craquent
fw=np.vstack([circ(lambda x:bq('low',420,x,1),noise(N)) for _ in(0,1)]); so=.55+.45*np.sin(2*np.pi*tt/2-1.2)
G=lambda P:np.interp(tt,[p[0] for p in P],[p[1] for p in P])
LOIN=G([(0,1),(5,1),(6.4,.25),(8.5,0),(36.3,0),(37.6,.8),(38,1)]); cr_=np.vstack([circ(lambda x:x,crackle(38.0,13,1)) for _ in(0,1)]); q_=3.2*np.sqrt((cr_**2).mean()); cr_=np.vstack([circ(lambda x:bq('low',5200,x,1),np.tanh(cr_[c]/q_)*q_) for c in(0,1)]); forge=(fw*so*.22+cr_*.30)*LOIN
# l'étincelle qui traverse l'espace
q=tvec(1.6); F(4.62,panmove(np.sin(2*np.pi*np.cumsum(np.interp(q,[0,1.6],[1900,2650]))/SR+2*np.sin(2*np.pi*37*q))*np.exp(-((q-.75)/.5)**2)*.16+bq('high',4000,noise(len(q)),1)*np.exp(-((q-.75)/.45)**2)*.12,-.7,.1),1,0,.9)
def trace(d,f0,f1,p0,p1,v=.16): x=sweepn(d,f0,f1,2.2)+.35*tone(np.linspace(f0,f1,int(d*SR)),d,1,.05,.1); return panmove(x,p0,p1)*v
for t,d,a,b,p0,p1 in((6.0,1.4,700,1500,-.8,.8),(6.9,1.1,1200,2600,.8,-.8),(7.6,1.0,900,3000,-.6,.9),(8.5,.9,1600,3600,.7,-.7),(9.4,1.3,500,2200,-.9,.9)): F(t,trace(d,a,b,p0,p1),1,0,.6)
for i,t in enumerate([6.75,7.0,7.125,7.5,7.75,8.0,8.25,8.375,8.75,9.0,9.125,9.25,9.75,10.0,10.25]): F(t,cliquet(3,.022,3300+190*(i%5),.5)+0,.34,[-.7,.5,.1,-.3,.8][i%5],.5)
for t,p in((9.0,-.5),(9.75,.5),(10.25,-.2),(10.75,.6),(11.25,-.6),(11.625,.2)): F(t,servo(.42,130+60*rng.random(),420+200*rng.random(),.30),.5,p,.4); F(t+.40,verrou(170+90*rng.random(),.5),.42,p,.4)
F(11.0,sweepn(1.0,300,5000,1,np.linspace(0,1,int(SR))**2),.30,0,.4)
# assemblage : chaque pièce a sa voix
F(12.0,servo(.5,90,260,.5),.6,-.3,.3); F(12.5,verrou(92,1.4),.95,0,.4); F(12.5,enclume(.5,.62,1.6,.7),.5,0,.4); F(12.52,pneu(.35,.9),.35,-.2,.3)
F(12.7,servo(.3,300,900,.3),.4,.5,.3); F(13.0,ting(1318,1.0,1.4),.42,.15,.9); F(13.0,ting(1976,.6,1.2),.25,.15,.9); F(13.02,pneu(.25,.8),.30,.2,.3); F(13.0,clunk(240,.7,.25),.40,.1,.3)
def rotor(d,f0,f1): n=int(d*SR); f=np.linspace(f0,f1,n); ph=np.cumsum(f)/SR; return (np.sin(2*np.pi*ph)*.5+signal.sawtooth(2*np.pi*ph*3)*.2+bq('band',[800,5000],noise(n),1)*(.5+.5*np.sin(2*np.pi*ph))**2*.5)*env(n,.15,.2)
F(13.4,rotor(1.4,30,140),.20,.2,.4)
NOTE=[54,57,59,61,64,66,69,71,73,78]                         # dix nervures : dix notes, de plus en plus hautes
for i,t in enumerate(NERV):
    p=[-.8,.7,-.55,.6,-.35,.45,-.7,.8,-.2,.1][i]; f=mf(NOTE[i])
    F(t-.26,panmove(servo(.26,200+30*i,620+50*i,.36),p,p*.4),.50,0,.25); F(t,ting(f*4,.9,.55),.26,p*.5,.6); F(t,ting(f*2*1.003,.8,.8),.24,p*.5,.6); F(t,verrou(105+9*i,1.1),.72,p*.4,.35); F(t+.035,pneu(.18,.6),.24,p,.3)
for i,t in enumerate(ART): F(t-.30,panmove(sweepn(.34,500,2400,1.4)*.6+servo(.34,150,480,.2),[.9,-.9,.6][i],.1),.45,0,.3); F(t,ting([880,660,1108][i]*1.0,.9,.9),.34,[.3,-.3,.2][i],.6); F(t,clunk(130+20*i,.9,.3),.55,[.3,-.3,.2][i],.3); F(t+.06,cliquet(5,.026,1900,.5),.30,[.4,-.4,.3][i],.3)
for i,t in enumerate(PIS): F(t,verrou(190+25*i,.8),.55,[-.5,.5,-.3,.3][i],.3); F(t+.03,pneu(.22,1.0),.42,[-.5,.5,-.3,.3][i],.3)
F(19.0,panmove(cliquet(16,.0625,2700,.8),-.6,.6),.42,0,.35)
for t,p in((17.8,.4),(18.6,-.4),(19.6,.2),(20.1,-.1)): F(t,zap(.10,int(t*10)),.12,p,.5)
F(20.05,sweepn(.45,400,3600,1,np.linspace(0,1,int(.45*SR))**2),.35,0,.3); F(20.5,enclume(1.25,.80,2.2,.9),1.0,0,.35); F(20.5,verrou(64,1.8),1.1,0,.35); F(20.5,boom(1.6,40,1),.7,0,.3); F(20.53,pneu(.4,1.2),.5,.3,.3); F(20.53,pneu(.4,1.2),.5,-.3,.3)
# mise sous tension
for i,t in enumerate(CHARGE): p=[-.6,.6,-.4,.5,-.2,.3,-.6,.6,-.1,.1][i]; f=mf(42+[0,7,12,15,19,22,24,27,31,34][i]); F(t,tone(f,.7,.5,.004,.6),.46,p,.8); F(t,ting(f*4,.7,.5),.16,p,.8); F(t,zap(.07+.004*i,90+i),.13,p,.4)
q=tvec(3.5); u_=q/3.5; tur=np.sin(2*np.pi*np.cumsum(110*(26**(u_**1.5)))/SR)*.30+np.sin(2*np.pi*np.cumsum(110*1.5*(26**(u_**1.5)))/SR)*.14+bq('band',[700,7000],noise(len(q)),1)*.35*(.5+.5*np.sin(2*np.pi*np.cumsum(8*(14**u_))/SR))**2; F(21.5,tur*u_**1.6*env(len(q),.05,.012),.62,0,.35)
for t in np.arange(24.3,24.97,.055): F(t,ting(1500+(t-24.3)*4200,.4,.06),.12,np.sin(t*40)*.7,.3)
for t,v in((22.5,.8),(24.5,1.0)): add(fx,t,coeur(v),1.0)
def activ(): t=tvec(4.5); x=np.sin(2*np.pi*np.cumsum(30+70*np.exp(-t/.09)+16*np.exp(-t/.5))/SR)*np.exp(-t/1.1)*1.3; x+=bq('band',[200,2200],noise(len(t)),1)*np.exp(-t/.16)*1.5+bq('high',2500,noise(len(t)),1)*np.exp(-t/.05)*1.1; return np.tanh(x*1.5)
F(25.0,activ(),1.5,0,.5); F(25.0,np.vstack([sweepn(1.5,5200,180,.8,np.exp(-tvec(1.5)/.42)),sweepn(1.5,5200,180,.8,np.exp(-tvec(1.5)/.42))]),.65,0,.5); F(25.0,crackle(1.0,300,1,.25),.40,0,.4); F(25.0,ting(1480,1.0,2.6),.35,.3,1.0); F(25.0,ting(2217,.8,2.2),.25,-.3,1.0)
# la voix de la machine : un accord électrique de fa dièse, profond et cristallin
bour=np.zeros((2,N)); 
for k_,a in((1,1),(2,.75),(3,.42),(4,.34),(5,.13),(6,.20),(8,.14),(12,.075),(16,.05),(24,.028),(32,.016)):
    for c in(0,1): bour[c]+=a*np.sin(2*np.pi*46.25*k_*tt*(1+(.0004 if c else -.0004)*k_**.5)+k_*1.7+c)*(1+.22*np.sin(2*np.pi*tt*(round(38*(.21+.05*k_))/38)+k_))
bat=np.zeros(N)
for t in np.arange(26.5,37,2): bat+=np.exp(-np.clip(tt-t,0,None)/.35)*(tt>=t)
HUM=G([(0,0),(21.5,0),(24.9,.45),(25.0,1),(26,.9),(33.9,.9),(34.6,.75),(36.5,.55),(37.6,.05),(37.9,0),(38,0)]); bour*=HUM*(.72+.28*np.clip(bat,0,1.2))
for t in np.arange(27.2,33.6,.8): F(t+rng.uniform(-.1,.1),panmove(sweepn(1.1,300,900,.9)*.5,*rng.choice([[-.9,.9],[.9,-.9]])),.16,0,.4)
for i,t in enumerate([28.0,28.25,28.5,29.0,29.125,29.5,30.0,30.5,31.0]): F(t,cliquet(2,.03,4200+200*(i%3),.4),.16,[-.6,.6,.2][i%3],.5)
for t,p in((27.6,-.4),(29.3,.5),(31.2,-.2),(32.6,.3)): F(t,zap(.09,int(t*7)),.10,p,.5)
# le coeur
for t,v in((34.5,1.0),(36.5,.9)): add(fx,t,coeur(v),1.05); C_(t,coeur(v),.25)
F(35.0,panmove(sweepn(1.4,1200,3800,1.6)*.4+0,-.8,.8),.10,0,1.0)
F(37.35,crackle(.7,30,1),.10,.1,.6)
# ================================================================ mixage
P=lambda r:[r,r+7,r+12]; rhy=[]
for side in(0,1):
    dry=np.zeros(N)
    for t,d,r,ty in gd: strum(dry,t+(.006 if side else 0)+rng.normal(0,.0014),P(r) if ty=='p' else [r,r+7],d,int(t*1000)+side*7,ty=='m',4 if side else -4)
    for m in([FA,FA+7,FA+12,FA+19] if not side else [FA,FA+7,FA+12,FA+15]): n_=int(4.2*SR); x_=np.zeros(n_); lib.pluck(x_,n_,SR,mf(m)*(1+(.0009 if side else -.0009)),7.0,.75,.15,.95,m*13+side,1.0); add1(dry,34.0+.004*(m-FA)/7,x_*env(n_,.001,1.6))
    rhy.append(circ(lambda x:amp(x,30 if side else 26,115 if side else 130,1 if side else .85),dry))
rhy=np.vstack(rhy); bass=np.vstack([circ(bt_,bd)]*2); sol=circ(lambda x:lamp(x,30),solo(LEAD)); lead=np.vstack([sol*.95,sol*.95])+delay(np.vstack([sol,sol])[0],.375,.32)*.8
sour=circ(lambda x:bq('low',900,bq('high',90,np.tanh(x*9),1),2),pre)*G([(0,0),(8,.35),(11.9,1),(12.0,0),(38,0)]); cl_=clean(CLR,3)
drums=drum*.95+snr*.9+conv(snr,GATE)*.42+cym*.55+conv(drum+snr*.6+cym*.4,ROOM)*.40
# l'enclume double la caisse claire au deuxième temps : le marteau est passé dans la batterie
anv=buf()
for t in(14.5,16.5,18.5,26.5,28.5,30.5,32.5): add(anv,t,enclume(.8,1.0,1.4,.9),1,-.1)
rms=lambda x,a,b:20*np.log10(np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())+1e-9); nr=lambda x,a,b,d:x*dB(d-rms(x,a,b))
S_=dict(guitares=nr(rhy,26,30,-18.5),basse=nr(bass,26,30,-19),batterie=nr(drums,26,30,-15.5),enclume=nr(anv,26.4,28,-23.5),solo=nr(lead,28,33,-20.5),sourdine=nr(np.vstack([sour*.9,np.roll(sour,500)*.9]),10,12,-23.5),electro=nr(el,8,12,-20.5),clair=nr(np.vstack([cl_*.9,cl_*1.05]),35,37,-25),bourdon=nr(bour,27,33,-24.5),grotte=nr(grot,.5,1.5,-14.5),forge=nr(forge,0,.4,-33))
S_['guitares']*=G([(0,1),(12,.72),(14,.8),(18,.95),(20,1.05),(25,1.12),(33.9,1.05),(34,1.0),(35.5,.75),(37,.35),(37.8,0),(38,0)]); S_['basse']*=G([(0,1),(14,.8),(18,1),(34,1),(36.5,.5),(37.5,0),(38,0)]); S_['solo']*=G([(0,1),(34,1),(34.4,.7),(36.3,.35),(37.4,0),(38,0)])
cut=G([(0,1),(20.99,1),(21.0,0),(21.48,0),(21.5,1),(38,1)])   # tout s'arrête net
bru=fx*dB(-17.5-rms(fx,25,26.5))*1.5; brr=fxr*dB(-17.5-rms(fx,25,26.5))*1.5
EF=G([(0,1),(12,1.7),(20.4,1.7),(20.6,1.25),(21.4,1.5),(24.0,1.9),(24.95,2.2),(25.0,1),(27,1.5),(33.5,1.5),(34,1),(38,1)]); bru=bru*EF; brr=brr*EF
wet=conv(S_['solo']*.4+S_['clair']*1.1+S_['enclume']*.5+S_['electro']*.15,HALL)*.42+conv(brr,HALL)*.55+conv(S_['guitares']*.12+S_['batterie']*.08,PLATE)*.5+conv(S_['grotte'],HALL)*.62+conv(bru*.2,SMALL)*.4
wet[:,int(21.0*SR):int(21.5*SR)]*=np.exp(-np.arange(int(21.5*SR)-int(21.0*SR))/SR/.06)
mus=sum(v for k_,v in S_.items()); mix=(mus+bru)*cut+wet
mix*=G([(0,.92),(5,.92),(6,.80),(11.9,.95),(12,1.0),(20.9,1.05),(21.4,.8),(24.8,.95),(25,1.10),(33.9,1.06),(34,1.0),(35,.85),(38,.92)])
mix=np.vstack([circ(lambda x:peak(peak(bq('high',26,x,2),260,-2,.8),8200,2.5,.6),mix[c]) for c in(0,1)]); mix/=np.sort(np.abs(mix).ravel())[-600]
dr=float(sys.argv[1]) if len(sys.argv)>1 else 1.4; mix=np.tanh(mix*dr)/np.tanh(dr)
tri=np.concatenate([mix,mix,mix],1); l_,r_=tri[0].copy(),tri[1].copy(); lib.limiter(l_,r_,len(l_),.82,96,.00025); l_*=.80; r_*=.80; mix=np.vstack([l_,r_])[:,N:2*N]
PAD=int(.25*SR); out=np.concatenate([mix[:,-PAD:],mix,mix[:,:PAD]],1); wavfile.write('mix.wav',SR,(out.T*32767).astype(np.int16)); np.save('mix.npy',mix.astype(np.float32))
print(' '.join('%.1f:%d'%(a,rms(mix,a,a+.5)) for a in np.arange(0,38,.5))); print('crête',np.abs(mix).max())
S_['bruitages']=bru
for nm,x in S_.items(): print('%-10s'%nm,[round(float(rms(x,a,b)),1) for a,b in((0,2),(4.5,6),(6,9),(9,12),(12,14),(14,18),(18,20.4),(21.5,24.9),(25,26),(26,30),(30,34),(34,36),(36,38))])
json.dump({'coups':COUPS,'nervures':NERV,'arteres':ART,'pistons':PIS,'charge':CHARGE,'kick':sorted(set(KL)),'snare':sorted(set(SL))},open('reperes.json','w'))
