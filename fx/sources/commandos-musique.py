# Creature Commandos, « Rien à déclarer » : musique et bruitages originaux, 37 s en boucle parfaite, 120 BPM (double tempo pour le punk), ré mineur harmonique.
# Pour la refaire : gcc -O3 -ffast-math -shared -fPIC -o ks.so ks.c -lm ; python3 commandos-musique.py ; ffmpeg -i mix.wav -b:a 192k ../commandos.mp3
# Accordéon désaccordé, violon, trompettes et trombones, guitare saturée, basse sautillante, batterie punk, caisse claire de marche, thérémine, piano.
# Tout est circulaire : ce qui résonne après 37 s retombe au début.
import numpy as np, ctypes, json, sys
from scipy import signal
from scipy.io import wavfile
SR=44100; T=37.0; N=int(SR*T); rng=np.random.default_rng(1954)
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
    r=np.random.default_rng(seed); n=int(d*SR); q=np.arange(n)/SR; f=np.interp(q,np.linspace(0,d,8),r.uniform(70,150,8)); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); x=bq('band',[800,8000],x,1)+.5*bq('high',3000,noise(n),1)*(np.sin(2*np.pi*np.cumsum(f)/SR)>.3); return x*np.interp(q,np.linspace(0,d,14),np.r_[0,r.uniform(.1,1,12),0])
def latch(v=1): return clunk(170,v,.3)
def pouet(): d=.30; q=tvec(d); f=np.interp(q,[0,.04,.2,d],[190,233,228,170]); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); w=np.interp(q,[0,.12,d],[500,1500,420]); lo=bq('low',900,x,2); return np.tanh((reso(lo,650,2)*1.5+lo*.6)*1.6)*env(len(q),.012,.06)
def crk(v=1):
    x=np.zeros(int(.6*SR))
    for o in np.cumsum(rng.exponential(.012,14)): a=int(o*SR); y=bq('band',[1500,11000],noise(900),1)*np.exp(-np.arange(900)/110)*rng.uniform(.3,1); m=min(900,len(x)-a); x[a:a+m]+=y[:m] if m>0 else 0
    g_=ting(rng.uniform(2800,6200),.5,.5); x[:len(g_)]+=g_; return x*v

# ================================================================ instruments de la fanfare
drum=buf(); snr=buf(); cym=buf(); KL=[]; SL=[]
X=.125                                                      # double croche à 120
def accord(m,d,v=1.0,des=1.0):                              # une anche d'accordéon : trois lames mal accordées, soufflet
    n=int((d+.06)*SR); q=np.arange(n)/SR; x=np.zeros(n)
    for c,a,o in((0,1,0),(11*des,.8,0),(-13*des,.7,0),(3,.45,-12),(4,.22,12)):
        f=mf(m+o)*2**(c/1200)*(1+.0012*np.sin(2*np.pi*.7*q+m)); y=np.zeros(n); lib.saw(y,n,SR,np.ascontiguousarray(f),rng.random(),1.0); x+=a*np.tanh(y*1.6)
    x=peak(peak(bq('low',5200,bq('high',150,x,1),2),900,5,.9),2300,4,1.2); return x*env(n,.018,.045)*(.82+.18*np.sin(2*np.pi*5.8*q))*v*.16
def violon(notes,trem=0):                                   # une seule ligne tenue à l'archet : glissés, vibrato, attaques
    n=N+int(2*SR); fq=np.full(n,mf(74)); am=np.zeros(n)
    for t,d,m,o in notes:
        i=int(t*SR); L=min(int(d*SR),n-i); q=np.arange(L)/SR; g=o.get('g',0)*np.exp(-q/.035); to=o.get('to',0)*(q/d)**1.3; vb=o.get('v',.28 if d>.3 else .10)*np.sin(2*np.pi*6.1*q+t)*np.clip((q-.06)/.14,0,1); fq[i:i+L]=mf(m+g+to+vb)
        e=np.minimum(1,q/.012)*(.72+.45*np.exp(-q/.05))*np.minimum(1,(L/SR-q)/.018+.12); 
        if o.get('tr',trem): e=e*(.45+.55*np.abs(np.sin(2*np.pi*o.get('tr',trem)*q)))
        am[i:i+L]=e*o.get('a',1)
    fq=signal.lfilter([.012],[1,-.988],fq,zi=[fq[0]*.988])[0]; am=signal.lfilter([.01],[1,-.99],am); x=np.zeros(n); lib.saw(x,n,SR,np.ascontiguousarray(fq),0.3,1.0); y=np.zeros(n); lib.saw(y,n,SR,np.ascontiguousarray(fq*1.0035),0.7,1.0); x=(x+.6*y+bq('band',[1800,7000],noise(n),1)*.10)*am
    for f,g,q_ in((285,4,2),(460,5,2.4),(1050,-3,1),(2600,5,1.1),(3600,3,1.6)): x=peak(x,f,g,q_)
    x=bq('low',7800,bq('high',190,x,2),2); out=x[:N].copy(); out[:n-N]+=x[N:]; return out*.22
def theremine(P,v=1.0):                                     # P : [[t, note], ...]
    a,b=P[0][0],P[-1][0]; n=int((b-a)*SR); q=np.arange(n)/SR; m=np.interp(q+a,[p[0] for p in P],[p[1] for p in P])+.35*np.sin(2*np.pi*5.4*q)*np.clip(q*2,0,1); ph=2*np.pi*np.cumsum(mf(m))/SR; return (np.sin(ph)+.22*np.sin(2*ph)+.07*np.sin(3*ph))*env(n,.18,.3)*v*.3
def march(v=1.0,d=.16):                                     # caisse claire de marche : peau tendue, timbre
    t=tvec(d+.06); return np.tanh((np.sin(2*np.pi*np.cumsum(265+90*np.exp(-t/.006))/SR)*np.exp(-t/.035)*.8+bq('band',[1700,9000],noise(len(t)),1)*(np.exp(-t/.045)*.7+np.exp(-t/.007)*.7))*1.3)*v*.5
def hey(v=1.0): return choir([50,57,62,66],.13,'a','o',5,.008,.10,1.2)*v
acc=buf(); vio=np.zeros(N); mrc=buf(); thr=buf(); VN=[]; pia=buf(); bra=buf(); cho=buf(); bd=np.zeros(N); gt=[]
def A(t,L,d,v=1,p=0): [add(acc,t+rng.normal(0,.002),accord(m,d,v),1,p+(m-66)*.012) for m in L]
def bs(t,L,d,v=1): add(bra,t,brass(L,d,v),1)
def M(t,v=1): add(mrc,t,march(v),1,.12+rng.uniform(-.05,.05))
def roul(t0,t1,v0,v1,sp=.0417): 
    n=int(round((t1-t0)/sp)); [M(t0+i*sp+rng.normal(0,.0015),v0+(v1-v0)*i/n) for i in range(n)]
CH={'Dm':([62,65,69],38,45),'Gm':([62,67,70],43,38),'A':([61,64,67],45,40),'Bb':([62,65,70],34,41),'F':([60,65,69],41,36)}
def pompe(t,c,v=1.0,ac=True):                               # basse, contretemps, sur une mesure à deux temps
    L,r,q=CH[c]; bn(t,r,.2,v); bn(t+.5,q,.2,v*.9); bn(t+.375,q+12 if q<40 else q,.10,v*.45); bn(t+.875,r+12 if r<40 else r-5,.10,v*.5)
    if ac: [A(t+z,L,.10,.8*v,-.35) for z in(.25,.75)]
TH=[[(0,1,74),(1,1,76),(2,1,77),(3,1,76),(4,2,74),(6,2,69)],[(0,1,70),(1,1,73),(2,1,74),(3,1,70),(4,4,69)],[(0,1,79),(1,1,81),(2,1,82),(3,1,81),(4,2,79),(6,2,74)],[(0,1,76),(1,1,77),(2,1,76),(3,1,73),(4,1,70),(5,1,73),(6,1,76),(7,1,79)]]
# ---- 0-4 : la nuit ; quelques notes d'accordéon, des roulements au loin
for t,m,d,v in((.75,69,.9,.55),(1.5,70,.45,.5),(2.0,73,.9,.6),(2.75,74,.25,.5),(3.0,69,.95,.6)): A(t,[m],d,v,-.45); A(t,[m-12],d,v*.5,-.45)
add(thr,2.1,theremine([[2.1,74],[2.7,81],[3.2,80],[3.9,68]],.55),1,.5)
rm=buf(); mk=mrc; mrc=rm; roul(1.0,1.5,.1,.4); M(1.5,.6); roul(3.0,3.95,.1,.7,.0625); mrc=mk
# ---- 4-9 : la basse sautille, la caisse claire marche au pas
for i,c in enumerate(('Dm','Dm','Gm','A','Dm')): pompe(4+i,c,1.0,i>0)
for b in range(10):
    t=4+b*.5; [M(t+z*X,v) for z,v in((0,.95),(1,.28),(2,.5),(3,.36))] if b%4!=3 else (M(t,.9),roul(t+X,t+.5,.3,.7,.0417)); add(drum,t,K,.55) if b%2==0 else None
mel=[(5,TH[0]),(6,TH[1]),(7,TH[2])]
for t0,L in mel: [(A(t0+s_*X,[m-12],d_*X*.8,.95,.25),(bs(t0+s_*X,[m-24],d_*X*.6,.5) if s_%4==0 else None)) for s_,d_,m in L]
for s_,m in((0,61),(2,64),(4,69),(6,64)): A(8+s_*X*.5,[m],.05,.8,.25)
A(8.5,[62,69,74],.18,1.0,.2)
# ---- 9-14 : violon gothique, accords dramatiques
VN+=[(9.0,.75,81,{'g':-2}),(9.75,.25,82,{}),(10.0,.5,77,{'g':1}),(10.5,.5,74,{}),(11.0,.375,79,{'g':-1}),(11.375,.125,77,{}),(11.5,.25,76,{}),(11.75,.25,74,{}),(12.0,.98,73,{'tr':8,'a':1.15,'v':.1})]+[(13.0+i*X,X*.95,m,{'a':.9+.03*i}) for i,m in enumerate([76,77,79,82,85,82,86,88])]
for t,c,d in((9.0,[38,50,57,62,65],.8),(10.0,[34,46,58,62,65],.8),(11.0,[31,43,55,62,67],.8),(12.0,[33,45,57,61,67],.9),(13.0,[33,45,58,61,64],.4)):
    for m in c: add(pia,t,pno(m,d,.8,.9),1,(m-52)*.02)
    add(cho,t,choir([m for m in c if m>49],d,'o','a',7,.03,.3),.8); bs(t,[m for m in c if 40<m<64],.22 if t!=12 else .7,.8); add(drum,t,tom(62),.9,-.1); bn(t,c[0]+(12 if c[0]<34 else 0),.45,.9)
for b in range(4,10): t=9+b*.5; pompe_=None; bn(t,[38,38,34,34,31+12,31+12,45,45,45,45][b],.18,.7); [M(t+z*X,v*.6) for z,v in((0,.7),(2,.4),(3,.5))]
roul(13.0,13.97,.25,1.0)
# ---- 14-19 : les guitares et la batterie punk
gd=[]                                                       # (t, durée, fondamentale, type)
def punk(t0,r,n=8): [gd.append((t0+i*X,X*(1.6 if i%4==0 else .8),r,'p' if i%4 in(0,3) else 'm')) for i in range(n)]
def dbeat(t0,beats,v=1.0):                                  # grosse caisse et caisse claire en croches, charleston en doubles
    for b in range(beats): t=t0+b*.5; k(t,v); s(t+.25,v); (k(t+.375,.7*v) if b%2 else None); [h(t+z*X,.55 if z%2==0 else .35) for z in range(4)]
punk(14,38); punk(15,38,4); punk(15.5,41,4); punk(16,34,2); gd+=[(16.25,.22,33,'p')]
dbeat(14,4); k(16,1); s(16.25,1); cr(14,1.2); cr(14,1,.5); cr(16.0,.8,.4)
for t0,L in((14,TH[0]),(15,TH[1])):
    for s_,d_,m in L: bs(t0+s_*X,[m-12,m-5 if (m-5)%12 in(2,5,9,10,1,4,7) else m-4,m],d_*X*.75,1.0); A(t0+s_*X,[m],d_*X*.8,.7,-.3)
bs(16.0,[62,65,70],.2,1.1); bs(16.25,[61,64,69,73],.2,1.1)
for t0,r in((14,38),(14.5,45),(15,38),(15.5,41)): bn(t0,r,.2,1.1); bn(t0+.25,r+12 if r<41 else r,.1,.8); bn(t0+.375,r,.1,.7)
RAF=[16.5+i*X for i in range(8)]                            # la rafale : huit doubles croches
for i,t in enumerate(RAF): s(t,1.15); k(t,.9); tm(t,[0,0,1,1,2,2,3,3][i],.8)
cr(17.5,.9,.3); k(17.5,1.2)
A(17.75,[69],.12,.5,.4); A(18.0,[70],.12,.5,.4)            # tout petit, tout seul
for i,j in enumerate([0,0,1,1,2,2,3,3]): tm(18.5+i*.0625,j,.7+.04*i)
s(18.5,.8); s(18.75,1.0); gd+=[(18.75,.2,45,'p')]; bs(18.75,[61,64,67,69],.18,1.0)
# ---- 19-24 : la contamination ; électronique tordue, violon qui monte de travers, percussions qui s'emballent
q5=tvec(5.0); f5=mf(26)*(1+.02*np.sin(2*np.pi*.5*q5)); w5=np.zeros(len(q5)); lib.saw(w5,len(q5),SR,np.ascontiguousarray(f5),.1,1.0); w6=np.zeros(len(q5)); lib.saw(w6,len(q5),SR,np.ascontiguousarray(f5*1.498),.4,1.0)
lfo=.5+.5*np.sin(2*np.pi*np.cumsum(np.interp(q5,[0,2,4,5],[2,4,8,16]))/SR); w5=np.tanh((w5+.5*w6)*2.5); el=np.zeros(len(q5)); H_=256
zi=None
for i in range(0,len(q5),H_):
    fc=180+2600*lfo[i]**2*(.3+.7*q5[i]/5); b_,a_=signal.butter(2,min(fc/(SR/2),.9)); zi=signal.lfilter_zi(b_,a_)*w5[i] if zi is None else zi; el[i:i+H_],zi=signal.lfilter(b_,a_,w5[i:i+H_],zi=zi)
elec=buf(); add(elec,19.0,np.tanh(el*1.8)*env(len(q5),.02,.02)*np.interp(q5,[0,4,4.18,4.2,5],[.6,1,1,.35,.15]),1)
VN+=[(19.0,.98,69,{'to':1.5,'tr':8,'a':.7}),(20.0,.98,72,{'to':2.0,'tr':8,'a':.8}),(21.0,.98,75,{'to':3.2,'tr':12,'a':.9}),(22.0,.98,79,{'to':5.0,'tr':16,'a':1.0}),(23.0,.9,85,{'to':-9,'tr':16,'a':.9})]
VN2=[(t,d,m-1,o) for t,d,m,o in VN if 19<=t<24]             # le même violon, un demi-ton à côté
for t in np.arange(19,20.5,.5): tm(t,2,.6); tm(t+.25,3,.4)
for t in np.arange(20.5,22,.25): tm(t,int(t*8)%4,.6); M(t,.5)
for i,t in enumerate(np.arange(22,23,.0625)): tm(t,i%4,.5+.03*i); M(t,.4+.035*i)
k(21,1); cr(21,.6,.6); k(22,1); cr(22,.6,-.6); k(23,1.3); cr(23,1.0); s(23,1.1); bs(22.0,[56,57,62,63],.95,.7); bs(23.0,[62,63,68,69,74],.16,1.1)
add(thr,20.0,theremine([[20.0,62],[21,74],[21.6,73],[22.9,87],[23.6,60],[23.95,50]],.6),1,-.4)
roul(23.3,23.95,.5,.1)
# ---- 24-29 : l'eau ; piano délicat, accordéon loin
eau=buf(); eac=buf()
for t,m,d,v in((24.0,74,.9,.6),(24.5,77,.6,.5),(25.0,76,.6,.55),(25.5,74,.6,.5),(26.0,70,.6,.52),(26.5,73,.6,.5),(27.0,74,.8,.6),(24.0,50,1,.5),(24.25,57,.8,.35),(24.5,62,.7,.35),(25.0,46,1,.5),(25.25,53,.8,.35),(25.5,62,.7,.35),(26.0,43,1,.5),(26.25,50,.8,.35),(26.5,58,.7,.35),(27.0,45,.8,.5),(27.25,52,.6,.4)): add(eau,t,pno(m,d,v,.55),1,(m-62)*.02)
for t,L,d in((24.0,[62,65,69],.95),(25.0,[62,65,70],.95),(26.0,[62,67,70],.95),(27.0,[61,64,69],.48)): [add(eac,t,accord(m,d,.55,1.5),1,.4) for m in L]
add(eac,26.0,accord(82,.45,.5,1.5),1,.4); add(eac,26.5,accord(81,.9,.5,1.5),1,.4)
roul(27.75,28.97,.08,1.0); [bn(28+i*.25,38,.2,.5+.12*i) for i in range(4)]; k(28.0,.6); k(28.5,.9); tm(28.75,1,.7); tm(28.875,3,.8)
# ---- 29-34 : tout le monde, en même temps
for i,r in enumerate((38,38,43,45)): punk(29+i,r)
for i in range(16): gd.append((33+i*.0625,.055,38+i//2 if i<14 else 45,'p' if i%2==0 else 'm'))
dbeat(29,8); cr(29,1.3); cr(29,1.1,.5); cr(31,1.0,.4); cr(32,.7); cr(33,1.0)
for i,L in enumerate(TH):
    for s_,d_,m in L: t=29+i+s_*X; bs(t,[m-12,m-8 if (m-8)%12 in(2,5,9,10,1,4,7) else m-9,m],d_*X*.75,1.05); A(t,[m,m+12],d_*X*.8,.9,-.35); VN.append((t,d_*X*.96,m+12,{'g':-1,'a':1})) if d_<2 else [VN.append((t+z*X/2,X/2*.95,m+12+[0,1,0,-1][z%4],{'a':1})) for z in range(d_*2)]
for i,c in enumerate(('Dm','Dm','Gm','A')): pompe(29+i,c,1.1); [add(cho,29+i+z,hey(1.0),1) for z in(.25,.75)]
for i in range(16):
    t=33+i*.0625; m=62+i; bs(t,[m,m+7,m+12],.045,.8+.02*i); VN.append((t,.058,m+24-(12 if i<8 else 0),{})); A(t,[m+12],.05,.9,-.3); s(t,.55+.035*i); k(t,.8) if i%2==0 else None; bn(t,38+i//2,.05,.9)
# ---- bruitages
FX={}
def pluie(): x=bq('band',[700,9000],noise(N),1)*.16+bq('low',500,noise(N),1)*.10; return x
pl=np.vstack([circ(lambda x:bq('band',[600,8500],x,1),noise(N))*.055 for _ in(0,1)]); pl+=np.vstack([circ(lambda x:bq('low',420,x,1),noise(N))*.05 for _ in(0,1)])
for t in rng.uniform(0,37,900): add(pl,t,ting(rng.uniform(1800,5200),.10,.05),rng.uniform(.1,.6),rng.uniform(-1,.2))
def tonnerre(v=1,d=3.0): q=tvec(d); x=bq('low',160,noise(len(q)),2)*3; e=np.interp(q,np.linspace(0,d,14),np.r_[0,.9,.5,1,.6,.8,.4,.5,.3,.3,.2,.12,.05,0]); return np.tanh(x*e*2)*v
for t,v,p in((.55,.55,-.6),(2.45,.75,-.7),(9.6,.35,-.7),(26.3,.4,-.6),(35.9,.45,-.6)): F(t,tonnerre(v),.6,p,.5)
def neon(d,v=1): q=tvec(d); return bq('band',[90,6000],np.sign(np.sin(2*np.pi*100*q))*(.5+.5*rng.random(len(q)))+.6*np.sin(2*np.pi*200*q),1)*v
NEO=[(.35,.06),(.62,.05),(.95,.12),(1.30,.08),(1.55,2.4)]   # allumages du néon fatigué
for t,d in NEO: F(t,neon(d)*env(int(d*SR),.002,.03),.10,-.4,.2); F(t,ting(3100,.6,.12),.12,-.4,.3)
for t,d in((36.05,.10),(36.28,.05),(36.42,.16),(36.70,.05)): F(t,neon(d)*env(int(d*SR),.002,.02),.13,-.4,.2); F(t,ting(3400,.6,.1),.12,-.4,.3)
F(36.86,ting(2600,.8,.18),.20,-.4,.5)
qv=np.arange(N)/SR; vent=circ(lambda x:bq('band',[120,900],x,1),noise(N))*(.5+.5*np.sin(2*np.pi*(74/37)*qv))**3*.05
# le tapis : roulement métallique qui suit sa vitesse
MV=[(2.9,5.0),(8.0,10.0),(13.0,15.0),(18.0,20.0),(23.0,25.0),(28.0,30.0)]
vt=np.zeros(N)
for a,b in MV: u=np.clip((tt-a)/(b-a),0,1); vt+=np.abs(np.sin(np.pi*u))**.7*((tt>a)&(tt<b))
vt+=np.interp(tt,[31.0,31.2,33.9,34.0],[0,.6,3.2,0]); ph=np.cumsum(vt*9)/SR; cl_=np.diff(np.floor(ph*2),prepend=0)>0; rl=np.zeros(N)
for i in np.nonzero(cl_)[0]: y=ting(rng.uniform(500,1100),.5,.09)+bq('band',[300,2500],noise(int(.09*SR)),1)*np.exp(-tvec(.09)/.012)*.4; rl[np.arange(i,i+len(y))%N]+=y*rng.uniform(.5,1)
rl+=circ(lambda x:bq('band',[70,420],x,1),noise(N))*np.minimum(vt,1.6)*.5
add(fx,0,rl,.42,.25)
F(2.88,creak(.6,18,44,.9),.55,.3,.5); F(2.75,ting(1480,.6,.25),.22,.55,.4)
F(1.55,tone(880,.05,.5),.2,.6,.3)
# 1 : la caisse de l'officier
def scan(t): q=tvec(.75); f=np.interp(q,[0,.75],[420,1500]); F(t,np.sin(2*np.pi*np.cumsum(f)/SR+3*np.sin(2*np.pi*31*q))*env(len(q),.02,.1)*.35+sweepn(.75,900,5200,1.4)*.35,.42,.45,.5)
for t in(5.0,10.0,15.0,20.0,25.0,30.0): F(t-.02,clunk(120,.8,.3),.5,.45,.4); scan(t)
def roulgr(d): q=tvec(d); x=bq('band',[180,1500],noise(len(q)),1)*(.5+.5*np.sin(2*np.pi*np.cumsum(np.linspace(7,13,len(q)))/SR))**2; return x*env(len(q),.02,.1)
F(6.0,clunk(200,.7,.25),.45,.45,.4); F(6.12,ting(1250,.7,.3),.3,.45,.4); F(6.2,roulgr(1.7),.34,.5,.3)
for i,t in enumerate(np.arange(6.55,7.6,.0625)): F(t,ting(3900+(i%3)*250,.6,.07),.10+.006*i,.55,.3)
F(8.0,tone(1318,.09,.6),.28,.6,.4); F(8.09,tone(1760,.22,.6,.005,.15),.28,.6,.4)
F(5.75,sweepn(.6,2500,900,1),.06,.45,.3)
# 2 : recousue
F(9.55,creak(.4,30,60,.6),.4,-.2,.4); [F(9.4+i*.17,creak(.10,50,80,.5),.22,.1,.3) for i in range(3)]
for i,(t,d,p) in enumerate(((11.6,.15,.4),(11.8,.18,.5),(12.0,.6,.3),(12.12,.5,-.6),(12.35,.5,.7),(12.62,.4,-.4),(12.9,.3,.5))): F(t,zap(d,40+i),.34 if t>=12 else .16,p,.5)
F(12.0,boom(1.4,55),.8,.3,.5); F(12.0,crackle(.9,260,1,.35),.5,.2,.4); F(12.5,sweepn(.45,600,2600,1.6),.16,.45,.5); F(13.0,sweepn(.7,3000,500,.9,np.exp(-tvec(.7)/.18)),.7,.45,.4); F(13.05,crackle(.8,160,1,.3),.35,.45,.3)
# 3 : le métal
for t in(14.0,14.5,15.0): F(t,slam(.9,50),.55,.2,.4); F(t,clunk(62,1.2,.7),.45,.2,.5)
def cliq(d,r0,r1): n=int(d*SR); x=np.zeros(n); ph=np.cumsum(np.linspace(r0,r1,n))/SR; [x.__setitem__(slice(i,min(n,i+1800)),x[i:i+1800]+(ting(rng.uniform(1500,2600),.6,.05)[:min(1800,n-i)])) for i in np.nonzero(np.diff(np.floor(ph),prepend=0)>0)[0]]; return x
F(15.75,cliq(1.7,9,26),.30,.45,.3); F(31.2,cliq(2.75,18,64),.30,.5,.3)
def tir(v=1): t=tvec(.35); return np.tanh((bq('band',[300,7000],noise(len(t)),1)*np.exp(-t/.018)*2+np.sin(2*np.pi*np.cumsum(120+300*np.exp(-t/.01))/SR)*np.exp(-t/.05)*1.2+bq('low',1200,noise(len(t)),1)*np.exp(-t/.08)*.7)*1.8)*v*.6
IMP=[-.9,.8,-.6,.95,-.8,.6,-.95,.85]
for i,t in enumerate(RAF): F(t,tir(),.62,IMP[i]*.6,.6); F(t+.03,clunk(330,.6,.2),.25,IMP[i],.5); F(t+.045,crackle(.25,200,1,.08),.35,IMP[i],.4)
DOU=[]                                                      # les douilles tintent : trois rebonds chacune
for i in range(22): t=16.62+i*.055; p=rng.uniform(-.3,.9); [F(t+d_,ting(rng.uniform(3600,5600),.8,.16),g_,p,.4) for d_,g_ in((.42,.13),(.66,.08),(.80,.05))]
def sifflet(d,m0,m1,v=1): q=tvec(d); f=mf(np.linspace(m0,m1,len(q)))*(1+.012*np.sin(2*np.pi*7*q)); return (np.sin(2*np.pi*np.cumsum(f)/SR)+bq('band',[1500,5000],noise(len(q)),1)*.06)*env(len(q),.02,.05)*v
F(17.55,creak(.25,40,70,.5),.35,.5,.3); F(17.62,sifflet(.42,74,86,.5),.24,.5,.4); F(18.25,sifflet(.30,84,70,.45),.22,.5,.4); F(18.55,clunk(260,.4,.15),.25,.5,.3)
# 4 : la radioactivité
def geiger(a,b,r0,r1): 
    t=a
    while t<b: t+=rng.exponential(1/np.interp(t,[a,b],[r0,r1])); x=np.zeros(220); x[:30]=noise(30); F(t,bq('band',[1400,6500],x,1),.42,.6+rng.uniform(-.1,.1),.15)
geiger(18.6,20.5,5,16); geiger(20.5,23.0,16,95); geiger(23.0,24.2,60,5); geiger(31.5,33.9,20,70)
def bouil(d,r): 
    x=np.zeros(int(d*SR))
    for t in rng.uniform(0,d-.2,int(r*d)): L=tvec(rng.uniform(.05,.14)); f=rng.uniform(140,420); y=np.sin(2*np.pi*np.cumsum(f*(1+1.6*L/L[-1]))/SR)*np.abs(np.sin(np.pi*L/L[-1]))**.6; i=int(t*SR); x[i:i+len(y)]+=y*rng.uniform(.3,1)
    return x
F(20.6,bouil(3.6,16),.20,.4,.4); F(20.5,hum(3.4) if 'hum' in globals() else np.tanh(sum(a_*np.sin(2*np.pi*f_*tvec(3.4)) for f_,a_ in((55,1),(110.7,.6),(166,.4))))*np.interp(tvec(3.4),[0,2.4,2.5,3.4],[0,.8,.2,0]),.28,.4,.2)
def ampoule(t,p): F(t,crk(1.4),.6,p,.6); F(t,slam(.5,160),.4,p,.4); F(t+.02,crackle(.5,220,1,.15),.45,p,.4); [F(t+.25+i*.07,ting(rng.uniform(3500,6500),.5,.1),.10,p,.4) for i in range(5)]
ampoule(21.0,.85); ampoule(22.0,.1)
F(23.0,boom(1.2,42),.8,0,.5); F(23.0,tone(np.linspace(2400,180,int(.2*SR)),.2,.6),.3,0,.4)
# 5 : l'eau
F(24.6,bouil(2.8,7),.16,.4,.6); [F(t,ting(rng.uniform(900,1700),.3,.25),.06,.4,1.0) for t in(24.9,25.6,26.2,26.9)]
F(26.0,crk(1.3),.55,.45,.6); F(26.75,crk(1.5),.65,.45,.6); [F(t,crk(.7),.4,.45,.5) for t in(27.1,27.3,27.42)]
def vague(d): q=tvec(d); return (bq('low',1500,noise(len(q)),1)*1.2+bq('band',[1500,6500],noise(len(q)),1)*.7)*np.interp(q,[0,.05,.5,1.2,d],[0,1,.9,.4,0])
F(27.5,panmove(vague(2.0),.6,-.7),.85,0,.5); F(27.5,slam(1.0,70),.7,.45,.5); F(27.5,crk(1.8),.8,.45,.6); [F(27.6+rng.exponential(.3),ting(rng.uniform(2200,6000),.6,.2),.12,rng.uniform(-.4,.8),.5) for i in range(26)]
for i,(t,d,p) in enumerate(((28.25,.12,.7),(28.5,.45,.5),(28.6,.4,-.5),(28.85,.35,.6))): F(t,zap(d,70+i),.38,p,.5)
F(28.5,boom(.9,60),.7,.4,.5); F(28.5,crackle(.8,300,1,.3),.5,.3,.4)
# 6 : la bête
def grogne(d,f0,v=1,s_=1): q=tvec(d); f=f0*(1+.25*np.sin(2*np.pi*3.1*q+s_)+.1*noise(len(q))*.2); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR)*(.5+.5*np.sign(np.sin(2*np.pi*(27+s_)*q))); x=bq('low',1500,x+bq('band',[200,1200],noise(len(q)),1)*.4,2); return peak(peak(x,520,8,2),1100,5,2)*np.sin(np.pi*q/d)**.5*v
F(28.9,bq('low',900,grogne(.9,70,1,1),2),.42,-.2,.4); F(29.9,grogne(.7,95,1,2),.40,.4,.4); F(30.6,grogne(.35,180,1,4),.35,.45,.4); F(31.0,grogne(.5,150,1.1,3),.5,.45,.4)
[F(28.9+i*.125,clunk(rng.uniform(140,260),.4,.15),.30,-.4+i*.08,.3) for i in range(12)]
F(31.0,slam(1.0,80),.6,.45,.4)
def griffe(): q=tvec(.26); f=np.interp(q,[0,.26],[3300,1900]); return (np.sin(2*np.pi*np.cumsum(f)/SR+2.5*np.sin(2*np.pi*230*q))*.5+bq('band',[2500,8000],noise(len(q)),1)*.7)*env(len(q),.004,.05)
for t in(31.5,31.75,32.0): F(t,griffe(),.42,.45,.5)
F(32.02,crk(1.4),.5,.45,.5)
def alarme(d): q=tvec(d); f=np.where((q*2)%1<.5,622,466); return bq('low',2600,np.sign(np.sin(2*np.pi*np.cumsum(f)/SR)),1)*env(len(q),.01,.02)
F(31.0,alarme(3.0),.085,.55,.3); [F(t,crackle(.4,220,1,.15),.35,rng.uniform(-.8,.8),.4) for t in np.arange(31.25,34,.25)]
F(32.0,sweepn(2.0,300,5200,1.0,np.linspace(0,1,int(2*SR))**1.5),.6,.3,.3)
for t in np.arange(32.0,34.0,.125): F(t,[ting(rng.uniform(1500,4500),.8,.2),clunk(rng.uniform(150,330),.6,.2),slam(.4,rng.uniform(90,160))][rng.integers(3)],.20,rng.uniform(-.9,.9),.3)
# 34 : l'explosion, étouffée ; puis l'administration
ex=boom(3.4,34); e2=boom(2.4,58); ex[:len(e2)]+=.6*e2; F(34.0,bq('low',2600,ex,1),2.1,0,.7); F(34.0,crackle(1.6,260,1,.5),.45,0,.5)
for i in range(16): F(34.35+rng.exponential(.35),ting(rng.uniform(700,3000),.6,.25),.10,rng.uniform(-.8,.8),.5)
q=tvec(2.0); F(34.05,np.sin(2*np.pi*3950*q)*np.exp(-q/.7),.035,0,.1)
F(34.95,creak(.5,22,30,.5),.40,0,.4); F(35.3,cliq(.18,20,30),.25,0,.3)
F(35.5,slam(1.5,95),1.3,0,.45); F(35.5,clunk(150,1.4,.35),.8,0,.4); F(35.72,creak(.25,40,70,.4),.25,0,.3)
def clochette(): q=tvec(1.3); return sum(a_*np.sin(2*np.pi*f_*q)*np.exp(-q/e_) for f_,a_,e_ in((2093,1,.42),(2093*2.76,.35,.16),(2093*5.4,.12,.07),(2098,.6,.42)))*.4
F(36.0,clochette(),.42,.15,.5); F(36.35,accord(62,.30,.5,2.2)*np.linspace(1,.2,len(accord(62,.30,.5,2.2))),.35,-.3,.3)
# ================================================================ mixage
vio=circ(lambda x:x,violon(VN)); vio2=violon(VN2)*.8
P=lambda r:[r,r+7,r+12]; rhy=[]
for side in(0,1):
    dry=np.zeros(N)
    for t,d,r,ty in gd: strum(dry,t+(.006 if side else 0)+rng.normal(0,.0015),P(r) if ty=='p' else [r,r+7],d,int(t*1000)+side*7,ty=='m',4 if side else -4)
    rhy.append(circ(lambda x:amp(x,30 if side else 26,120 if side else 135,1 if side else .85),dry))
rhy=np.vstack(rhy); bass=np.vstack([circ(bt_,bd)]*2)
drums=drum*.95+snr*.85+conv(snr,GATE)*.40+cym*.55+conv(drum+snr*.6+cym*.4,ROOM)*.38
n_=lambda x,a,b,d:x*dB(d)/np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())
V=np.vstack([vio*1.1,vio*.75])+np.vstack([vio2*.4,vio2*1.1])
STEMS=dict(guitares=n_(rhy,29,33,-21),basse=n_(bass,29,33,-20),batterie=n_(drums,29,33,-16.5),marche=n_(mrc,4,8,-23)+0,accordeon=n_(acc,29,33,-21.5),violon=n_(V,29,33,-20.5),cuivres=n_(bra,29,33,-19.5),choeurs=n_(cho,29,33,-25),piano=n_(pia,9,12,-23),theremine=n_(thr,20,23,-25),electro=n_(elec,20,22.9,-21),loin=conv(np.vstack([bq('low',700,rm[c],2) for c in(0,1)]),HALL)*1.1)
# plus fort quand il est seul : l'accordéon du début, le violon gothique
G=lambda P:np.interp(tt,[p[0] for p in P],[p[1] for p in P])
STEMS['accordeon']*=G([(0,1.25),(3.9,1.25),(4.1,1.15),(8.9,1.15),(14,1),(17.6,1),(17.7,1.6),(18.4,1.6),(18.5,1),(37,1.2)]); STEMS['violon']*=G([(0,1),(9,1.5),(13.9,1.6),(19,1.1),(24,1.2),(29,1)]); STEMS['basse']*=G([(0,1),(4,1.35),(9,1.3),(13.9,1.2),(14,1),(37,1)])
# sous l'eau : tout passe dans un filtre qui ondule
sous=np.vstack([circ(lambda x:bq('low',1500,x,2),(eau[c]+eac[c]*1.0)) for c in(0,1)]); iw=np.arange(N)+(np.sin(2*np.pi*.9*tt)*42); sous=np.vstack([np.interp(iw+(c*18),np.arange(N),sous[c],period=N) for c in(0,1)]); STEMS['eau']=n_(sous,24,27,-19.5)
send=STEMS['violon']*.35+STEMS['cuivres']*.16+STEMS['choeurs']*.5+STEMS['theremine']*.7+STEMS['accordeon']*.22+STEMS['piano']*.35+STEMS['eau']*.6+STEMS['electro']*.12+STEMS['marche']*.12
mus=sum(STEMS.values())+conv(send,HALL)*.42+conv(STEMS['accordeon']*.2+STEMS['violon']*.2,PLATE)*.6
FXG=.46; bru=fx*FXG+conv(fxr,HALL)*FXG*.40+conv(fx*.25,SMALL)*FXG*.5
# coupures : le petit drapeau (17,52 s) et l'explosion (34 s)
mus*=G([(0,1),(17.62,1),(17.70,.9),(18.45,.9),(18.5,1),(33.985,1),(34.0,0),(36.2,0),(36.9,1),(37,1)])
amb=pl*G([(0,1.8),(4,1.3),(5,.45),(14,.2),(24,.45),(27,.45),(29,.15),(34,.15),(34.8,1.5),(37,1.8)])+np.vstack([vent]*2)*G([(0,1),(34,1),(34.1,.0),(36.9,0),(37,1)])
mix=mus+bru+amb*.55
mix*=G([(0,1.35),(3.9,1.35),(4.1,1.12),(9,1.12),(13.9,1.1),(14,1),(19,1.05),(23.9,1.05),(24.3,1.35),(27.4,1.35),(27.6,1.05),(29,1),(34,1),(34.8,1.15),(37,1.35)])
mix=np.vstack([circ(lambda x:peak(peak(bq('high',28,x,2),240,-2,.8),8500,3,.6),mix[c]) for c in(0,1)]); mix/=np.abs(mix).max()
drive=float(sys.argv[1]) if len(sys.argv)>1 else 2.0; mix=np.tanh(mix*drive*.72)/np.tanh(max(1,drive*.72))
tri=np.concatenate([mix,mix,mix],1); l_,r_=tri[0].copy(),tri[1].copy(); lib.limiter(l_,r_,len(l_),.82,96,.00025); mix=np.vstack([l_,r_])[:,N:2*N]
PAD=int(.25*SR); out=np.concatenate([mix[:,-PAD:],mix,mix[:,:PAD]],1)            # 0,25 s de marge de chaque côté : la boucle est prise au milieu
wavfile.write('mix.wav',SR,(out.T*32767).astype(np.int16)); np.save('/tmp/cc_mix.npy',mix.astype(np.float32))
rms=lambda x,a,b:20*np.log10(np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())+1e-9)
print(' '.join('%.1f:%d'%(a,rms(mix,a,a+.5)) for a in np.arange(0,37,.5))); print('crête',np.abs(mix).max())
STEMS['bruitages']=bru; STEMS['ambiance']=amb*.55
for nm,x in STEMS.items(): print('%-10s'%nm,[round(rms(x,a,b),1) for a,b in((0,4),(4,9),(9,14),(14,16.5),(16.5,17.5),(19,23),(24,27.4),(29,34),(34,35.4),(35.4,37))])
json.dump({'kick':sorted(set(KL)),'snare':sorted(set(SL)),'raf':RAF,'neon':NEO},open('reperes.json','w'))
