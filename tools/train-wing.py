#!/usr/bin/env python3
"""Rete surrogata della galleria del vento (assets/js/wing.js): dati, addestramento, prova, esportazione.

    pip install numpy jax && python3 tools/train-wing.py

Dati: 24.000 profili NACA a 4 cifre risolti con un metodo a pannelli (100 pannelli, sorgenti + vortice, Kutta).
20.000 per addestrare, 4.000 tenuti da parte. Rete: blocchi residui con LayerNorm e GELU, come CFDSurrogate di
CFDML ma con 48 unità e 2 blocchi (11.699 pesi). Uscite: Cl, Cm a un quarto di corda, ln(-Cp minimo).
Esecuzione del 22/12/2026, sui 4.000 profili di prova: Cl R² 0,999997, errore massimo 0,0143, medio 0,0009.
Limiti: fluido senza viscosità, quindi niente resistenza e niente stallo.
"""
import json, os
import numpy as np, jax, jax.numpy as jnp
HERE = os.path.dirname(os.path.abspath(__file__))

N=100
def foil(m,p,t,n=N):
    # contour from trailing edge, lower side, leading edge, upper side (clockwise), closed trailing edge
    b=np.linspace(0,np.pi,n//2+1); x=0.5*(1-np.cos(b))
    m,p,t=[np.atleast_1d(a)[:,None] for a in (m,p,t)]
    yt=5*t*(0.2969*np.sqrt(x)-0.1260*x-0.3516*x**2+0.2843*x**3-0.1036*x**4)
    yc=np.where(x<p,m/p**2*(2*p*x-x**2),m/(1-p)**2*((1-2*p)+2*p*x-x**2))
    dy=np.where(x<p,2*m/p**2*(p-x),2*m/(1-p)**2*(p-x)); th=np.arctan(dy)
    xu,yu=x-yt*np.sin(th),yc+yt*np.cos(th); xl,yl=x+yt*np.sin(th),yc-yt*np.cos(th)
    X=np.concatenate([xl[:,::-1],xu[:,1:]],1); Y=np.concatenate([yl[:,::-1],yu[:,1:]],1)
    X[:,0]=X[:,-1]=1; Y[:,0]=Y[:,-1]=0
    return X,Y
def solve(m,p,t,al,n=N):
    X,Y=foil(m,p,t,n); al=np.atleast_1d(al)[:,None]
    dx,dy=np.diff(X),np.diff(Y); L=np.hypot(dx,dy); xc,yc=(X[:,1:]+X[:,:-1])/2,(Y[:,1:]+Y[:,:-1])/2
    s,c=dy/L,dx/L
    rx=xc[:,:,None]-X[:,None,:-1]; ry=yc[:,:,None]-Y[:,None,:-1]; rx2=xc[:,:,None]-X[:,None,1:]; ry2=yc[:,:,None]-Y[:,None,1:]
    lnr=0.5*np.log((rx2**2+ry2**2)/(rx**2+ry**2))
    be=np.arctan2(ry2*rx-rx2*ry, rx2*rx+ry2*ry); i=np.arange(n); be[:,i,i]=np.pi
    sij=s[:,:,None]*c[:,None,:]-c[:,:,None]*s[:,None,:]; cij=c[:,:,None]*c[:,None,:]+s[:,:,None]*s[:,None,:]
    An=(sij*lnr+cij*be)/(2*np.pi); Bn=(cij*lnr-sij*be)/(2*np.pi)   # normal: source, vortex
    At=(sij*be-cij*lnr)/(2*np.pi); Bt=(sij*lnr+cij*be)/(2*np.pi)   # tangential
    M=np.zeros((len(X),n+1,n+1)); M[:,:n,:n]=An; M[:,:n,n]=Bn.sum(2)
    M[:,n,:n]=At[:,0]+At[:,-1]; M[:,n,n]=Bt[:,0].sum(1)+Bt[:,-1].sum(1)
    R=np.zeros((len(X),n+1)); R[:,:n]=s*np.cos(al)-c*np.sin(al); R[:,n]=-(c[:,0]*np.cos(al[:,0])+s[:,0]*np.sin(al[:,0]))-(c[:,-1]*np.cos(al[:,0])+s[:,-1]*np.sin(al[:,0]))
    q=np.linalg.solve(M,R[...,None])[...,0]
    Vt=c*np.cos(al)+s*np.sin(al)+np.einsum('bij,bj->bi',At,q[:,:n])+q[:,n:]*Bt.sum(2); Cp=1-Vt**2
    fx=(Cp*dy).sum(1); fy=-(Cp*dx).sum(1); a=al[:,0]
    # contour is clockwise: outward normal = (-dy, dx)/L ; force = -Cp n
    fx=(Cp*dy).sum(1); fy=(-Cp*dx).sum(1)
    cl=fy*np.cos(a)-fx*np.sin(a); cd=fx*np.cos(a)+fy*np.sin(a)
    cm=(-Cp*dx*(-(xc-0.25)) + (-Cp*(-dy))*yc).sum(1)
    clg=2*q[:,n]*L.sum(1)
    return cl,cm,Cp,clg,cd,xc,yc
r=np.radians
for (m,p,t,a) in [(0,.4,.12,0),(0,.4,.12,5),(.02,.4,.12,0),(.02,.4,.12,5),(.04,.4,.15,8)]:
    o=solve(m,p,t,r(a)); print(m,p,t,a,'Cl(pressure) %.4f Cl(circulation) %.4f Cm %.4f Cd %.5f Cpmin %.3f'%(o[0][0],o[3][0],o[1][0],o[4][0],o[2].min()))


for n in (100,200,400):
    o=solve(.02,.4,.12,r(5),n); print('grid',n,o[0][0],o[1][0],o[2].min())
rng=np.random.default_rng(7); K=24000
P=np.c_[rng.uniform(0,.06,K),rng.uniform(.2,.6,K),rng.uniform(.06,.21,K),rng.uniform(-6,12,K)]
Yv=[]
for k in range(0,K,400):
    q=P[k:k+400]; o=solve(q[:,0],q[:,1],q[:,2],r(q[:,3])); Yv.append(np.c_[o[0],o[1],np.log(-o[2].min(1))])
Yv=np.concatenate(Yv); assert np.isfinite(Yv).all()
F=lambda P: np.c_[P[:,0]/.06*2-1,(P[:,1]-.4)/.2,(P[:,2]-.135)/.075,(P[:,3]-3)/9].astype('f4')
tr=slice(0,20000); te=slice(20000,K); mu,sd=Yv[tr].mean(0),Yv[tr].std(0); Xn=F(P); Yn=((Yv-mu)/sd).astype('f4')
H=48
def init(key):
    ks=iter(jax.random.split(key,20)); lin=lambda a,b:[jax.random.normal(next(ks),(b,a))*np.sqrt(2/a)*.7,jnp.zeros(b)]
    ln=lambda:[jnp.ones(H),jnp.zeros(H)]
    return dict(proj=lin(4,H),blocks=[[lin(H,H),ln(),lin(H,H),ln()] for _ in range(2)],h1=lin(H,32),h2=lin(32,3))
L=lambda w,x: x@w[0].T+w[1]
def LN(w,x): m=x.mean(-1,keepdims=True); v=((x-m)**2).mean(-1,keepdims=True); return (x-m)/jnp.sqrt(v+1e-5)*w[0]+w[1]
g=lambda x: jax.nn.gelu(x,approximate=False)
def net(w,x):
    x=g(L(w['proj'],x))
    for b in w['blocks']: x=g(x+LN(b[3],L(b[2],g(LN(b[1],L(b[0],x))))))
    return L(w['h2'],g(L(w['h1'],x)))
w=init(jax.random.PRNGKey(3)); npar=sum(a.size for a in jax.tree.leaves(w)); print('params',npar)
loss=lambda w,x,y: jnp.mean((net(w,x)-y)**2)
@jax.jit
def step(w,m,v,i,x,y,lr):
    l,gr=jax.value_and_grad(loss)(w,x,y); m=jax.tree.map(lambda a,b:.9*a+.1*b,m,gr); v=jax.tree.map(lambda a,b:.999*a+.001*b*b,v,gr)
    w=jax.tree.map(lambda p,a,b:p-lr*(a/(1-.9**i))/(jnp.sqrt(b/(1-.999**i))+1e-8),w,m,v); return w,m,v,l
m_=jax.tree.map(jnp.zeros_like,w); v_=m_; S=30000; Xt,Yt=jnp.array(Xn[tr]),jnp.array(Yn[tr])
for i in range(1,S+1):
    ix=rng.integers(0,20000,256); lr=2e-3*.5*(1+np.cos(np.pi*i/S))*min(1,i/500)
    w,m_,v_,l=step(w,m_,v_,float(i),Xt[ix],Yt[ix],lr)
    if i%6000==0: print(i,float(l),flush=True)
pr=np.array(net(w,jnp.array(Xn[te])))*sd+mu; tv=Yv[te]
for j,nm in enumerate(['Cl','Cm','ln(-Cpmin)']):
    e=pr[:,j]-tv[:,j]; print(nm,'R2 %.6f  max|e| %.5f  p99 %.5f mean|e| %.5f'%(1-(e**2).sum()/((tv[:,j]-tv[:,j].mean())**2).sum(),abs(e).max(),np.quantile(abs(e),.99),abs(e).mean()))


order=[w['proj'][0],w['proj'][1]]
for b in w['blocks']: order+= [b[0][0],b[0][1],b[1][0],b[1][1],b[2][0],b[2][1],b[3][0],b[3][1]]
order+=[w['h1'][0],w['h1'][1],w['h2'][0],w['h2'][1]]
flat=np.concatenate([np.concatenate([mu,sd]).astype('<f4')]+[np.array(a,dtype='<f4').ravel() for a in order]); flat.tofile(os.path.join(HERE,'../assets/data/wing-net.bin')); print(flat.size, npar+6)
q=P[20000:20040]; o=solve(q[:,0],q[:,1],q[:,2],r(q[:,3])); n_=np.array(net(w,jnp.array(F(q))))*sd+mu
json.dump(dict(p=q.tolist(),cl=o[0].tolist(),cm=o[1].tolist(),cpmin=o[2].min(1).tolist(),net=n_.tolist(),cp0=o[2][0].tolist()),open(os.path.join(HERE,'wing-test.json'),'w'))
e=abs(pr[:,0]-tv[:,0]); print('share |dCl|<0.005', (e<.005).mean(), 'max at', P[te][e.argmax()])

