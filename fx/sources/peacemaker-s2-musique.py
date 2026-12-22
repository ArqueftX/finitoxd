# Peacemaker saison 2, « The Other Side » : musique et bruitages originaux, 29 s en boucle parfaite, 120 BPM ternaire, La majeur.
# Pour la refaire : gcc -O3 -ffast-math -shared -fPIC -o ks.so ks.c -lm ; python3 peacemaker-s2-musique.py ; ffmpeg -i mix.wav -b:a 192k ../peacemaker-s2.mp3
# Deux guitares, deux frères : la rouge (à gauche) pose une question ; la bleue (à droite) n'y répond que de l'autre côté.
# Tout est circulaire : ce qui résonne après 29 s retombe au début, donc la boucle n'a pas de couture.
import numpy as np, ctypes, json, sys
from scipy import signal
from scipy.io import wavfile
SR=44100; T=29.0; N=int(SR*T); rng=np.random.default_rng(1985)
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
# grille : (temps en triolets depuis 8 s, durée, fondamentale, joué / étouffé)
def stomp(t0,r,r2=None):               # un temps de shuffle : TA . ta
    return [(t0,1.7*ST,r,'p'),(t0+2*ST,.8*ST,r if r2 is None else r2,'m' if r2 is None else 'p')]
A_,B_,CS,D_,E_,FS,G_=45,47,49,50,40,42,43
CH1=[(8.0,A_),(8.5,A_),(9.0,D_),(9.5,E_),(10.0,FS),(10.5,D_),(11.0,B_),(11.5,E_)]
RHY=[(7.0,.93,E_,'p')]
for t,r in CH1: RHY+=stomp(t,r)
RHY+=[(12.0,.30,A_,'p'),(12+2*ST,.16,G_,'p'),(12.5,.12,D_,'p')]
CH2=[(22.5,A_),(23.0,A_),(23.5,FS),(24.0,D_),(24.5,B_),(25.0,E_),(25.5,E_)]
RHY+=[(22+2*ST,.15,E_,'p')]
for t,r in CH2: RHY+=stomp(t,r) if t<25 else [(t+q*ST,.9*ST,r+(0 if t<25.5 else [0,2,4][q]),'p') for q in range(3)]
rhy=[]
for side in(0,1):
    dry=np.zeros(N)
    for t,d,r,ty in RHY: strum(dry,t+(.007 if side else 0)+rng.normal(0,.002),P(r) if ty=='p' else [r,r+7],d,int(t*1000)+side*7,ty=='m',4 if side else -4)
    rhy.append(circ(lambda x:amp(x,28 if side else 24,115 if side else 130,1 if side else .8),dry))
rhy=np.vstack(rhy)
# ---------- les deux guitares solistes
def solo(notes):
    n=N+int(3*SR); o0=int(3*SR); fq=np.full(n,mf(76)); exc=np.zeros(n); g=np.full(n,.90); gate=np.zeros(n)
    for t,d,m,o in notes:
        i=o0+int(t*SR); L=min(int(d*SR),n-i); q=np.arange(L)/SR; b=o.get('b',0); bt=o.get('bt',.09); c=np.where(q<bt,b*(1-np.sin(np.pi/2*np.clip(q/bt,0,1))),0.0)
        if 'to' in o: c=c+o['to']*np.clip((q-o.get('td',.1))/.12,0,1)
        c=c+o.get('v',0)*np.sin(2*np.pi*5.6*q)*np.clip((q-.16)/.2,0,1); fq[i:i+L]=mf(m+c); g[i:i+L]=o.get('g',.9997)
        P0=int(SR/mf(m)); e=signal.lfilter([.6],[1,-.4],noise(P0+40)*o.get('a',.9)); k=max(2,int(P0*(.5 if o.get('h') else .17))); e2=e.copy(); e2[k:]-=e[:-k]; exc[i:i+len(e2)]+=e2[:max(0,min(len(e2),n-i))]*.5; gate[i:i+L]=1
    fq=signal.lfilter([.02],[1,-.98],fq,zi=[fq[0]*.98])[0]; x=np.zeros(n); lib.lead(x,n,SR,fq,exc,g,.92); gate=signal.lfilter([.004],[1,-.996],gate); return (x*gate)[o0:]
SC=[0,2,4,5,7,9,11]
def dia(m,k): q=(m-69)%12; i=SC.index(q); j=i+k; return m-q+SC[j%7]+12*(j//7)
def seq(t0,L): return [(t0+s*ST,d*ST*.97,m,o) for s,d,m,o in L]
# le thème : MI LA DO# | MI— DO# | RÉ— DO# | SI—   puis   DO# SI LA | FA#— LA | SI— LA | SOL#—
TH1=[(0,1,64,{}),(1,1,69,{}),(2,1,73,{'a':1}),(3,2,76,{'v':.2,'a':1.1}),(5,1,73,{}),(6,2,74,{'b':-1}),(8,1,73,{}),(9,3,71,{'v':.3})]
TH2=[(0,1,73,{}),(1,1,71,{}),(2,1,69,{}),(3,2,78,{'v':.2,'b':-2,'a':1.1}),(5,1,76,{}),(6,2,74,{}),(8,1,73,{}),(9,3,76,{'v':.35,'b':-1})]
har=lambda L,k:[(s,d,dia(m,k),o) for s,d,m,o in L]
n1=seq(8,TH1)+seq(10,TH2)+[(12.0,.3,81,{'a':1.2}),(12+2*ST,.16,79,{}),(12.5,.12,78,{})]
n2=seq(8,har(TH1,2))+seq(10,har(TH2,2))+[(12.0,.3,76,{'a':1.2}),(12+2*ST,.16,74,{}),(12.5,.12,74,{})]
SX=ST/2
AS=[]                                   # le solo ascendant de la rouge, pendant que tout se défait
for t0,L in((23.5,[66,69,73,78,81,85]),(24.5,[71,74,78,83,86,83]),(25.0,[76,80,83,88,83,88])): AS+=[(t0+i*SX,SX*.98,m,{'a':.95 if i%3==0 else .6}) for i,m in enumerate(L)]
AS+=[(24.0,.49,85,{'to':1,'td':.03,'v':.4,'a':1.2})]+[(25.5+i*SX,SX*.98,m,{'a':.9}) for i,m in enumerate([80,83,88])]+[(25.75,.27,90,{'to':2,'td':.0,'v':.5,'a':1.2,'h':1})]
n1+=seq(22.5,TH1[:6])+AS
n2+=seq(22.5,har(TH1[:6],2))+[(23.5,.5,73,{'v':.3}),(24.0,.5,78,{'v':.4}),(24.5,.9,74,{'v':.6})]     # la bleue tient, puis s'efface
lead1=circ(lamp,solo(n1)); lead2=circ(lamp,solo(n2))
fade2=np.interp(tt,[23.4,24.9],[1,0]); lead2*=np.where(tt>20,fade2,1)
def delay(x,dt,fb,lo=400,hi=4200,n=5):
    out=buf(); y=x.copy()
    for k in range(1,n+1): y=bq('band',[lo,hi],y,1)*fb; d=int(k*dt*SR); out[k%2]+=np.roll(y,d)*1.3; out[(k+1)%2]+=np.roll(y,d)*.45
    return out
# ---------- guitares claires : la question, la réponse
def clean(notes,seed,bright=.45,pos=.2):
    b=np.zeros(N)
    for t,m,d,a in notes:
        n=int((d+.5)*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m)*(1+rng.normal(0,.0003)),4.6,bright,pos,.9,int(t*1000)+seed,a)
        q=np.arange(n)/SR; x=np.interp(q+.00022*np.sin(2*np.pi*5.1*q)*np.clip((q-.25)/.4,0,1)*(d>.6),q,x)      # vibrato du doigt
        add1(b,t,x*env(n,.002,.5))
    def tone(x): x=np.tanh(x*2.1)/1.6; x=peak(x,300,1.5,.8); x=peak(x,2300,3.5,.9); return bq('low',5200,bq('high',95,x,1),2)
    return circ(tone,b)
# 0-4 : la question, seule. Le Rém6 sous la dernière note, et le vide où la réponse devrait venir
c1=[(.5,45,1.6,.5),(.5,64,.5,.85),(1.0,69,.5,.85),(1.5,73,.5,.95),(1.25,57,1,.32),(2.0,50,2.2,.5),(2.0,71,2.0,1.0),(2.33,57,1.7,.3),(2.67,65,1.6,.32),(3.0,69,1.2,.22)]
# 14-18 : elles se répondent, puis chantent à la tierce
c1+=[(14.0,64,.33,.9),(14+2*ST,69,.33,.9),(14+4*ST,73,.33,1.0),(15.0,71,.9,1.05),(16.0,73,.5,.9),(16.5,71,.33,.85),(16.5+2*ST,69,.17,.8),(17.0,66,.5,.95),(17.5,68,.7,.9)]
c2=[(15.33,76,.33,.85),(15.33+2*ST,74,.33,.85),(15.33+4*ST,73,.4,.95)]+[(16.0,76,.5,.85),(16.5,74,.33,.8),(16.5+2*ST,73,.17,.78),(17.0,69,.5,.9),(17.5,71,.7,.88)]
bed=[(13.0,50,2,.5),(13.17,57,1.5,.4),(13.33,62,1.5,.4),(13.5,66,1.4,.42),(13.67,69,1.2,.4),(14.0,45,1,.45),(14.5,57,.6,.3),(15.0,42,1,.45),(15.5,57,.6,.28),(16.0,50,1,.45),(16.33,57,.7,.26),(17.0,50,1,.45),(17.33,65,.7,.3)]
g1=clean(c1,3); g2=clean(c2,77,.52,.15); gb=clean(bed,31,.3,.3)
# le dernier accord (26 s), et la réponse, de très loin (27,5 s)
fin_=np.zeros(N); strum(fin_,26.02,[38,45,50,57,61,64],2.9,901,False,0,.016,.6); fin_=circ(lambda x:amp(x,7,95,.7),fin_)
loin=clean([(27.5,73,.33,.9),(27.5+2*ST,71,.33,.85),(27.5+4*ST,69,1.3,1.0)],55,.5,.15)
# ---------- basse
bd=np.zeros(N)
def bn(t,m,d,a=1.0): n=int((d+.02)*SR); x=np.zeros(n); lib.pluck(x,n,SR,mf(m),2.2,.5,.1,.78,int(t*991),a); add1(bd,t,x*env(n,.001,.02))
low=lambda r:r-12 if r-12>=28 else r
WALK={A_:[33,33,35],D_:[38,38,36],E_:[28,28,32],FS:[30,30,32],B_:[35,35,33]}
bn(7.0,28,.9)
for t,r in CH1+CH2[:5]:
    w=WALK[r]; bn(t,w[0],1.6*ST); bn(t+2*ST,w[2],.85*ST,.85)
for t,m,d in((12.0,33,.3),(12+2*ST,31,.16),(12.5,38,.12),(22+2*ST,28,.15),(25.0,28,.17),(25.17,28,.17),(25.33,28,.17),(25.5,28,.17),(25.67,30,.17),(25.83,32,.17)): bn(t,m,d)
for t,m,d in((14.0,33,.95),(15.0,30,.95),(16.0,38,.95),(17.0,38,.95)): bn(t,m,d,.55)
def bt_(b): l=bq('low',220,b,2); h=np.tanh(bq('band',[220,2600],b,1)*5)*.35; return peak(peak(np.tanh((l*1.5+h)*1.1),85,2,1),900,2,1)
bass=circ(bt_,bd)
# ---------- piano
def pno(m,d,v=1.0,bright=1.0):
    f0=mf(m); n=int((d+.35)*SR); q=np.arange(n)/SR; x=np.zeros(n); Bk=.00035*2**((m-60)/14)
    for k in range(1,26):
        f=k*f0*np.sqrt(1+Bk*k*k)
        if f>11000: break
        a=(1/k**(1.05-.25*bright))*abs(np.sin(np.pi*k*.12))*np.exp(-k*.05/bright); de=(2.6*2**(-(m-60)/18))/(1+.28*k)
        for dt in(-.9,.7): x+=a*np.sin(2*np.pi*f*(1+dt*.00028)*q+rng.uniform(0,6))*(np.exp(-q/de)*.7+.3*np.exp(-q/(de*3)))
    x[:int(.02*SR)]+=bq('low',2600,noise(int(.02*SR)),1)*np.exp(-np.arange(int(.02*SR))/SR/.004)*.6; return x*v*.22*env(n,.0012,.32 if d>.4 else .10)
pia=buf()
VO={A_:[57,61,64,69],D_:[57,62,66,69],E_:[56,59,64,68],FS:[57,61,66,69],B_:[59,62,66,71]}
for t,r in CH1+CH2:
    for s,v in((0,.9),(1,.45),(2,.75)):            # triolets martelés, basse en octaves
        for m in VO[r]: add(pia,t+s*ST+rng.normal(0,.003),pno(m+12,.13,v*.5,1.25),1,.15+(m-62)*.02)
    add(pia,t,pno(r-12 if r>44 else r,.4,.8,1.1),1,-.35); add(pia,t,pno(r,.4,.7,1.1),1,-.25)
for q,m in enumerate(range(64,101)): add(pia,7.45+q*.0147,pno(m,.05,.32,1.2),1,-.5+q*.027)      # glissando
for t,L in((12.0,[69,73,76,81]),(12+2*ST,[67,71,74,79]),(12.5,[66,69,74,78])):
    for m in L: add(pia,t,pno(m,.16,.6,1.3),1,.1)
for t,m,d,v in((13.0,62,1.5,.4),(13.0,69,1.5,.35),(13.5,78,1.2,.42),(14.0,57,1,.4),(14.0,73,.9,.32),(14.5,76,.6,.34),(15.0,54,1,.4),(15.0,69,.9,.3),(15.67,81,.6,.3),(16.0,50,1,.42),(16.0,66,1,.32),(16.33,74,.5,.3),(16.67,78,.6,.32),(17.0,50,1,.42),(17.0,65,1,.34),(17.33,71,.6,.3),(17.67,77,.9,.36)): add(pia,t,pno(m,d,v,.62),1,(m-66)*.022)
# ---------- cuivres
def brass(notes,d,v=1.0,sc=.8):
    n=int((d+.09)*SR); q=np.arange(n)/SR; out=np.zeros((2,n))
    for i,m in enumerate(notes):
        for k in range(3):
            f=mf(m)*2**((rng.normal(0,5)-sc*100*np.exp(-q/.028)+7*np.sin(2*np.pi*5.2*q+k)*np.clip((q-.2)/.2,0,1))/1200); x=np.zeros(n); lib.saw(x,n,SR,f.astype(np.float64),rng.random(),1.0)
            e=np.minimum(1,q/.022)*(.72+.28*np.exp(-q/.09)); lo=bq('low',900,x,2); hi=bq('low',5200,x-lo,2)*np.interp(q,[0,.03,.12,d],[.1,1.25,.85,.7]); y=peak((lo+hi)*e,1350,5,1.1); p=[-.45,.0,.45][k]+(.2 if i%2 else -.2)*.5; out[0]+=y*np.sqrt((1-p)/2); out[1]+=y*np.sqrt((1+p)/2)
    return np.tanh(out/len(notes)*.8)*env(n,.003,.07)*v
bra=buf()
def bs(t,L,d,v=1): add(bra,t,brass(L,d,v),1)
bs(7.0,[52,64,68,71],.85,.8); bs(7.5+4*SX,[71,76,80],.12,.8)
for t,L in((8+3*ST,[69,73,76]),(8+5*ST,[69,73,76]),(9+0*ST,[69,74,78]),(9.5,[68,71,76]),(10+3*ST,[69,74,78]),(10+5*ST,[69,74,78]),(11.0,[71,74,78]),(11.5,[68,71,76])): bs(t,L,.11 if t not in(9.0,9.5,11.0,11.5) else .3)
for i,m in enumerate([64,68,71]): bs(11.5+(i+0)*ST,[m+5,m+12],.12,.7)
bs(12.0,[69,73,76,81],.2,1.1); bs(12+2*ST,[67,71,74,79],.12,1.1); bs(12.5,[66,69,74,78],.1,1.2)
bs(22+2*ST,[64,68,71],.12,1); 
for t,L,d in((22.5,[69,73,76,81],.42),(23.0,[69,73,76],.12),(23.0+2*ST,[69,73,76],.12),(23.5,[69,73,78],.42),(24.0,[69,74,78],.42),(24.5,[71,74,78],.4),(25.0,[68,71,76],.14),(25.17,[69,73,78],.14),(25.33,[71,76,80],.14),(25.5,[73,78,81],.14),(25.67,[74,80,83],.14),(25.83,[76,80,88],.15)): bs(t,L,d,1.05)
# ---------- chœurs
FORM={'o':[(450,1,9),(800,.6,9),(2830,.12,12),(3500,.08,14)],'a':[(730,1,8),(1150,.7,9),(2600,.22,12),(3400,.12,14)],'u':[(330,1,9),(700,.35,9),(2500,.05,12)]}
def choir(notes,d,v0='o',v1='a',vo=7,a=.05,r=.16,scoop=.7,gl=0.0):
    n=int((d+r)*SR); q=np.arange(n)/SR; L_=np.zeros((2,n))
    for m in notes:
        for v in range(vo):
            dl=rng.uniform(0,.03); f=mf(m)*2**((rng.normal(0,7)+9*np.sin(2*np.pi*rng.uniform(4.8,5.8)*q+rng.uniform(0,6))*np.clip(q-.2,0,1)-scoop*100*np.exp(-q/.05)+6*np.interp(q,np.linspace(0,d+r,9),rng.standard_normal(9))+gl*100*(q/d)**1.6*rng.uniform(.6,1.4))/1200)
            x=np.zeros(n); lib.saw(x,n,SR,f.astype(np.float64),rng.random(),1.0); x+=bq('high',2500,noise(n),1)*.05; x*=np.clip((q-dl)/a,0,1); p=rng.uniform(.1,.9); L_[0]+=x*np.sqrt(1-p); L_[1]+=x*np.sqrt(p)
    L_=signal.lfilter([1],[1,-.75],L_)/vo; fm=lambda k:np.vstack([sum(gn*reso(L_[c],f,Q) for f,gn,Q in FORM[k]) for c in(0,1)]); w=np.clip(q/(d*.55),0,1); y=fm(v0)*(1-w)+fm(v1)*w+L_*.03; return bq('high',160,y,1)*env(n,.02,r)
cho=buf(); chs=buf(); chx=buf()
for t,d,L,a,b in((8.5,.95,[69,73,76],'o','a'),(9.5,.45,[68,71,76],'o','a'),(10.5,.95,[69,74,78],'o','a'),(11.5,.45,[68,71,76],'o','a'),(12.0,.4,[69,73,81],'a','a'),(22.5,.95,[69,73,76,81],'o','a'),(23.5,.45,[69,73,78],'a','a'),(24.0,.45,[69,74,78],'a','a'),(24.5,.45,[71,74,78],'a','a'),(25.0,.95,[71,76,80,83],'o','a')): add(cho,t,choir(L+[m-12 for m in L[:2]],d,a,b),1)
for t,d,L in((13.0,1.0,[62,66,69]),(14.0,1.0,[61,64,69]),(15.0,1.0,[61,66,69]),(16.0,1.0,[62,66,69]),(17.0,1.05,[62,65,71])): add(chs,t,choir(L,d,'u','o',8,.35,.5,0),1)
add(chx,18.4,choir([57,58,64,65],3.7,'u','a',7,1.6,.02,0,-1.6)*np.interp(np.linspace(0,1,int(3.72*SR)),[0,.4,1],[.1,.5,1]),1); add(chx,20.0,choir([70,71,77],2.05,'o','a',6,1.2,.02,0,1.3),.8)
# ---------- batterie
def kick(): t=tvec(.42); f=48+130*np.exp(-t/.022)+40*np.exp(-t/.006); x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.13)+bq('band',[2500,6500],noise(len(t)),1)*np.exp(-t/.005)*.9; return np.tanh(x*1.7)*.75
def snare(): t=tvec(.42); x=(np.sin(2*np.pi*np.cumsum(180+70*np.exp(-t/.012))/SR)*np.exp(-t/.08)+.55*np.sin(2*np.pi*322*t)*np.exp(-t/.05)); nz=bq('high',1300,noise(len(t)),1); return np.tanh((x*.85+nz*(np.exp(-t/.10)*.42+np.exp(-t/.012)*.6))*1.5)*.7
def tom(f): t=tvec(.7); x=np.sin(2*np.pi*np.cumsum(f*(1+.55*np.exp(-t/.03)))/SR)*np.exp(-t/.2)+.3*np.sin(2*np.pi*np.cumsum(f*1.59*(1+.3*np.exp(-t/.03)))/SR)*np.exp(-t/.09)+bq('band',[800,5000],noise(len(t)),1)*np.exp(-t/.012)*.7; return np.tanh(x*1.4)*.7
MET=np.array([263.,400,421,474,587,845,1123,1371,1743,2117,2689,3331])
def metal(d,hp,dec,seed,br=.35):
    r=np.random.default_rng(seed); t=tvec(d); x=sum(np.sign(np.sin(2*np.pi*f*t+r.uniform(0,6)))*r.uniform(.4,1) for f in MET*r.uniform(1.5,2.4)); x=x/6*(1-br)+r.standard_normal(len(t))*br*1.6; return bq('high',hp,x,3)*sum(a*np.exp(-t/q) for a,q in dec)*np.minimum(1,t/.0008)
HH=[metal(.14,7000,[(1,.024)],s) for s in range(4)]; HO=metal(.5,6500,[(1,.17)],9); CR=[metal(2.8,2600,[(.75,.9),(.8,.12)],s,.55) for s in(11,12,13)]; K=kick(); S=[snare() for _ in range(3)]; TM=[tom(f) for f in(165,135,105,82)]
drum=buf(); snr=buf(); cym=buf(); KL=[]; SL=[]
def k(t,v=1): add(drum,t,K,v); KL.append(round(t,3)) if v>.5 else None
def s(t,v=1): add(snr,t,S[int(t*8)%3],v,.04); SL.append(round(t,3)) if v>.6 else None
def h(t,v=.5,o=False): add(cym,t,HO if o else HH[int(t*16)%4],v*.5,.35)
def cr(t,v=1,p=-.4): add(cym,t,CR[int(t*3)%3],v*.42,p)
def tm(t,j,v=1): add(drum,t,TM[j],v,[.5,.15,-.2,-.5][j])
def clap(t,v=.5):
    for z in range(4): add(snr,t+z*.010,bq('band',[900,3400],noise(int(.1*SR)),1)*np.exp(-tvec(.1)/.022),v*.55,(-.6,.6,-.2,.3)[z])
k(7.0,1.2); s(7.0,1.1); cr(7.0,1.2); cr(7.0,1,.5)
for i,j in enumerate([0,0,1,1,2,3]): tm(7.5+i*SX,j,.7+.06*i)
s(7.5+3*SX,.6)
def beat(t,n,sn):                       # un temps ternaire
    k(t,1 if not sn else .8); h(t,.6); h(t+2*ST,.5,sn)
    if sn: s(t,1.05); clap(t)
    if n%2==1: k(t+2*ST,.85)
for i in range(8): beat(8+i*.5,i,i%2==1)
for t,p in((8,-.4),(8,.5),(10,-.4),(11.0,.4)): cr(t,1.15 if t==8 else .8,p)
for i in range(3): tm(11.5+i*ST+SX,[0,1,2][i],.7)
for t in(12.0,12+2*ST,12.5): k(t,1.1); s(t,1.0); cr(t,.55 if t<12.5 else .35)
k(22+2*ST,1.2); s(22+2*ST,1.1)
for i in range(4): beat(22.5+i*.5,i,i%2==1)
cr(22.5,1.3); cr(22.5,1.2,.5); cr(23.5,.8,.4); cr(24.0,.6)
for i in range(18): x=i/18; s(24.5+i*SX,.45+.5*x); (k(24.5+i*SX,.8) if i%3==0 else None); (tm(24.5+i*SX,(i//3)%4,.45+.4*x) if i>5 else None)
cr(24.5,.9,.4); cr(25.5,.9); k(26.0,1.3); s(26.0,1.0)
dr_room=conv(drum+snr*.6+cym*.4,ROOM); drums=drum*.95+snr*.85+conv(snr,GATE)*.62+cym*.55+dr_room*.35
# ---------- le disque qui repart à l'envers, puis ralentit : on relit la musique de 16 à 18 s à une autre vitesse
def warp(x,det=0.0):
    out=x.copy(); a,b=int(18*SR),int(22*SR); n=b-a; q=np.arange(n)/SR
    sp=np.where(q<2,-np.interp(q,[0,.05,.12,1.6,2],[0,-.5,1,.96,.8]),0)                 # coup de scratch, puis marche arrière
    sp=np.where(q>=2,np.interp(q,[2,2.15,3.2,4],[-.8,.55,.36,.10]),sp)*2**(det*np.clip(q/2.2,0,1)/12)*(1+.012*np.sin(2*np.pi*.9*q)*np.clip(q,0,1))
    pos=17.98*SR+np.cumsum(sp); src=np.arange(N)
    for c in range(x.shape[0]): out[c,a:b]=np.interp(pos,src,x[c])
    return out
st2=lambda x,p:np.vstack([x*np.sqrt((1-p)/2)*1.414,x*np.sqrt((1+p)/2)*1.414])
G1=warp(st2(g1,-.45)); G2=warp(st2(g2,.5),-1.7); GB=warp(st2(gb,0)); softp=pia.copy(); softp[:,:int(12.9*SR)]=0; softp[:,int(18.0*SR):]=0; hardp=pia-softp; SP=warp(softp); CS_=chs.copy(); CS_[:,int(18.0*SR):int(18.6*SR)]=0; CHS=warp(CS_)
# ---------- bruitages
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
TOUR=29/16; vin=buf(); vin[0]+=circ(lambda x:bq('band',[500,7000],x,1),noise(N))*.010; vin[1]+=circ(lambda x:bq('band',[500,7000],x,1),noise(N))*.010; vin+=circ(lambda x:bq('low',90,x,2),noise(N))*.05
for i in rng.uniform(.02,28.98,520): add(vin,i,bq('band',[900,8000],np.concatenate([noise(12),np.zeros(150)]),1),rng.uniform(.04,.30)**1.3,rng.uniform(-.5,.5))
for i in range(16):
    for o,g_ in((0,.42),(.07,.2),(.9,.26)): add(vin,i*TOUR+.35+o,bq('band',[700,5000],np.concatenate([noise(26),np.zeros(300)]),1),g_,.15)
vg=np.interp(tt,[0,3.6,6.2,7.6,14.2,15.2,18,20,21.95,22,26.05,26.6,29],[1,1,.35,0,0,.55,.55,.5,.3,0,0,1,1]); vin*=vg
# 0-4 : la porte s'agite
hm=lambda d,f:np.tanh(sum(a*np.sin(2*np.pi*f*m*tvec(d)+p) for m,a,p in((1,1,0),(1.007,.8,1),(2,.35,.4),(3.01,.2,2)))*.8)
n=int(5.4*SR); F(1.6,hm(5.4,41)*np.interp(np.arange(n)/SR,[0,2.4,5.2,5.4],[0,.30,1,0]),.50,0,.2)
for t,v in((2.0,.25),(2.35,.3),(2.7,.5),(2.78,.3),(3.05,.55),(3.13,.35),(3.4,.7),(3.47,.5),(3.62,.7),(3.70,.6),(3.8,.85),(3.88,.7)): R(t,creak(.09,60,90,.5)+slam(.16,120)[:int(.09*SR)],v*.55,.05)
# 4-8 : le mécanisme, le plasma, l'aspiration
F(4.0,clunk(58,1.4,.9),.9,.05,.6); F(4.0,boom(1.6,52),.55); F(4.04,crackle(.8,240,1,.3),.4,0,.4)
def zap(d,seed):
    r=np.random.default_rng(seed); n=int(d*SR); q=np.arange(n)/SR; f=np.interp(q,np.linspace(0,d,8),r.uniform(70,150,8)); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); x=bq('band',[800,8000],x,1)+.5*bq('high',3000,noise(n),1)*(np.sin(2*np.pi*np.cumsum(f)/SR)>.3); return x*np.interp(q,np.linspace(0,d,14),np.r_[0,r.uniform(.1,1,12),0])
for i,(t,d,p) in enumerate(((4.05,.5,-.6),(4.35,.4,.7),(4.7,.6,-.8),(5.0,.4,.6),(5.35,.5,-.5),(5.6,.7,.8),(6.0,.6,-.7),(6.35,.6,.5),(6.7,.8,-.3),(7.1,.5,.7))): F(t,zap(d,i),.16+.012*i,p,.5)
q=tvec(3.0); el=sum(np.sin(2*np.pi*np.cumsum(f*2**(1.5*(q/3)**2))/SR+j)*a for j,(f,a) in enumerate(((82.4,.8),(123.5,.5),(164.8,.5),(247.4,.35),(330.6,.25)))); el=np.tanh(el*(.4+1.4*(q/3)**2))*(q/3)**1.6*env(len(q),.01,.01); F(4.0,np.vstack([el*(.7+.3*np.sin(2*np.pi*q*(2+q*2))),el*(.7-.3*np.sin(2*np.pi*q*(2+q*2)))]),.95,0,.3)
for t,f in((5.17,120),(5.33,104),(5.5,70)): F(t,clunk(f,1.2,.7),.62,.18,.6)
F(5.5,boom(1.0,60),.4); F(5.55,creak(1.4,26,70),.32,.0,.7); F(5.5,sweepn(2.4,260,3200,.9,np.interp(np.linspace(0,1,int(2.4*SR)),[0,.62,.66,1],[0,1,.35,0])),1.25,0,.4)
F(7.0,boom(1.8,50),.6); F(7.42,sweepn(.75,3800,300,1.1),.5,0,.6)
# 8-13 : cinq mondes, cinq voix ; et une porte en retard
def latch(v=1): return clunk(170,v,.3)
def desert(): d=1.1; x=sweepn(d,500,900,1.4)*.9; q=tvec(d); return x+(np.sin(2*np.pi*110*q)+.7*np.sin(2*np.pi*165.6*q))*np.sin(np.pi*q/d)*.35
def foret():
    d=1.1; out=np.zeros(int(d*SR))
    for i in range(16): t0=rng.uniform(0,.85); L=tvec(.12); x=np.sin(2*np.pi*np.cumsum(np.linspace(*rng.uniform(700,3600,2),len(L)))/SR+2*np.sin(2*np.pi*rng.uniform(40,140)*L))*np.sin(np.pi*L/.12); a=int(t0*SR); out[a:a+len(x)]+=x*rng.uniform(.3,.8)
    return out
def ocean(): d=1.3; q=tvec(d); return bq('low',2600,noise(len(q)),1)*np.interp(q,[0,.18,.5,d],[0,1,.55,0])*1.2+sweepn(d,3000,700,1)*.6
def geant(): d=1.9; q=tvec(d); f=np.interp(q,[0,.4,1.0,d],[92,150,118,60])*(1+.012*np.sin(2*np.pi*4*q)); ph=2*np.pi*np.cumsum(f)/SR; x=sum(np.sin(ph*k_)/k_**1.1 for k_ in(1,2,3,4,5,7)); return peak(x,480,8,2)*np.sin(np.pi*q/d)**.7*.6
def ballon():
    d=.55; q=tvec(d); f=np.interp(q,[0,.1,.22,.35,d],[620,980,760,1250,900])*(1+.05*np.sin(2*np.pi*47*q)); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR)*(.5+.5*np.sign(np.sin(2*np.pi*39*q)))*np.sin(np.pi*q/d)**.5; x=bq('band',[600,4200],x,1); p=noise(int(.03*SR))*np.exp(-np.arange(int(.03*SR))/SR/.004)*2.2; a=int(.42*SR); x[a:a+len(p)]+=p; return x
for t,x,p,g_ in((8.5,desert(),-.75,.55),(9.5,foret(),.75,.45),(10.5,ocean(),-.8,.60),(11.5,geant(),.8,.55),(12.0,ballon(),-.6,.42)): F(t-.02,latch(.8),.5,p,.4); F(t,x,g_,p,.9); F({8.5:9.5,9.5:10.5,10.5:11.5,11.5:12+2*ST,12.0:12.5}[t],slam(.5,95),.4,p,.6)
def pouet(): d=.30; q=tvec(d); f=np.interp(q,[0,.04,.2,d],[190,233,228,170]); x=signal.sawtooth(2*np.pi*np.cumsum(f)/SR); w=np.interp(q,[0,.12,d],[500,1500,420]); lo=bq('low',900,x,2); return np.tanh((reso(lo,650,2)*1.5+lo*.6)*1.6)*env(len(q),.012,.06)
F(12.70,creak(.24,70,190,.8),.6,.45,.3); F(12.80,latch(.7),.45,.45,.4); F(12.84,pouet(),.42,.45,.5)
F(12.92,sweepn(.5,300,900,1),.12,0,1); F(13.02,creak(.22,150,60,.4),.35,.45,.4); F(13.27,latch(.35),.3,.45,.6)      # elle se referme, gênée
# 13-18 : la porte blanche, la brise, le soir
F(13.86,clunk(330,.5,.2),.35,0,.5); F(13.95,creak(.8,18,34,.5),.10,0,.6)
q=tvec(6.0); F(14.0,np.vstack([bq('band',[300,1600],noise(len(q)),1)*(.6+.4*np.sin(2*np.pi*.31*q+c)) for c in(0,2)])*np.interp(q,[0,1,5.96,6.0],[0,1,1,0]),.055,0,.3)
for t0 in(14.7,15.6,16.9,17.35):
    for j in range(rng.integers(2,4)): L=tvec(.09); F(t0+j*.13,np.sin(2*np.pi*np.cumsum(np.linspace(3300+rng.uniform(-300,500),4100,len(L))+140*np.sin(2*np.pi*30*L))/SR)*np.sin(np.pi*L/.09),.020,rng.uniform(-.7,.7),1)
# 18-22 : ça se fend
L=tvec(.32); F(17.98,bq('band',[500,5200],noise(len(L)),1)*np.abs(np.sin(2*np.pi*np.interp(L,[0,.32],[7,3])*L))*np.interp(L,[0,.02,.32],[0,1,0]),.55,0,.3)
F(19.2,ting(2350,1,1.3)[::-1]*.8,.22,.6,.8); F(20.0,sweepn(.18,1800,300,1),.35,-.2,.5)
n=int(4.0*SR); q=np.arange(n)/SR; F(18.0,(np.sin(2*np.pi*33*q+1.6*np.sin(2*np.pi*.7*q))+.6*np.sin(2*np.pi*46.7*q)+bq('low',90,noise(n),1)*1.2)*(q/4)**1.7*env(n,.01,.004),.62,0,.2)
CRK=[19.5,19.95,20.3,20.6,20.85,21.05,21.22,21.37,21.5,21.62,21.72,21.81,21.89,21.95]
def crk(v=1):
    x=np.zeros(int(.6*SR))
    for o in np.cumsum(rng.exponential(.012,14)): a=int(o*SR); y=bq('band',[1500,11000],noise(900),1)*np.exp(-np.arange(900)/110)*rng.uniform(.3,1); m=min(900,len(x)-a); x[a:a+m]+=y[:m] if m>0 else 0
    g_=ting(rng.uniform(2800,6200),.5,.5); x[:len(g_)]+=g_; return x*v
for i,t in enumerate(CRK): F(t,crk(),.24+.022*i,(-1)**i*rng.uniform(.3,.95),.7)
# 22,33 : l'onde de choc ; verre, déchirures, claquements en chaîne
F(22+2*ST,boom(3.2,38),1.15,0,.5); F(22+2*ST,crackle(1.6,300,1,.5),.6,0,.5)
for i in range(110): F(22.35+rng.exponential(.55),ting(rng.uniform(2200,7200),rng.uniform(.4,1),.45),.10,rng.uniform(-1,1),.5)
for t,p in((22.6,-1),(23.1,1),(23.9,-1)): F(t,panmove(sweepn(.55,3600,420,1.5),p,-p),.42,0,.5)
for i in range(34): F(23.5+i*.032,ting(2600*2**(SC[i%7]/12+(i//7)*.25),.5,.7),.055,.55-i*.012,1.2)     # la bleue s'en va en poussière dorée
F(23.95,panmove(sweepn(.7,500,2600,1.2,np.interp(np.linspace(0,1,int(.7*SR)),[0,.8,.9,1],[0,1,.5,0])),0,-.8),.6); 
SLAM=[]; t0=24.2
for i in range(15): SLAM.append(round(t0,3)); t0+=max(.055,.21*.885**i)
for i,t in enumerate(SLAM): F(t,slam(.8,62+i*3),.42+.018*i,(-1)**i*.75*(1-i/22),.8); F(t+.004,clunk(240-i*6,.6,.3),.25,(-1)**i*.7,.5)
F(24.0,sweepn(2.02,260,4200,.9,np.interp(np.linspace(0,1,int(2.02*SR)),[0,.8,.985,1],[0,.7,1,0])),.55,0,.3)
F(26.0,slam(1.5,48),1.0,0,.9); F(26.0,boom(2.8,36),1.0,0,.4); R(26.0,slam(1.2,85),.8)
# 26-29 : ce qui flottait retombe
for t,f,g_,p in((26.32,900,.22,.4),(26.40,1500,.14,-.3),(26.47,2300,.12,.2),(26.55,1200,.12,-.5),(26.62,2500,.07,.25),(26.72,2550,.05,.27),(26.80,2600,.035,.28)): R(t,ting(f,.7,.16)+slam(.25,190)[:int(.16*SR)],g_,p)
n=int(2.2*SR); F(28.1,hm(2.2,41)*np.interp(np.arange(n)/SR,[0,.8,1.1,2.2],[0,1,.9,0]),.06,0,.2)
# ---------- mixage
def nrm(x,a,b): return 1/np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())
leads=np.vstack([lead1*.95,lead1*.42])+np.vstack([lead2*.40,lead2*.92])*.9
g_=dict(rhy=nrm(rhy,8,12)*dB(-20),bass=nrm(np.vstack([bass]*2),8,12)*dB(-19),dr=nrm(drums,8,12)*dB(-15.8),ld=nrm(leads,8,12)*dB(-18),pi=nrm(hardp,8,12)*dB(-23),br=nrm(bra,8,12)*dB(-21.5),ch=nrm(cho,8.5,12)*dB(-23),cl=nrm(G1,14,16)*dB(-22),sp=nrm(SP,14,18)*dB(-28),cs=nrm(CHS,14,18)*dB(-31),cx=nrm(chx,20.5,22)*dB(-22),fi=1/np.sqrt((fin_[int(26*SR):int(27*SR)]**2).mean())*dB(-22),lo=1/np.sqrt((loin[int(27.5*SR):int(28.5*SR)]**2).mean())*dB(-26.5))
c_in=np.interp(tt,[0,.4,3.6,12.9,13.0,18,20,29],[1.0,1.0,.85,.85,1,1,.9,1])
G1*=g_['cl']*np.where(tt<8,1.0,1); G2*=nrm(G2,15.3,17.5)*dB(-21.5); GB*=nrm(GB,13,16)*dB(-26)
B2=np.vstack([bass]*2)*g_['bass']; soft=np.where((tt>12.9)&(tt<18),dB(1),1); B2=B2*soft; B2[:,int(18*SR):int(22*SR)]=0
STEMS=dict(guitares=rhy*g_['rhy'],basse=B2,batterie=drums*g_['dr'],solistes=leads*g_['ld'],piano=hardp*g_['pi']+SP*g_['sp'],cuivres=bra*g_['br'],choeurs=cho*g_['ch']+CHS*g_['cs'],inquiets=chx*g_['cx'],rouge=G1*c_in,bleue=G2,lit=GB,dernier=np.vstack([fin_]*2)*g_['fi'])
mus=sum(STEMS.values()); ld=delay(lead1+lead2*.6,.3333,.40)*g_['ld']
send=STEMS['solistes']*.28+STEMS['cuivres']*.18+STEMS['choeurs']*.6+STEMS['inquiets']*.5+STEMS['rouge']*.55+STEMS['bleue']*.65+STEMS['lit']*.5+STEMS['piano']*.16+STEMS['dernier']*1.0+snr*g_['dr']*.10
FXG=.36; hall=conv(send,HALL)*.55+conv((STEMS['rouge']+STEMS['bleue'])*.25+STEMS['solistes']*.10,PLATE); fxh=conv(fxr,HALL)*FXG*.5
loS=np.vstack([circ(lambda x:bq('low',1900,bq('high',260,x,1),2),loin)]*2)*g_['lo']; far=conv(loS,HALL)*.9+loS*.05                      # derrière la porte : presque plus que la réverbération
mix=mus+ld*.38+hall+fx*FXG+fxh
# coupures voulues : l'arrêt de 12,62 s (la porte en retard), le silence de 22 s, la porte qui se referme à 26 s
G=lambda P:np.interp(tt,[p[0] for p in P],[p[1] for p in P])
m1=mus+ld*.38+hall; m1=m1*G([(0,1),(12.62,1),(12.655,.10),(12.93,.10),(12.99,1),(29,1)]); alls=m1+fx*FXG+fxh
alls=alls*G([(0,1),(21.985,1),(22.0,0),(22.325,0),(22+2*ST-.001,1),(29,1)])
# à 26 s la porte claque : tout ce qui vient de l'autre côté passe derrière elle
o=26.012; beh=np.vstack([circ(lambda x:bq('low',240,x,2),alls[c]-STEMS['dernier'][c]) for c in(0,1)]); w=G([(0,0),(o,0),(o+.03,1),(28.4,1),(29,0)]); dern=STEMS['dernier']+conv(STEMS['dernier'],HALL)*.75; keep=np.where(tt>o,1,0)
alls=alls*(1-w)+(beh*.35+dern+fx*FXG*G([(0,0),(26.0,1),(26.9,.6),(29,1)])*.8)*w
mix=alls+vin*.95+conv(vin,SMALL)*.16+fxb*FXG*1.2+conv(fxb,SMALL)*FXG*.5+far
auto=G([(0,1.30),(3.9,1.30),(4.0,1.05),(6.9,1.0),(7.0,1),(12.6,1),(13,1.25),(18,1.25),(21.9,1.1),(22.3,1),(26,1),(26.4,1.25),(29,1.30)]); mix*=auto
mix=np.vstack([circ(lambda x:peak(peak(bq('high',28,x,2),240,-2,.8),8500,3.5,.6),mix[c]) for c in(0,1)]); mix/=np.abs(mix).max()
drive=float(sys.argv[1]) if len(sys.argv)>1 else 1.9; mix=np.tanh(mix*drive*.72)/np.tanh(max(1,drive*.72))
tri=np.concatenate([mix,mix,mix],1); l_,r_=tri[0].copy(),tri[1].copy(); lib.limiter(l_,r_,len(l_),.82,96,.00025); mix=np.vstack([l_,r_])[:,N:2*N]
PAD=int(.25*SR); out=np.concatenate([mix[:,-PAD:],mix,mix[:,:PAD]],1)            # 0,25 s de marge de chaque côté : la boucle est prise au milieu, sans trou d'encodage
wavfile.write('mix.wav',SR,(out.T*32767).astype(np.int16)); np.save('/tmp/os_mix.npy',mix.astype(np.float32))
rms=lambda x,a,b:20*np.log10(np.sqrt((x[:,int(a*SR):int(b*SR)]**2).mean())+1e-9)
print(' '.join('%.1f:%d'%(a,rms(mix,a,a+.5)) for a in np.arange(0,29,.5))); print('crête',np.abs(mix).max(),'couture',np.abs(mix[:,0]-mix[:,-1]).max())
STEMS['solo_g1']=np.vstack([lead1]*2)*g_['ld']; STEMS['solo_g2']=np.vstack([lead2]*2)*g_['ld']; STEMS['bruitages']=fx*FXG; STEMS['vinyle']=vin*.55; STEMS['loin']=far; STEMS['hall']=hall
for nm,x in STEMS.items(): print('%-10s'%nm,[round(rms(x,a,b),1) for a,b in((0,4),(4,7),(8,12),(14,18),(18,20),(20,22),(22.5,24),(24,26),(26,27.4),(27.5,29))])
json.dump({'kick':sorted(set(KL)),'snare':sorted(set(SL)),'slam':SLAM,'crack':CRK,'rouge':[[round(t,3),m] for t,m,d,a in c1 if a>.8],'bleue':[[round(t,3),m] for t,m,d,a in c2]},open('reperes.json','w'))
