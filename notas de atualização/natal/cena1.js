// Base: ferramentas de pintura, neve, árvores e pisos.
const K=2,W=1600,HH=900;const cv=document.createElement('canvas');cv.width=W*K;cv.height=HH*K;document.body.append(cv);const c=cv.getContext('2d');c.scale(K,K)
let seed=2412;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647},rr=(a,b)=>a+rnd()*(b-a),pick=a=>a[Math.floor(rnd()*a.length)]
const T=Math.PI*2
const shade=(h,k)=>{const n=parseInt(h.slice(1),16);const f=v=>Math.max(0,Math.min(255,Math.round(k>0?v+(255-v)*k:v*(1+k))));return `rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`}
const shadow=(b=8,x=3,y=5,a=.5)=>{c.shadowColor=`rgba(8,6,14,${a})`;c.shadowBlur=b*K;c.shadowOffsetX=x*K;c.shadowOffsetY=y*K},flat=()=>{c.shadowColor='transparent'}
const rect=(x,y,w,h,r=3)=>{c.beginPath();c.roundRect(x,y,w,h,r)}
const lin=(x,y,w,h,a,b)=>{const g=c.createLinearGradient(x,y,x+w*.4,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g}
// bloco com volume: sombra, degradê, filete claro em cima e escuro embaixo
function box(x,y,w,h,col,r=4,d=1){c.save();if(d)shadow(7*d,2.5*d,4.5*d,.55);rect(x,y,w,h,r);c.fillStyle=lin(x,y,w,h,shade(col,.14),shade(col,-.2));c.fill();flat();c.clip();c.lineWidth=2;c.strokeStyle='rgba(255,255,255,.22)';c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+1);c.lineTo(x+w,y+1);c.stroke();c.strokeStyle='rgba(0,0,0,.32)';c.beginPath();c.moveTo(x+w-1,y);c.lineTo(x+w-1,y+h-1);c.lineTo(x,y+h-1);c.stroke();c.restore()}
function wood(x,y,w,h,col='#8a5430',r=4,vert=h>w){box(x,y,w,h,col,r);c.save();rect(x,y,w,h,r);c.clip();c.globalAlpha=.3;const L=vert?w:h;for(let i=2;i<L;i+=rr(2,4)){c.strokeStyle=rnd()<.5?shade(col,-.4):shade(col,.2);c.lineWidth=rr(.4,.9);c.beginPath();const q=rr(-1.5,1.5);if(vert){c.moveTo(x+i,y);c.bezierCurveTo(x+i+q,y+h*.3,x+i-q,y+h*.6,x+i,y+h)}else{c.moveTo(x,y+i);c.bezierCurveTo(x+w*.3,y+i+q,x+w*.6,y+i-q,x+w,y+i)}c.stroke()}c.restore()}
function ball(x,y,r,col,d=1){c.save();if(d)shadow(4,1.5,2.5,.5);const g=c.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);g.addColorStop(0,shade(col,.5));g.addColorStop(.5,col);g.addColorStop(1,shade(col,-.4));c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,T);c.fill();c.restore()}
const disc=(x,y,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,T);c.fill()}
const ell=(x,y,a,b,f,rot=0)=>{c.fillStyle=f;c.beginPath();c.ellipse(x,y,a,b,rot,0,T);c.fill()}
const glow=(x,y,r,col,a,op='screen')=>{c.save();c.globalCompositeOperation=op;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${col},${a})`);g.addColorStop(.4,`rgba(${col},${a*.45})`);g.addColorStop(1,`rgba(${col},0)`);c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()}
const bulb=(x,y,r,rgb)=>{glow(x,y,r*5,rgb,.75);disc(x,y,r,`rgb(${rgb})`);disc(x-r*.25,y-r*.3,r*.4,'rgba(255,255,255,.85)')}
const LUZ=['255,86,70','255,208,92','92,226,140','110,190,255']
// ---------- neve ----------
{const N=400,M=225,t=document.createElement('canvas');t.width=N;t.height=M;const q=t.getContext('2d'),im=q.createImageData(N,M)
const hs=(x,y,o)=>{const h=Math.sin(x*127.1+y*311.7+o*74.7)*43758.5453;return h-Math.floor(h)},e=t=>t*t*(3-2*t)
const no=(x,y)=>{let v=0,a=.5;for(let o=0;o<5;o++){const s=.018*(1<<o),i=Math.floor(x*s),j=Math.floor(y*s),u=e(x*s-i),w=e(y*s-j);v+=a*((hs(i,j,o)*(1-u)+hs(i+1,j,o)*u)*(1-w)+(hs(i,j+1,o)*(1-u)+hs(i+1,j+1,o)*u)*w);a/=2}return v}
for(let y=0;y<M;y++)for(let x=0;x<N;x++){const l=Math.max(-1,Math.min(1,(no(x,y)-no(x+2,y+2))*7)),v=no(x+90,y),k=(y*N+x)*4;im.data[k]=168+l*48+v*26;im.data[k+1]=188+l*42+v*24;im.data[k+2]=216+l*28+v*18;im.data[k+3]=255}
q.putImageData(im,0,0);c.imageSmoothingQuality='high';c.drawImage(t,0,0,W,HH)}
for(let i=0;i<900;i++)disc(rr(0,W),rr(0,HH),rr(.3,.9),`rgba(255,255,255,${rr(.3,.9)})`)
for(let y=838,k=0;y<900;y+=13,k++)for(let x=756+(k%2)*9;x<842;x+=20)box(x,y,18,11,pick(['#8b94a1','#9aa3af','#7d8693']),4,.3)
const steps=(x,y,a,n)=>{for(let i=0;i<n;i++){const s=i%2?3:-3;ell(x+Math.cos(a)*i*9-Math.sin(a)*s,y+Math.sin(a)*i*9+Math.cos(a)*s,3.4,1.9,'rgba(86,108,146,.5)',a)}}
steps(720,868,Math.PI,24);steps(880,874,0,30)
// ---------- pinheiro visto de cima, agulha por agulha ----------
function pine(x,y,R,o={}){const s=o.snow??1;c.save();c.save();c.filter=`blur(${R*.13*K}px)`;ell(x+R*.2,y+R*.28,R,R*.98,'rgba(22,34,66,.55)');c.restore()
const tiers=6;for(let t=0;t<tiers;t++){const f=1-t/tiers,L=R*(.2+.82*f),n=Math.round(9+f*8),off=rnd()*T
for(let i=0;i<n;i++){const a=off+i/n*T+rr(-.1,.1),l=L*rr(.84,1.06),lit=.5+.5*Math.cos(a+Math.PI*.75),ca=Math.cos(a),sa=Math.sin(a)
c.strokeStyle='rgba(8,24,18,.5)';c.lineWidth=R*.035;c.beginPath();c.moveTo(x,y);c.lineTo(x+ca*l*.95+1.5,y+sa*l*.95+2);c.stroke()
const m=Math.round(l*1.1);for(let j=3;j<m;j++){const p=j/m,wd=R*.2*(1-p*.72)*(.55+f*.6)*rr(.7,1.15),bx=x+ca*l*p,by=y+sa*l*p
for(const sd of[-1,1]){const aa=a+sd*rr(.65,1),g=14+t*7+lit*26+rr(-9,9)+p*14;c.strokeStyle=`rgb(${g*.62+6|0},${g*1.5+26|0},${g+22|0})`;c.lineWidth=rr(.55,1.05);c.beginPath();c.moveTo(bx,by);c.lineTo(bx+Math.cos(aa)*wd,by+Math.sin(aa)*wd);c.stroke()}}
if(rnd()<.82*s)for(let j=0;j<7;j++){const p=rr(.42,1),q=R*.05*(1.25-p*.6);ell(x+ca*l*p+rr(-1.4,1.4),y+sa*l*p+rr(-1.4,1.4),q*rr(1,2.1),q*rr(.6,1),`rgba(${222+lit*30|0},${232+lit*22|0},248,${rr(.5,.92)})`,a)}}}
for(let i=0;i<9;i++)disc(x+rr(-R,R)*.09,y+rr(-R,R)*.09,R*rr(.03,.07),'rgba(246,250,255,.95)');c.restore()}
const trees=[];for(let i=0;i<26;i++)trees.push([rr(-12,26),i*36+rr(-8,8),rr(34,50)],[rr(1574,1612),i*36+rr(-8,8),rr(34,50)])
for(let i=0;i<11;i++)trees.push([rr(66,84),40+i*84+rr(-16,16),rr(26,36)],[rr(1516,1532),56+i*82+rr(-16,16),rr(26,36)])
for(let i=0;i<24;i++)trees.push([120+i*60+rr(-12,12),rr(-8,10),rr(26,36)])
for(let i=0;i<24;i++){const x=110+i*61+rr(-12,12);if(Math.abs(x-800)>125)trees.push([x,rr(892,908),rr(26,36)])}
trees.sort((a,b)=>a[1]-b[1]).forEach(t=>pine(...t))
// ---------- casa: sombra e pisos ----------
c.save();shadow(34,10,16,.75);c.fillStyle='#2b1c18';c.fillRect(132,62,1336,776);c.restore()
const clip=(x,y,w,h,f)=>{c.save();c.beginPath();c.rect(x,y,w,h);c.clip();f();c.restore()}
const planks=(x,y,w,h,cols,ph=13)=>clip(x,y,w,h,()=>{for(let j=0;j<h;j+=ph){let i=-rr(0,60);while(i<w){const l=rr(55,120),k=pick(cols);c.fillStyle=shade(k,rr(-.1,.1));c.fillRect(x+i,y+j,l,ph);c.globalAlpha=.22;for(let g=0;g<5;g++){c.strokeStyle=shade(k,rnd()<.6?-.45:.25);c.lineWidth=rr(.3,.8);const yy=y+j+rr(1,ph-1);c.beginPath();c.moveTo(x+i,yy);c.bezierCurveTo(x+i+l*.3,yy+rr(-2,2),x+i+l*.7,yy+rr(-2,2),x+i+l,yy);c.stroke()}c.globalAlpha=1;c.fillStyle='rgba(30,14,6,.5)';c.fillRect(x+i,y+j,.8,ph);i+=l}c.fillStyle='rgba(30,14,6,.5)';c.fillRect(x,y+j,w,.8);c.fillStyle='rgba(255,220,170,.09)';c.fillRect(x,y+j+.9,w,.8)}})
const tiles=(x,y,w,h,a,b,s=20,diag)=>clip(x,y,w,h,()=>{if(diag){c.translate(x+w/2,y+h/2);c.rotate(Math.PI/4);c.translate(-400,-400);x=0;y=0;w=h=800}for(let j=0;j*s<h;j++)for(let i=0;i*s<w;i++){c.fillStyle=shade((i+j)%2?a:b,rr(-.06,.06));c.fillRect(x+i*s,y+j*s,s,s);c.fillStyle='rgba(255,255,255,.16)';c.fillRect(x+i*s,y+j*s,s,1);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(x+i*s,y+j*s+s-.8,s,.8);c.fillRect(x+i*s+s-.8,y+j*s,.8,s)}})
const stones=(x,y,w,h,k='#80838c')=>clip(x,y,w,h,()=>{c.fillStyle='#4a4c55';c.fillRect(x,y,w,h);for(let j=0;j<h;j+=21){let i=-rr(0,20);while(i<w){const l=rr(24,42);rect(x+i+.8,y+j+.8,l-1.8,19.2,4);c.fillStyle=lin(x+i,y+j,l,20,shade(k,rr(.02,.2)),shade(k,rr(-.22,-.04)));c.fill();i+=l}}for(let i=0;i<w*h/60;i++)disc(x+rr(0,w),y+rr(0,h),rr(.3,.8),rnd()<.5?'rgba(0,0,0,.2)':'rgba(255,255,255,.14)')})
planks(140,70,1320,760,['#6b4229','#633b24','#74492d'],12)
tiles(140,70,320,230,'#d9d1c1','#a9b4ad');planks(460,70,360,230,['#a06a3c','#95602f','#ab7544']);planks(820,70,320,230,['#8a5530','#7d4a28','#946039']);planks(1140,70,320,230,['#a9764a','#9d6a3d','#b4804f'])
stones(210,370,310,190);planks(590,370,420,190,['#a87040','#9b6333','#b47b49']);tiles(1080,370,310,190,'#8db596','#749f80',26,1)
clip(140,630,320,200,()=>{c.fillStyle='#8f6d3c';c.fillRect(140,630,320,200);for(let i=0;i<5200;i++){const x=rr(140,460),y=rr(630,830),a=rnd()*T,l=rr(4,11);c.strokeStyle=pick(['#d8b565','#c39a4a','#e7ca83','#a67f3d','#7d5c2e']);c.globalAlpha=.75;c.lineWidth=rr(.6,1.3);c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()}})
stones(460,630,240,200,'#6d727c');tiles(700,630,200,200,'#ded6c8','#8c3038',25);planks(900,630,280,200,['#7c4a2b','#8a5633','#6f4025']);planks(1180,630,280,200,['#a87040','#9b6333','#b47b49'])
// ---------- tapetes e peças reutilizáveis ----------
function rug(x,y,w,h,col,gold='#dcae55',r=3){c.save();shadow(4,1,2,.5);rect(x,y,w,h,r);c.fillStyle=col;c.fill();flat();c.clip();for(let i=0;i<w*h/26;i++){c.fillStyle=rnd()<.5?'rgba(0,0,0,.1)':'rgba(255,255,255,.06)';c.fillRect(x+rr(0,w),y+rr(0,h),rr(1,3),.8)}c.strokeStyle=gold;c.lineWidth=1.6;rect(x+4,y+4,w-8,h-8,r);c.stroke();c.lineWidth=.7;rect(x+8,y+8,w-16,h-16,r);c.stroke();c.restore()}
const diam=(x,y,s,f)=>{c.fillStyle=f;c.beginPath();c.moveTo(x,y-s);c.lineTo(x+s,y);c.lineTo(x,y+s);c.lineTo(x-s,y);c.fill()}
const run=(x,y,w,h)=>{rug(x,y,w,h,'#7d1a26');const v=h>w,L=v?h:w;for(let i=24;i<L-12;i+=32){const px=v?x+w/2:x+i,py=v?y+i:y+h/2;diam(px,py,5,'#dcae55');diam(px,py,2.6,'#7d1a26')}}
const plant=(x,y,r,flor)=>{ball(x,y,r*.62,'#9a5232');for(let i=0;i<16;i++){const a=i*2.4,l=r*(1-i*.035);c.save();c.translate(x,y);c.rotate(a);c.fillStyle=lin(0,-3,l,6,shade(flor?'#b3202e':'#2f7a46',i*.022),shade(flor?'#8f1520':'#1f5a35',i*.02));shadow(2,.6,1,.5);c.beginPath();c.moveTo(1,0);c.quadraticCurveTo(l*.5,-r*.3,l,0);c.quadraticCurveTo(l*.5,r*.3,1,0);c.fill();c.restore()}if(flor)for(let i=0;i<5;i++)disc(x+rr(-2.5,2.5),y+rr(-2.5,2.5),1.3,'#f4cf5a')}
const chair=(x,y,a=0,col='#8c2631')=>{c.save();c.translate(x,y);c.rotate(a);wood(-10,-10,20,20,'#6a3d22',4);box(-7.5,-6,15,14,col,3,.2);wood(-10.5,-12,21,5,'#7d4a2a',2);c.restore()}
const candle=(x,y)=>{ball(x,y,4.4,'#d9b25a');disc(x,y,2.4,'#fff6df');glow(x,y,34,'255,190,90',.55);disc(x,y,1.3,'#ffb53c')}
function gift(x,y,w,h,a,b,pat,rot=0){c.save();c.translate(x+w/2,y+h/2);c.rotate(rot);x=-w/2;y=-h/2;box(x,y,w,h,a,2.5,1);c.save();rect(x,y,w,h,2.5);c.clip();c.globalAlpha=.4
if(pat===1)for(let i=-h;i<w;i+=6){c.strokeStyle=shade(a,.5);c.lineWidth=2;c.beginPath();c.moveTo(x+i,y+h);c.lineTo(x+i+h,y);c.stroke()}
if(pat===2)for(let j=3;j<h;j+=6)for(let i=3+(j%12>6?3:0);i<w;i+=6)disc(x+i,y+j,1.1,shade(a,.7))
if(pat===3)for(let j=4;j<h;j+=9)for(let i=4;i<w;i+=9){c.strokeStyle=shade(a,.75);c.lineWidth=.8;for(let z=0;z<3;z++){const q=z*Math.PI/3;c.beginPath();c.moveTo(x+i-Math.cos(q)*2.6,y+j-Math.sin(q)*2.6);c.lineTo(x+i+Math.cos(q)*2.6,y+j+Math.sin(q)*2.6);c.stroke()}}
c.restore();const s=Math.min(w,h)*.17;c.fillStyle=lin(x,y,w,h,shade(b,.2),shade(b,-.12));c.fillRect(-s/2,y,s,h);c.fillRect(x,-s/2,w,s);shadow(2,.8,1.4,.55);const q=Math.min(w,h)*.3;for(const d of[-1,1]){c.fillStyle=shade(b,-.06);c.beginPath();c.moveTo(0,0);c.bezierCurveTo(d*q*.3,-q*1.25,d*q*1.5,-q*.9,0,0);c.fill();c.beginPath();c.moveTo(0,0);c.bezierCurveTo(d*q*1.5,-q*.2,d*q*1.1,q*.9,0,0);c.fill()}ball(0,0,s*.55,b,0);c.restore()}
const CG=[['#b52433','#f6dc8a'],['#23694f','#f3f0e6'],['#2f5590','#f6dc8a'],['#e0ac3e','#a81f2e'],['#6e3f86','#f2d7ee'],['#efe9dc','#b52433'],['#1f8a8a','#f6dc8a']]
const G=(x,y,w,h=w,r=0)=>gift(x,y,w,h,...pick(CG),1+Math.floor(rnd()*3),r)
function fire(x,y){box(x-44,y,88,30,'#77706c',3);for(let i=0;i<9;i++)box(x-42+i*9.5,y+1,8.6,7,pick(['#8c847f','#6c6561','#9b938d']),1.5,0);rect(x-27,y+9,54,20,2);c.fillStyle='#140c0a';c.fill();wood(x-19,y+20,38,5,'#4a2a18',2)
for(const[s,k]of[[1,'#f2571d'],[.7,'#ffa12e'],[.42,'#ffe48a']]){c.fillStyle=k;c.beginPath();c.moveTo(x-18*s,y+25);c.quadraticCurveTo(x-15*s,y+12,x-8*s,y+25-13*s);c.quadraticCurveTo(x-3*s,y+21-18*s,x+2*s,y+25-9*s);c.quadraticCurveTo(x+9*s,y+18-14*s,x+12*s,y+25-8*s);c.quadraticCurveTo(x+19*s,y+16,x+18*s,y+25);c.fill()}glow(x,y+24,120,'255,140,50',.6)
wood(x-48,y-2,96,6,'#6a3d22',2);for(let i=0;i<3;i++){c.save();shadow(2,.5,1,.5);c.fillStyle='#b3202e';rect(x-32+i*26,y+3,7,13,2);c.fill();c.fillRect(x-32+i*26,y+12,11,5);c.fillStyle='#fff';c.fillRect(x-33+i*26,y+2,9,4);c.restore()}}
const trap=(x,y)=>{wood(x,y,38,38,'#5d3820',2);c.strokeStyle='#20120a';c.lineWidth=1.4;for(const i of[12,25]){c.beginPath();c.moveTo(x+i,y+2);c.lineTo(x+i,y+36);c.stroke()}c.strokeStyle='#b9bec6';c.lineWidth=2;c.beginPath();c.arc(x+30,y+19,4,0,T);c.stroke();box(x+3,y-2,7,5,'#7c828b',1,.2);box(x+28,y-2,7,5,'#7c828b',1,.2)}
run(150,317,1300,36);run(150,577,1300,36);for(const x of[157,537,1027,1407])run(x,366,36,198);run(770,640,60,184)
