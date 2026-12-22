// Cordes vibrantes (Karplus-Strong étendu), calcul rapide
#include <math.h>
#include <stdlib.h>
#include <string.h>
static unsigned s_; static float rn(){ s_ = s_*1664525u + 1013904223u; return (int)s_ / 2147483648.0f; }
// une corde pincée : freq, t60, brillance de l'attaque, position du médiator, amortissement (paume)
void pluck(double*out,int n,double sr,double f,double t60,double bright,double pos,double loopb,int seed,double amp){
  s_=seed*7919u+17u; int N=(int)(sr/f)+8; double L=sr/f-(1-loopb); float*d=calloc(N+4,4); int M=(int)L+1; float*e=calloc(M+2,4);
  double lp=0; for(int i=0;i<M;i++){ double x=rn(); lp+=bright*(x-lp); e[i]=lp; }
  int pp=(int)(pos*M); if(pp<1)pp=1; double mean=0; for(int i=0;i<M;i++){ double v=e[i]-e[(i-pp+M)%M]; d[i]=v; mean+=v; } mean/=M; for(int i=0;i<M;i++) d[i]-=mean;
  double g=pow(10,-3.0/(f*t60)); double y1=0; int w=M; int size=N+4; double sm=0;
  double D=L; 
  for(int i=0;i<n;i++){ double rp=w-D; while(rp<0)rp+=size; int a=(int)rp; double fr=rp-a; int b=(a+1)%size; a%=size; double x=d[a]*(1-fr)+d[b]*fr;
    double y=g*(loopb*x+(1-loopb)*y1); y1=x; d[w]=y; w++; if(w>=size)w=0; out[i]+=amp*x; }
  free(d);free(e); }
// corde solo : hauteur variable dans le temps (bends, vibrato), attaques multiples, tenue par larsen
void lead(double*out,int n,double sr,const double*fq,const double*exc,const double*gain,double loopb){
  int size=4096; double*d=calloc(size,8); int w=0; double y1=0,lp=0;
  for(int i=0;i<n;i++){ double L=sr/fq[i]-(1-loopb); double rp=w-L; while(rp<0)rp+=size; int a=(int)rp; double fr=rp-a;
    double p0=d[(a-1+size)%size],p1=d[a%size],p2=d[(a+1)%size],p3=d[(a+2)%size];
    double c0=p1,c1=0.5*(p2-p0),c2=p0-2.5*p1+2*p2-0.5*p3,c3=0.5*(p3-p0)+1.5*(p1-p2);
    double x=((c3*fr+c2)*fr+c1)*fr+c0; double y=gain[i]*(loopb*x+(1-loopb)*y1); y1=x; y+=exc[i]; if(y>1.5)y=1.5; if(y<-1.5)y=-1.5; d[w]=y; w=(w+1)%size; out[i]=x; }
  free(d); }
// dents de scie sans repliement (polyBLEP), hauteur variable
void saw(double*out,int n,double sr,const double*fq,double ph,double amp){
  for(int i=0;i<n;i++){ double dt=fq[i]/sr; ph+=dt; if(ph>=1)ph-=1; double v=2*ph-1; if(ph<dt){double t=ph/dt; v-=t+t-t*t-1;} else if(ph>1-dt){double t=(ph-1)/dt; v-=t*t+t+t+1;} out[i]+=amp*v; } }
// limiteur à anticipation
void limiter(double*l,double*r,int n,double thr,int look,double rel){ double g=1; double*mx=malloc(n*8); for(int i=0;i<n;i++){ double a=fabs(l[i]),b=fabs(r[i]); mx[i]=a>b?a:b; }
  double*tg=malloc(n*8); for(int i=0;i<n;i++){ double m=0; for(int k=0;k<look&&i+k<n;k++) if(mx[i+k]>m)m=mx[i+k]; tg[i]=m>thr?thr/m:1; }
  double sm=1; for(int i=0;i<n;i++){ if(tg[i]<g) g+= (tg[i]-g)*0.06; else g+=(tg[i]-g)*rel; double q=g<tg[i]?g:g; l[i]*=q; r[i]*=q; if(l[i]>thr)l[i]=thr; if(l[i]<-thr)l[i]=-thr; if(r[i]>thr)r[i]=thr; if(r[i]<-thr)r[i]=-thr; } free(mx);free(tg); }
