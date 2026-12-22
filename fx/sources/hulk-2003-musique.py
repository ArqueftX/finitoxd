# Hulk (2003), « Gamma » : musique et bruitages originaux, 16 s en boucle parfaite, ré hijaz (ré, mi bémol, fa dièse, sol, la, si bémol, do).
# Pour la refaire : gcc -O3 -ffast-math -shared -fPIC -o ks.so ks.c -lm ; python3 hulk-2003-musique.py ; ffmpeg -i mix.wav -b:a 192k ../hulk-2003.mp3
# Contrebasses et violoncelles, trombones et tubas, tambours, flûte ney, pulsations électroniques, cœur, souffle, grondement, roche.
# Chaque battement de cœur est une division de la cellule. Silence complet de 8,5 à 9 s. Tout est circulaire : la fin retombe au début.
import numpy as np, ctypes, json, sys
from scipy import signal
from scipy.io import wavfile
SR=44100; T=16.0; N=int(SR*T); rng=np.random.default_rng(2003)
lib=ctypes.CDLL('./ks.so'); D=ctypes.c_double; PD=np.ctypeslib.ndpointer(np.float64,flags='C')
lib.saw.argtypes=[PD,ctypes.c_int,D,PD,D,D]; lib.limiter.argtypes=[PD,PD,ctypes.c_int,D,ctypes.c_int,D]
mf=lambda m:440*2**((np.asarray(m,float)-69)/12); buf=lambda:np.zeros((2,N)); dB=lambda v:10**(v/20); tt=np.arange(N)/SR
G=lambda P:np.interp(tt,[p[0] for p in P],[p[1] for p in P])
def st(x,pan): a=(pan+1)*np.pi/4; return np.vstack([x*np.cos(a)*1.414,x*np.sin(a)*1.414])
def add(b,t,x,g=1.0,pan=0.0):
    if x.ndim==1: x=st(x,pan)
    k=(int(round(t*SR))+np.arange(x.shape[1]))%N; np.add.at(b[0],k,g*x[0]); np.add.at(b[1],k,g*x[1])
def circ(f,x,pre=3.0): p=int(pre*SR); return f(np.concatenate([x[-p:],x]))[p:]
def env(n,a,r):
    e=np.ones(n); a=max(1,int(a*SR)); r=max(1,int(r*SR)); e[:min(a,n)]*=(np.linspace(0,1,a)**1.5)[:min(a,n)]; k=min(r,n); e[-k:]*=(np.linspace(1,0,r)**1.5)[-k:]; return e
def bq(kind,f,x,order=2): return signal.sosfilt(signal.butter(order,np.clip(np.array(f)/(SR/2),1e-4,.98),kind,output='sos'),x)
def peak(x,f,g,q):
    A=10**(g/40); w=2*np.pi*f/SR; al=np.sin(w)/(2*q); c=np.cos(w); b=[1+al*A,-2*c,1-al*A]; a=[1+al/A,-2*c,1-al/A]; return signal.lfilter(np.array(b)/a[0],np.array(a)/a[0],x)
def reso(x,f,q): b,a=signal.iirpeak(min(f,SR*.49)/(SR/2),q); return signal.lfilter(b,a,x)
noise=lambda n:rng.standard_normal(int(n)); tvec=lambda d:np.arange(int(d*SR))/SR
def lent(n,f): k=max(4,int(n/SR*f)+3); return np.interp(np.linspace(0,k-1,n),np.arange(k),rng.standard_normal(k))      # dérive lente
def ir(dur,t60,lo,hi,pre=.012):
    n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((2,n+int(pre*SR)))
    for c in range(2): x=noise(n)*10**(-3*t/t60)*np.minimum(1,t/.02+.3); out[c,int(pre*SR):]=bq('low',2400,bq('band',[lo,hi],x,1),1)*(t/t60)+bq('band',[lo,hi],x,1)*np.maximum(0,1-t/t60)
    return out/np.sqrt((out**2).sum()/2)
HALL=ir(5.0,4.4,90,6500,.035); LABO=ir(1.2,1.0,200,7500,.008); VIDE=ir(6.5,6.2,140,4200,.05)
def conv(x,I): return np.vstack([np.fft.irfft(np.fft.rfft(x[c])*np.fft.rfft(I[c],N),N) for c in(0,1)])
HB=[.60,1.70,2.72,3.42,3.98,4.46,4.86,5.18,5.44,5.65,5.82,5.95,6.45,7.05,7.62,8.12,15.05]
# ================================================================ cordes : un pupitre d'archets, crins, résine, caisse
def archets(notes,d,v=1.0,nb=6,gl=0.0,trem=0,pont=0.0,a=.25,r=.5,vib=.12,pan=0.0,larg=.5,forme=None,det=9):
    n=int((d+r)*SR); q=np.arange(n)/SR; out=np.zeros((2,n))
    for m in np.atleast_1d(notes):
        for k in range(nb):
            c=rng.normal(0,det)+5*lent(n,3)+vib*100*np.sin(2*np.pi*rng.uniform(4.6,6)*q+rng.uniform(0,6))*np.clip(q-.25,0,1)
            fm=gl*(np.clip(q/d,0,1)**1.5)*rng.uniform(.75,1.25) if np.isscalar(gl) else np.interp(q,gl[0],gl[1])*rng.uniform(.9,1.1)
            x=np.zeros(n); lib.saw(x,n,SR,np.ascontiguousarray(mf(m+fm)*2**(c/1200)),rng.random(),1.0)
            x+=bq('band',[1500,7500],noise(n),1)*(.10+.5*pont)*(.6+.4*np.abs(lent(n,30)))      # souffle de l'archet
            if trem: ph=trem*rng.uniform(.93,1.07); x*=.35+.65*np.abs(np.sin(np.pi*ph*q+rng.uniform(0,3)))**.7
            x*=np.clip((q-rng.uniform(0,.04))/a,0,1); p=np.clip(pan+rng.uniform(-larg,larg),-1,1); out+=st(x*(1+.12*lent(n,5)),p)
    out/=np.sqrt(nb*np.size(notes)); f0=float(mf(np.min(notes)))
    for c in(0,1):
        x=bq('high',max(28,f0*.7),out[c],2)
        for f,g,qq in((110,3,1.2),(230,4,1.6),(420,3,2),(900,-3,1),(2300,2+7*pont,1.2)): x=peak(x,f,g,qq)
        out[c]=bq('low',2600+4200*pont+f0*3,x,2)*(forme(q/d) if forme else 1)
    return out*env(n,.004,r)*v*.11
# ================================================================ cuivres graves : l'éclat monte avec la force
def cuivres(notes,d,v=1.0,ecl=1.0,a=.05,r=.5,nb=3,chute=0.0,forme=None):
    n=int((d+r)*SR); q=np.arange(n)/SR; out=np.zeros((2,n))
    for i,m in enumerate(np.atleast_1d(notes)):
        for k in range(nb):
            f=mf(m-chute*np.clip(q/d,0,1.2)**2)*2**((rng.normal(0,6)-70*np.exp(-q/.04)+4*lent(n,4))/1200); x=np.zeros(n); lib.saw(x,n,SR,np.ascontiguousarray(f),rng.random(),1.0)
            e=np.minimum(1,q/a)*(.8+.35*np.exp(-q/.18)); e=e*(forme(q/d) if forme else 1); lo=bq('low',380+float(mf(m))*1.5,x,2); hi=bq('low',4200,x,2)-lo; y=lo*e+hi*np.clip(e,0,2)**2.2*ecl
            y=np.tanh(y*1.3+.25*np.sin(2*np.pi*31*q)*y*ecl); out+=st(y,[-.5,.1,.6,-.2][(i+k)%4])
    out/=np.sqrt(nb*np.size(notes)); return np.vstack([peak(peak(bq('high',30,out[c],2),520,4,1),1400,3*ecl,1.2) for c in(0,1)])*env(n,.004,r)*v*.22
# ================================================================ percussions
def taiko(f=52,v=1.0,d=1.6,peau=1.0):
    t=tvec(d); x=np.sin(2*np.pi*np.cumsum(f*(1+.9*np.exp(-t/.035)+.10*np.exp(-t/.2)))/SR)*np.exp(-t/(d*.24)); x+=.45*np.sin(2*np.pi*np.cumsum(f*1.59*(1+.4*np.exp(-t/.03)))/SR)*np.exp(-t/.16)+.25*np.sin(2*np.pi*f*2.3*t)*np.exp(-t/.09)
    x+=bq('band',[180,1700],noise(len(t)),1)*np.exp(-t/.035)*1.1*peau+bq('band',[1500,5200],noise(len(t)),1)*np.exp(-t/.007)*.9*peau; return np.tanh(x*1.5)*v*.7
def coeur(v=1.0):                                            # lub, dub : deux valves, vues de l'intérieur
    t=tvec(.75); o=np.zeros(len(t))
    for d,f,g in((0,46,1.0),(.17,58,.62)): q=np.maximum(0,t-d); o+=g*(t>=d)*(np.sin(2*np.pi*f*q*(1+.5*np.exp(-q/.02)))*np.exp(-q/.075)*np.minimum(1,q/.006)+.5*np.sin(2*np.pi*f*2.1*q)*np.exp(-q/.035)); 
    o+=bq('low',240,noise(len(t)),2)*(np.exp(-((t-.012)/.02)**2)+.6*np.exp(-((t-.185)/.02)**2))*2.0; return np.tanh(o*1.5)*v
mus=buf(); cor=buf(); per=buf(); cui=buf(); flu=buf(); ele=buf(); fx=buf(); fxr=buf(); cr=buf(); org=buf()
def F(t,x,g=1,p=0,rv=.25): add(fx,t,x,g,p); add(fxr,t,x,g*rv,p)
# ================================================================ 0 - 3 : l'expérience
bourd=np.zeros(N)                                           # ronflement du laboratoire : 50 Hz et harmoniques, un ballast fatigué
for f,a in((50,1),(100,.8),(150,.25),(200,.35),(300,.18),(400,.10),(700,.05)): bourd+=a*np.sin(2*np.pi*f*tt+f)*(1+.25*np.sin(2*np.pi*tt*(3/16)*(1+f%3)+f))
bz=circ(lambda x:bq('band',[900,3800],x,1),noise(N))*np.abs(np.sin(2*np.pi*50*tt))**6*.5; labo=np.vstack([bourd*.9+bz,bourd*1.0+np.roll(bz,900)])*.05
def ping(f,d=1.6,v=1.0): t=tvec(d); return (np.sin(2*np.pi*f*t+1.5*np.exp(-t/.08)*np.sin(2*np.pi*f*2.76*t))*np.exp(-t/(d*.22))+.3*np.sin(2*np.pi*f*2.003*t)*np.exp(-t/(d*.12)))*np.minimum(1,t/.003)*v
def gamma(d,f0,f1,v=1.0,rt=11):                              # impulsion gamma : une porteuse hachée qui monte
    t=tvec(d); f=f0*(f1/f0)**(t/d); x=np.sin(2*np.pi*np.cumsum(f)/SR+2.2*np.sin(2*np.pi*np.cumsum(f*1.498)/SR)); return bq('band',[120,6000],x,1)*(.35+.65*(np.sin(2*np.pi*rt*t*(1+.5*t/d))>0))*np.sin(np.pi*np.clip(t/d,0,1))**.8*v
add(cor,14.35,archets([26,38],5.6,.95,5,0,a=1.6,r=2.2,vib=.02,pan=.3),1)          # contrebasses : passent la couture
add(cor,.55,archets([50],1.35,.75,4,[[0,.8,1.35],[0,0,1]],a=.35,r=.5,pan=-.35),1); add(cor,1.75,archets([51,57],1.5,.62,3,[[0,1.0,1.5],[0,0,-1]],a=.4,r=.6,pan=-.35),1)
add(cor,1.0,archets([86,87],2.4,.30,3,0,trem=0,pont=.8,a=1.1,r=.6,vib=.05,pan=.5),1); add(cor,2.55,archets([44,45,51],.9,.7,3,1.0,trem=9,pont=.5,a=.3,r=.2),1)
for t,f,p in((.62,1174.7,.6),(1.72,1244.5,-.5),(2.30,1760,.7)): add(ele,t,ping(f,2.2,.16),1,p)
add(ele,1.70,gamma(.9,180,760,.42),1,-.2); add(ele,2.72,gamma(.7,220,1150,.45,14),1,.3)
# ================================================================ 3 - 6 : la mutation. chaque battement double les cellules ; les violoncelles montent de travers
add(cor,3.0,archets([38,45],3.0,1.1,5,0,trem=8,pont=.3,a=.2,r=.05,vib=0,pan=.35,forme=lambda u:.55+.75*np.clip(u,0,1)**1.5),1)
for k,(m,g,p) in enumerate(((50,13,-.5),(51,14.5,-.2),(56,12,.1),(57,16,-.6),(62,17,.4),(63,15,.6))): add(cor,3.35+k*.13,archets([m],2.62-k*.13,.72,3,g,trem=7+k,pont=.35+.08*k,a=.5,r=.04,vib=.25,pan=p,larg=.2,forme=lambda u:.25+1.1*np.clip(u,0,1)**1.8),1)
for i,(a,b) in enumerate(zip(HB[3:12],HB[4:13])):             # ostinato des celli : trois coups d'archet entre deux battements
    b=min(b,6.0)
    for j in range(4): t=a+(b-a)*j/4; m=[38,39,45,44][(i+j)%4]+(12 if j%2 else 0); add(cor,t,archets([m],max(.05,(b-a)/4*.6),.95+.05*i,3,0,pont=.45,a=.008,r=.05,vib=0,pan=-.3),1)
for i,t in enumerate(HB[3:12]): add(per,t,taiko(56-1.2*i,.35+.06*i,1.1),1,[-.4,.4][i%2]); add(ele,t+.02,gamma(.22+.1*(i<4),300+90*i,900+320*i,.20,22),1,[.6,-.6][i%2])
for i in range(12): add(per,5.44+i*.0467,taiko(78+i,.16+.028*i,.5),1,[-.6,.6][i%2])
# ================================================================ 6 - 8,5 : la colère, retenue
sw=lambda u:.25+1.25*np.clip(u,0,1)**2.2
add(cui,6.0,cuivres([26,33,38],2.5,1.0,.55,a=.25,r=.02,forme=sw),1); add(cui,7.0,cuivres([39,45],1.5,.8,.8,a=.5,r=.02,forme=sw),1)
add(cor,6.0,archets([26,38,39],2.5,1.3,5,0,trem=0,pont=.3,a=.15,r=.02,vib=.03,forme=sw),1); add(cor,6.9,archets([62,63,68,69],1.6,.8,3,[[0,1.0,1.6],[0,.4,5]],trem=13,pont=.8,a=.9,r=.02),1)
for t,v in((6.0,1.15),(6.45,.7),(7.05,.85),(7.33,.35),(7.62,.95),(7.90,.45),(8.12,1.1),(8.30,.6),(8.40,.75)): add(per,t,taiko(44,v,1.5),1,rng.uniform(-.3,.3)); add(per,t+.012,taiko(63,v*.5,1.0),1,-.6)
# ================================================================ 9 - 12 : la libération
def orage(t,v): add(per,t,taiko(36,1.25*v,2.6),1,0); add(per,t+.008,taiko(47,1.0*v,1.9),1,-.6); add(per,t+.014,taiko(54,.9*v,1.7),1,.6); add(per,t+.004,taiko(82,.6*v,.8),1,.1)
orage(9.0,1.5); orage(9.75,.95); orage(10.5,1.05); orage(11.25,.9); [orage(t,v) for t,v in((11.625,.55),(11.8125,.5))]
add(cui,9.0,cuivres([26,33,38,39,45],1.05,1.7,1.5,a=.02,r=.7,nb=4,chute=.5),1); add(cui,10.5,cuivres([22,34,41,46,52],1.0,1.35,1.25,a=.04,r=.7,nb=3,chute=.6),1); add(cui,11.6,cuivres([21,33,40,45],.42,.9,.9,a=.06,r=.9,chute=1),1)
add(cui,9.75,cuivres([27,39,46,51],.68,1.3,1.2,a=.03,r=.3),1)
add(cor,9.0,archets([74,75,80,81,86],2.9,.62,3,[[0,.2,3],[0,0,-9]],trem=12,pont=.7,a=.02,r=.5,vib=.3),1); add(cor,9.0,archets([26,38,45],3.0,1.4,5,[[0,1.45,1.55,3],[0,0,-4,-5]],trem=10,pont=.4,a=.02,r=.9),1)
# ================================================================ 12 - 16 : le calme ; la flûte, seule
def ney(L,v=1.0):                                            # L : [temps, durée, note, ornement] ; un seul souffle, lié
    a=L[0][0]; d=L[-1][0]+L[-1][1]-a+.5; n=int(d*SR); q=np.arange(n)/SR; m=np.full(n,float(L[0][2])); am=np.zeros(n)
    for t,dd,k,o in L:
        i=int((t-a)*SR); j=min(n,i+int((dd+.02)*SR)); u=q[i:j]-q[i]; m[i:]=k; m[i:j]+=(o*np.exp(-u/.05) if o else 0)+(.32*np.sin(2*np.pi*5.1*u)*np.clip((u-.22)/.35,0,1))-.35*np.exp(-u/.03); am[i:j]=(.62+.38*np.sin(np.pi*np.clip(u/max(dd,.01),0,1))**.6)*(1 if k<79 else .9)
    e=int((L[-1][0]+L[-1][1]-a)*SR); am[e:]=0; m=signal.lfilter([.0035],[1,-.9965],m-m[0])+m[0]; am=signal.lfilter([.0016],[1,-.9984],am); ph=2*np.pi*np.cumsum(mf(m)*(1+.0015*lent(n,9)))/SR
    x=np.sin(ph)+.42*np.sin(2*ph+.4)*am+.16*np.sin(3*ph+1)*am+.06*np.sin(4*ph)*am; so=noise(n); so=reso(so,900,1.2)*.5+reso(so,2300,1.1)*.45+bq('band',[2500,8000],so,1)*.10; att=np.zeros(n)
    for t,dd,k,o in L: i=int((t-a)*SR); L2=min(2600,n-i); att[i:i+L2]+=np.exp(-np.arange(L2)/700)
    return (x*(1+.10*lent(n,14))+so*(.55+1.3*att)*.55)*am*v*.30
add(flu,12.30,ney([(12.30,.62,69,-2),(12.95,.20,70,0),(13.15,.42,69,1),(13.60,.26,67,1),(13.88,.52,66,1),(14.42,.24,63,1),(14.68,1.15,62,1)],1.0),1,.12)
add(cor,12.0,archets([50,57,62],1.9,.60,4,0,a=.7,r=.9,vib=.10,pan=-.1),1); add(cor,13.55,archets([46,55,62],1.0,.52,4,0,a=.6,r=.9,vib=.10,pan=-.1),1); add(cor,14.4,archets([50,57],1.1,.5,4,0,a=.6,r=1.1,vib=.06,pan=-.1),1)
add(cor,12.6,archets([81,86],2.4,.16,3,0,pont=.6,a=1.2,r=1.0,vib=.05,pan=.5),1)
for t,f,p in((13.1,587.3,-.6),(13.9,739.99,.6),(14.7,880,-.3)): add(ele,t,ping(f,2.4,.12),1,p)
add(ele,13.0,gamma(2.2,95,150,.18,5),1,.1)
# ================================================================ bruitages organiques
for i,t in enumerate(HB): add(cr,t,coeur([.95,1.05,1.0,1.15,1.0,1.0,1.0,.95,.95,.9,.9,.95,1.1,1.15,1.15,1.2,1.05][i]),1,0)
def visq(d,v=1.0,r=26):                                      # chair qui se déchire, membranes qui se décollent
    n=int(d*SR); x=np.zeros(n)
    for i in rng.integers(0,max(1,n-2500),max(1,rng.poisson(r*d))): L=rng.integers(300,2400); q=np.arange(L)/SR; f=rng.uniform(180,900)*np.exp(-q*rng.uniform(-9,14)); x[i:i+L]+=(np.sin(2*np.pi*np.cumsum(f)/SR)*.6+bq('band',[500,3500],noise(L),1)*.8)*np.sin(np.pi*np.arange(L)/L)**2*rng.uniform(.2,1)
    return np.tanh(x*1.2)*v
def os_(v=1.0):                                              # craquement
    x=np.zeros(int(.35*SR))
    for o in np.cumsum(rng.exponential(.014,12)): a=int(o*SR); y=reso(noise(700),rng.uniform(700,2600),3)*np.exp(-np.arange(700)/rng.uniform(40,150)); m=min(700,len(x)-a); x[a:a+m]+=y[:m] if m>0 else 0
    return np.tanh(x*2.5)*v
def gresil(d,rate,v=1.0): 
    n=int(d*SR); x=np.zeros(n)
    for i in rng.integers(0,n-300,rng.poisson(rate*d)): L=rng.integers(15,180); x[i:i+L]+=noise(L)*np.exp(-np.arange(L)/(L*.2))*rng.uniform(.2,1)
    return bq('band',[1500,10000],x,1)*v
F(3.40,visq(.55,.9,40),.5,.1,.5); F(3.42,os_(1.0),.5,-.2,.5)
for i,t in enumerate(HB[4:12]): F(t,visq(.30,.8,45),.34+.03*i,rng.uniform(-.6,.6),.4); F(t+.03,os_(.9),.28+.04*i,rng.uniform(-.7,.7),.4)
F(3.2,gresil(2.8,60)*np.linspace(.2,1,int(2.8*SR)),.40,.5,.4)
def decharge(d,v=1.0): t=tvec(d); return bq('band',[700,9000],signal.sawtooth(2*np.pi*np.cumsum(110+60*lent(len(t),30))/SR)+.5*noise(len(t)),1)*np.interp(t,np.linspace(0,d,9),np.r_[0,rng.uniform(.2,1,7),0])*v
for t,p in((4.10,-.7),(4.86,.6),(5.10,.7),(5.40,-.5),(5.62,.5),(5.80,-.2)): F(t,decharge(rng.uniform(.10,.22)),.20,p,.5)
F(6.0,visq(.7,1.2,70),.9,0,.5); F(6.0,os_(1.4),.6,.3,.5); [F(6.02+rng.exponential(.12),os_(.8),.35,rng.uniform(-.9,.9),.5) for i in range(7)]      # les cases se brisent
def verre(t0,k):
    for i in range(k): t=tvec(.35); f=rng.uniform(1800,6500); F(t0+rng.exponential(.12),(np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*2.7*t))*np.exp(-t/rng.uniform(.03,.10)),.05,rng.uniform(-.9,.9),.5)
verre(6.0,26)
F(6.3,visq(2.1,.8,14)*np.linspace(.4,1.3,int(2.1*SR)),.45,-.1,.5); [F(t,os_(.8),.30,p,.5) for t,p in((6.75,.5),(7.35,-.5),(7.8,.3),(8.2,-.3),(8.33,.4),(8.42,0))]
def souffle(d,entre,v=1.0):                                  # une poitrine immense : air dans une gorge, cordes vocales qui raclent
    n=int(d*SR); t=np.arange(n)/SR; u=t/d; a=noise(n); s=.0
    for f,q_,g in(((260,2,1.2),(620,2.5,.9),(1500,2,.45),(2600,2,.16)) if entre else ((170,2,1.8),(430,2.5,1.2),(900,2,.5),(2100,2,.10))): s=s+g*reso(a,f*(1.0),q_)
    ra=rng.uniform(17,21) if entre else 23; f0=(52+14*u if entre else 62-22*u); g_=signal.sawtooth(2*np.pi*np.cumsum(f0*(1+.05*lent(n,22)))/SR)*(.5+.5*np.sin(2*np.pi*ra*t+2*lent(n,6))); g_=bq('low',900,g_,2); g_=peak(peak(g_,190,8,2),480,7,2.5)
    e=np.sin(np.pi*u**(.75 if entre else .55))**1.2; return np.tanh((s*.8+g_*(.16 if entre else .55))*e*1.4)*v
F(6.12,souffle(.86,True),.70,-.15,.35); F(7.02,souffle(.98,False),1.05,.1,.4); F(8.00,souffle(.50,True)*np.linspace(.6,1.5,int(.5*SR)),.95,0,.3)
# ================================================================ l'onde de choc, le grondement, la roche
def impact():
    t=tvec(5.0); f=27+46*np.exp(-t/.10)+22*np.exp(-t/.5); x=np.sin(2*np.pi*np.cumsum(f)/SR)*(np.exp(-t/1.05)*1.2)+.5*np.sin(2*np.pi*np.cumsum(f*2.02)/SR)*np.exp(-t/.5); a=noise(len(t)); x+=bq('low',170,a,2)*np.exp(-t/.6)*3.2+bq('band',[150,1400],a,1)*np.exp(-t/.22)*2.0+bq('band',[1200,9000],a,1)*np.exp(-t/.05)*1.5; return np.tanh(x*1.4)
im=impact(); F(9.0,im,1.75,0,.55); F(9.0,np.vstack([bq('low',900,noise(int(2.2*SR)),1)*np.exp(-((tvec(2.2)-.35)/.5)**2),bq('low',900,noise(int(2.2*SR)),1)*np.exp(-((tvec(2.2)-.35)/.5)**2)]),.75,0,.4)
def rugit(d=1.75,v=1.0):                                     # venu du ventre : trois gorges désaccordées, sous-harmoniques, formants qui s'ouvrent puis se ferment
    n=int(d*SR); t=np.arange(n)/SR; u=t/d; o=np.zeros((2,n)); ouv=np.sin(np.pi*np.clip(u*1.15,0,1)**.55)
    for k,(b,p) in enumerate(((74,-.4),(55.5,.0),(98,.45),(37,.1))):
        f=b*np.interp(u,[0,.10,.35,1],[.72,1.18,1.05,.55])*(1+.055*lent(n,28)+.03*lent(n,70)); g=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); g=np.tanh((g+.55*g*np.sin(np.pi*np.cumsum(f)/SR)+.5*noise(n)*np.clip(g,0,1))*1.8); s=np.zeros(n)
        blocs=512; 
        for f1,f2,q_,gg in((290,620,3,1.3),(700,1180,4,1.0),(1900,2500,4,.42),(3000,3400,4,.18)):
            y=np.zeros(n); zi=None
            for i in range(0,n,blocs): fc=f1+(f2-f1)*ouv[min(n-1,i)]; bb,aa=signal.iirpeak(fc/(SR/2),q_); zi=np.zeros(2) if zi is None else zi; y[i:i+blocs],zi=signal.lfilter(bb,aa,g[i:i+blocs],zi=zi)
            s+=y*gg
        o+=st(s+bq('low',160,g,2)*.7,p)
    e=np.interp(u,[0,.05,.3,.75,1],[0,1,1,.55,0]); return np.tanh(o*1.1)*e*v
F(9.10,rugit(1.9),1.05,0,.7); add(org,9.10,rugit(1.7),.5)
def roche(d,rate,lo,hi):                                     # éboulis : blocs qui se heurtent
    n=int(d*SR); x=np.zeros((2,n))
    for i in rng.integers(0,n-9000,rng.poisson(rate*d)): L=rng.integers(700,8500); f=rng.uniform(lo,hi); q=np.arange(L)/SR; y=(np.sin(2*np.pi*f*q)*.7+reso(noise(L),f*2.7,3)*.9+bq('band',[300,3500],noise(L),1)*.4)*np.exp(-np.arange(L)/(L*.16)); x[:,i:i+L]+=st(y,rng.uniform(-.95,.95))*rng.uniform(.1,1)**1.6
    return np.tanh(x*.9)
F(9.03,roche(1.5,85,55,320)*np.exp(-tvec(1.5)/.7),1.0,0,.4); F(10.0,roche(2.2,16,70,420)*np.interp(tvec(2.2),[0,.6,1.3,2.2],[.25,.4,1,.2]),.75,0,.6); F(11.6,roche(1.8,14,150,900)*np.exp(-tvec(1.8)/.8),.35,0,.8)
F(9.72,np.vstack([bq('band',[60,500],noise(int(1.7*SR)),1)]*2)*np.sin(np.pi*tvec(1.7)/1.7)**2,.45,0,.4)          # le temps ralentit : l'air épais
q=tvec(2.4); F(9.6,np.sin(2*np.pi*3150*q)*np.exp(-q/.8)*np.minimum(1,q/.1),.030,.2,.3)                        # l'oreille siffle
vent=np.vstack([circ(lambda x:bq('band',[180,1100],x,1),noise(N)) for _ in(0,1)])*G([(0,0),(9,0),(9.3,.5),(11.4,.35),(12.3,.75),(13.4,.5),(14.6,.12),(15.6,0),(16,0)])*.085*(1+.35*np.sin(2*np.pi*tt*5/16))
for i in range(12): F(12.0+rng.exponential(.9),roche(.3,8,300,1500),.10,rng.uniform(-.9,.9),.9)
# l'eau du microscope : petites bulles
def bulle(): L=tvec(rng.uniform(.03,.10)); f=rng.uniform(300,900); return np.sin(2*np.pi*np.cumsum(f*(1+1.3*L/L[-1]))/SR)*np.sin(np.pi*L/L[-1])**2
for t in list(rng.uniform(0,3.2,16))+list(rng.uniform(14.2,16,8)): F(t,bulle(),rng.uniform(.03,.09),rng.uniform(-.8,.8),.6)
# ================================================================ mixage
rms=lambda x,a,b:20*np.log10(np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())+1e-9)
n_=lambda x,a,b,d:x*dB(d-rms(x,a,b))
S=dict(cordes=n_(cor,4.5,6,-20),cuivres=n_(cui,9,10,-16.5),tambours=n_(per,9,10,-15.5),flute=n_(flu,12.4,14.6,-19.5),electro=n_(ele,1.7,2.6,-28),coeur=n_(cr,.6,1.0,-17),bruitages=n_(fx,9,10,-14),labo=n_(labo,0,2,-36),vent=vent)
S['cordes']*=G([(0,1.9),(2.9,1.9),(3.3,1.15),(6,1.05),(9,1),(11.6,1),(12.3,1.9),(15,1.9),(16,1.9)]); S['bruitages']*=G([(0,2.6),(3,2.6),(3.2,1.9),(5.9,1.9),(6.0,1.7),(8.99,1.6),(9.0,1),(11.8,1.1),(12.5,1.8),(16,2.6)])
S['tambours']*=G([(0,1.6),(5.9,1.6),(6,1.35),(8.9,1.35),(9,1),(16,1)]); S['cuivres']*=G([(0,1.5),(8.9,1.5),(9,1),(16,1)]); S['labo']*=G([(0,1),(3,1.1),(6,1.3),(6.2,.2),(8.4,.4),(9,0),(12.5,0),(15.2,.8),(16,1)])
S['coeur']*=G([(0,1),(3,1),(6,1.1),(8.4,1.2),(9,1),(16,1)])
env8=lambda:0
wet=conv(S['cordes']*.45+S['cuivres']*.35+S['tambours']*.28+S['coeur']*.10,HALL)*.50+conv(S['flute']*.95+S['electro']*.8,VIDE)*.55+conv(fxr*dB(-14-rms(fx,9,10)),HALL)*.55+conv(S['electro']*.4+S['coeur']*.15,LABO)*.4
sec=sum(S.values())
# le silence : tout s'arrête net à 8,5 s, réverbération comprise ; rien jusqu'à 9 s
cut=G([(0,1),(8.488,1),(8.5,0),(8.9995,0),(9.0,1),(16,1)]); 
q_=int(9*SR); w2=wet.copy(); w2[:,int(8.5*SR):q_]=0
mix=sec*cut+w2*cut
mix*=G([(0,.50),(2.9,.52),(3.4,.46),(5.9,1.0),(6,.85),(8.5,1.10),(9,1.12),(10,1.0),(11.8,.80),(12.4,.72),(15,.64),(16,.50)])
mix=np.vstack([circ(lambda x:peak(peak(bq('high',22,x,2),260,-2,.8),7500,2.5,.6),mix[c]) for c in(0,1)]); mix/=np.sort(np.abs(mix).ravel())[-400]
dr=float(sys.argv[1]) if len(sys.argv)>1 else 1.5; mix=np.tanh(mix*dr)/np.tanh(dr)
mix*=np.where((tt>=8.503)&(tt<8.9995),0,1)
tri=np.concatenate([mix,mix,mix],1); l_,r_=tri[0].copy(),tri[1].copy(); lib.limiter(l_,r_,len(l_),.82,96,.00025); mix=np.vstack([l_,r_])[:,N:2*N]
PAD=int(.25*SR); out=np.concatenate([mix[:,-PAD:],mix,mix[:,:PAD]],1); wavfile.write('mix.wav',SR,(out.T*32767).astype(np.int16)); np.save('mix.npy',mix.astype(np.float32))
print(' '.join('%.1f:%d'%(a,rms(mix,a,a+.5)) for a in np.arange(0,16,.5))); print('crête',np.abs(mix).max())
for nm,x in S.items(): print('%-10s'%nm,[round(rms(x*cut,a,b),1) for a,b in((0,1.5),(1.5,3),(3,4.5),(4.5,6),(6,7.2),(7.2,8.5),(9,9.75),(9.75,11),(11,12),(12,13.5),(13.5,15),(15,16))])
json.dump({'coeur':HB},open('reperes.json','w'))
