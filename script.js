/* =========================================================================
   SHARED PLOTTING ENGINE
   ========================================================================= */
const DPR = Math.max(window.devicePixelRatio || 1, 1);
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const PALETTE = ['#c07a12','#1f7a94','#c14a2f','#3f8f5c','#6b4fa0','#a8762e','#2f5f8a','#a34f36','#2f8f74','#8a4fa0'];

function niceTicks(min, max, count){
  if(!isFinite(min) || !isFinite(max) || min === max) return [min];
  const range = max - min;
  const rawStep = range / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step;
  if(norm < 1.5) step = 1*mag;
  else if(norm < 3) step = 2*mag;
  else if(norm < 7) step = 5*mag;
  else step = 10*mag;
  const start = Math.ceil(min/step)*step;
  const ticks = [];
  for(let v = start; v <= max + step*1e-6; v += step){
    ticks.push(Math.round(v/step)*step);
  }
  return ticks;
}

function fmtNum(v){
  if(v === 0) return '0';
  const av = Math.abs(v);
  if(av >= 10000 || av < 0.01){
    return v.toExponential(1).replace('e+','e');
  }
  const rounded = Math.round(v*100)/100;
  return String(rounded);
}

function drawStar(ctx, cx, cy, r, color){
  const spikes = 5, outerR = r, innerR = r*0.45;
  let rot = Math.PI/2*3;
  const step = Math.PI/spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for(let i=0;i<spikes;i++){
    let x = cx + Math.cos(rot)*outerR, y = cy + Math.sin(rot)*outerR;
    ctx.lineTo(x,y); rot += step;
    x = cx + Math.cos(rot)*innerR; y = cy + Math.sin(rot)*innerR;
    ctx.lineTo(x,y); rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

class Plot{
  constructor(canvas, opts){
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = Object.assign({
      title:'', xlabel:'', ylabel:'', xlim:null, ylim:null,
      xticks:null, yticks:null, equalAspect:false, legendPos:'top-right', legend:true
    }, opts||{});
    this.series = [];
    this.refLines = [];
  }
  setSeries(s){ this.series = s; return this; }
  setRefLines(r){ this.refLines = r; return this; }
  _resize(){
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(rect.width, 50), h = Math.max(rect.height, 50);
    if(this.canvas.width !== Math.round(w*DPR) || this.canvas.height !== Math.round(h*DPR)){
      this.canvas.width = Math.round(w*DPR);
      this.canvas.height = Math.round(h*DPR);
    }
    this.ctx.setTransform(DPR,0,0,DPR,0,0);
    this.W = w; this.H = h;
  }
  _bounds(){
    let xlim = this.opts.xlim, ylim = this.opts.ylim;
    if(!xlim || !ylim){
      let xs=[], ys=[];
      this.series.forEach(s=>{ xs.push(...s.x); ys.push(...s.y); });
      if(!xlim){ xlim = [Math.min(...xs), Math.max(...xs)]; }
      if(!ylim){
        const lo = Math.min(...ys), hi = Math.max(...ys);
        const pad = (hi-lo)*0.08 || Math.abs(hi)*0.1 || 1;
        ylim = [lo-pad, hi+pad];
      }
    }
    return {xlim:xlim.slice(), ylim:ylim.slice()};
  }
  draw(){
    this._resize();
    const ctx = this.ctx, W=this.W, H=this.H, o=this.opts;
    ctx.clearRect(0,0,W,H);
    const hideAxes = !!o.hideAxes;
    const mL = hideAxes?8:58, mR = hideAxes?8:14, mT = hideAxes?8:(o.title ? 30 : 12), mB = hideAxes?8:40;
    const plotW = Math.max(W-mL-mR, 10), plotH = Math.max(H-mT-mB, 10);
    let {xlim, ylim} = this._bounds();

    if(o.equalAspect){
      const xrange = xlim[1]-xlim[0], yrange = ylim[1]-ylim[0];
      const scale = Math.min(plotW/xrange, plotH/yrange);
      const newXr = plotW/scale, newYr = plotH/scale;
      const xc = (xlim[0]+xlim[1])/2, yc = (ylim[0]+ylim[1])/2;
      xlim = [xc-newXr/2, xc+newXr/2];
      ylim = [yc-newYr/2, yc+newYr/2];
    }

    const X = x => mL + (x-xlim[0])/(xlim[1]-xlim[0])*plotW;
    const Y = y => mT + plotH - (y-ylim[0])/(ylim[1]-ylim[0])*plotH;

    if(o.customFill){
      o.customFill(ctx, mL, mT, plotW, plotH, xlim, ylim);
    } else if(!hideAxes){
      ctx.fillStyle = 'rgba(20,24,32,0.02)';
      ctx.fillRect(mL, mT, plotW, plotH);
    }

    if(!hideAxes){
      const xticks = o.xticks || niceTicks(xlim[0], xlim[1], 6);
      const yticks = o.yticks || niceTicks(ylim[0], ylim[1], 5);
      ctx.strokeStyle = 'rgba(20,24,32,0.08)'; ctx.lineWidth = 1;
      ctx.fillStyle = '#57606f'; ctx.font = '10.5px Consolas, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      xticks.forEach(t=>{
        if(t < xlim[0]-1e-9 || t > xlim[1]+1e-9) return;
        const px = X(t);
        ctx.beginPath(); ctx.moveTo(px, mT); ctx.lineTo(px, mT+plotH); ctx.stroke();
        ctx.fillText(fmtNum(t), px, mT+plotH+6);
      });
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      yticks.forEach(t=>{
        if(t < ylim[0]-1e-9 || t > ylim[1]+1e-9) return;
        const py = Y(t);
        ctx.beginPath(); ctx.moveTo(mL, py); ctx.lineTo(mL+plotW, py); ctx.stroke();
        ctx.fillText(fmtNum(t), mL-8, py);
      });

      ctx.strokeStyle = 'rgba(20,24,32,0.28)'; ctx.lineWidth = 1;
      ctx.strokeRect(mL+0.5, mT+0.5, plotW-1, plotH-1);
    }

    this.refLines.forEach(rl=>{
      ctx.save();
      ctx.strokeStyle = rl.color || '#7c8697';
      ctx.setLineDash(rl.dash || [6,4]);
      ctx.lineWidth = rl.lineWidth || 1.3;
      ctx.beginPath();
      if(rl.type === 'v'){ const px=X(rl.value); ctx.moveTo(px,mT); ctx.lineTo(px,mT+plotH); }
      else { const py=Y(rl.value); ctx.moveTo(mL,py); ctx.lineTo(mL+plotW,py); }
      ctx.stroke();
      ctx.restore();
    });

    ctx.save();
    ctx.beginPath(); ctx.rect(mL,mT,plotW,plotH); ctx.clip();
    this.series.forEach(s=>{
      if(!s.x.length) return;
      if(s.type === 'scatter'){
        s.x.forEach((xv,i)=> drawStar(ctx, X(xv), Y(s.y[i]), s.markerSize||4.2, s.color));
      } else {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.lineWidth || 1.6;
        ctx.setLineDash(s.dash || []);
        ctx.globalAlpha = s.alpha !== undefined ? s.alpha : 1;
        ctx.beginPath();
        const n = s.x.length;
        const upto = s.revealCount !== undefined ? Math.min(s.revealCount, n) : n;
        for(let i=0;i<upto;i++){
          const px = X(s.x[i]), py = Y(s.y[i]);
          if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });
    ctx.restore();
    ctx.setLineDash([]);

    if(!hideAxes){
      ctx.fillStyle = '#1c2430';
      if(o.title){
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(o.title, mL, mT-10);
      }
      ctx.font = '11.5px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(o.xlabel, mL+plotW/2, H-6);
      ctx.save();
      ctx.translate(14, mT+plotH/2); ctx.rotate(-Math.PI/2);
      ctx.textAlign = 'center';
      ctx.fillText(o.ylabel, 0, 0);
      ctx.restore();
    }

    if(o.legend){
      const items = this.series.filter(s=>s.label).map(s=>({label:s.label,color:s.color}))
        .concat(this.refLines.filter(r=>r.label).map(r=>({label:r.label,color:r.color})));
      if(items.length) this._legend(items, mL, mT, plotW, plotH);
    }
  }
  _legend(items, mL, mT, plotW, plotH){
    const ctx = this.ctx;
    ctx.font = '10.5px Arial, sans-serif';
    const pad=6, swatch=13, lineH=16.5;
    let maxW=0;
    items.forEach(it=> maxW = Math.max(maxW, ctx.measureText(it.label).width));
    const boxW = swatch+6+maxW+pad*2, boxH = items.length*lineH+pad*2;
    let bx,by;
    const pos = this.opts.legendPos;
    if(pos === 'top-left'){ bx=mL+8; by=mT+8; }
    else if(pos === 'bottom-right'){ bx=mL+plotW-boxW-8; by=mT+plotH-boxH-8; }
    else if(pos === 'bottom-left'){ bx=mL+8; by=mT+plotH-boxH-8; }
    else { bx=mL+plotW-boxW-8; by=mT+8; }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = 'rgba(20,24,32,0.15)'; ctx.lineWidth=1;
    ctx.fillRect(bx,by,boxW,boxH); ctx.strokeRect(bx,by,boxW,boxH);
    items.forEach((it,i)=>{
      const y = by+pad+i*lineH+lineH/2;
      ctx.fillStyle = it.color;
      ctx.fillRect(bx+pad, y-4.5, swatch, 3);
      ctx.fillStyle = '#28303c';
      ctx.textAlign='left'; ctx.textBaseline='middle';
      ctx.fillText(it.label, bx+pad+swatch+6, y+0.5);
    });
  }
}

function linspace(a,b,n){
  const out = new Array(n);
  const step = (b-a)/(n-1);
  for(let i=0;i<n;i++) out[i] = a+step*i;
  return out;
}

/* =========================================================================
   TAB NAVIGATION
   ========================================================================= */
const tabControllers = {};
function showTab(name){
  document.querySelectorAll('.tab-btn').forEach(b=> b.classList.toggle('active', b.dataset.tab===name));
  document.querySelectorAll('.panel').forEach(p=> p.classList.toggle('active', p.id === 'panel-'+name));
  const ctrl = tabControllers[name];
  if(ctrl && ctrl.onShow) ctrl.onShow();
}
document.getElementById('tabNav').addEventListener('click', e=>{
  const btn = e.target.closest('.tab-btn');
  if(!btn) return;
  showTab(btn.dataset.tab);
});

/* =========================================================================
   TASK 01 — RANDOM WALK  (animated draw-in)
   ========================================================================= */
(function(){
  const canvas = document.getElementById('walkCanvas');
  const plot = new Plot(canvas, {
    title:'Random Walk', xlabel:'X', ylabel:'Y', equalAspect:true, legend:false
  });
  const elWalks = document.getElementById('walkCount');
  const elN = document.getElementById('walkN');
  const elS = document.getElementById('walkS');
  const vWalks = document.getElementById('walkCountVal');
  const vN = document.getElementById('walkNVal');
  const vS = document.getElementById('walkSVal');
  const status = document.getElementById('walkStatus');
  const btn = document.getElementById('walkRedraw');

  let rafId = null;
  let walksData = [];
  let active = false;

  function genWalk(N, s){
    const x = new Array(N+1), y = new Array(N+1);
    x[0]=0; y[0]=0;
    for(let i=1;i<=N;i++){
      const theta = Math.random()*Math.PI*2;
      x[i] = x[i-1] + s*Math.cos(theta);
      y[i] = y[i-1] + s*Math.sin(theta);
    }
    return {x,y};
  }

  function computeBounds(){
    let xlo=Infinity,xhi=-Infinity,ylo=Infinity,yhi=-Infinity;
    walksData.forEach(w=>{
      for(let i=0;i<w.x.length;i++){
        if(w.x[i]<xlo) xlo=w.x[i]; if(w.x[i]>xhi) xhi=w.x[i];
        if(w.y[i]<ylo) ylo=w.y[i]; if(w.y[i]>yhi) yhi=w.y[i];
      }
    });
    const padX = (xhi-xlo)*0.08 || 1, padY = (yhi-ylo)*0.08 || 1;
    return { xlim:[xlo-padX, xhi+padX], ylim:[ylo-padY, yhi+padY] };
  }

  function regenerate(){
    const walksN = parseInt(elWalks.value,10);
    const N = parseInt(elN.value,10);
    const s = parseFloat(elS.value);
    walksData = [];
    for(let i=0;i<walksN;i++) walksData.push(genWalk(N,s));
    const {xlim, ylim} = computeBounds();
    plot.opts.xlim = xlim; plot.opts.ylim = ylim;
    animate(N);
  }

  function animate(N){
    if(rafId) cancelAnimationFrame(rafId);
    if(REDUCED_MOTION){
      plot.setSeries(walksData.map((w,i)=>({x:w.x,y:w.y,color:PALETTE[i%PALETTE.length],lineWidth:0.9,alpha:0.85})));
      plot.draw();
      status.textContent = 'done';
      return;
    }
    const duration = 1600;
    const start = performance.now();
    status.textContent = 'drawing…';
    function frame(now){
      const t = Math.min(1, (now-start)/duration);
      const eased = 1 - Math.pow(1-t, 2);
      const reveal = Math.max(2, Math.round(eased*(N+1)));
      plot.setSeries(walksData.map((w,i)=>({
        x:w.x, y:w.y, color:PALETTE[i%PALETTE.length], lineWidth:0.9, alpha:0.85, revealCount:reveal
      })));
      if(!active) return;
      plot.draw();
      if(t<1){ rafId = requestAnimationFrame(frame); }
      else { status.textContent = 'done'; rafId=null; }
    }
    rafId = requestAnimationFrame(frame);
  }

  function syncLabels(){
    vWalks.textContent = elWalks.value;
    vN.textContent = elN.value;
    vS.textContent = parseFloat(elS.value).toFixed(2);
  }

  function randomiseSliders(){
    function randStep(el){
      const min = parseFloat(el.min), max = parseFloat(el.max), step = parseFloat(el.step) || 1;
      const steps = Math.round((max - min) / step);
      el.value = min + step * Math.floor(Math.random() * (steps + 1));
    }
    randStep(elWalks); randStep(elN); randStep(elS);
    syncLabels();
    regenerate();
  }

  [elWalks, elN, elS].forEach(el=>{
    el.addEventListener('input', syncLabels);
    el.addEventListener('change', ()=>{ syncLabels(); regenerate(); });
  });
  btn.addEventListener('click', randomiseSliders);
  window.addEventListener('resize', ()=>{ if(!rafId && walksData.length) plot.draw(); });

  tabControllers.walk = {
    onShow(){ active = true; syncLabels(); regenerate(); },
  };
  document.querySelectorAll('.tab-btn').forEach(b=>{
    b.addEventListener('click', ()=>{ if(b.dataset.tab !== 'walk'){ active=false; if(rafId) cancelAnimationFrame(rafId); } });
  });

  syncLabels(); active = true; regenerate();
})();

/* =========================================================================
   TASK 02 — BROWNIAN MOTION (kinetic collision simulation)
   ========================================================================= */
(function(){
  const plot = new Plot(document.getElementById('brownianCanvas'), { equalAspect:true, legend:false, hideAxes:true });
  const statusEl = document.getElementById('brownianStatus');
  const btn = document.getElementById('brownianRestart');

  const N=200, T=100;
  const m = 28.96e-3/6.02e23, M = 10*m;
  const r = 0.16, R = 10*r, a = 14*R;
  const C = 1, kB = 1.38e-23, Kn = 15, tmax = 400;
  const STEPS_PER_FRAME = 25;

  const thetaC = linspace(0, 2*Math.PI, 100);
  const xc = thetaC.map(th=> R*Math.cos(th));
  const yc = thetaC.map(th=> R*Math.sin(th));

  let x,y,vx,vy,X,Y,Vx,Vy,XX,YY,t,tt,v,dt,done,rafId=null,active=false;

  function ballDisp(x1,y1,x2,y2){
    const dx=x2-x1, dy=y2-y1;
    const d=Math.sqrt(dx*dx+dy*dy);
    return {dhx:dx/d, dhy:dy/d, d};
  }
  function bounce(x1,y1,x2,y2,ux1,uy1,ux2,uy2,C,M1,M2,R1,R2){
    let v1x=ux1,v1y=uy1,v2x=ux2,v2y=uy2;
    const {dhx,dhy,d} = ballDisp(x1,y1,x2,y2);
    if(d <= (R1+R2)){
      const delta=(R1+R2-d)/2;
      x1 -= delta*dhx; y1 -= delta*dhy;
      x2 += delta*dhx; y2 += delta*dhy;
      const dot = (ux2-ux1)*dhx + (uy2-uy1)*dhy;
      if(dot < 0){
        const Vx0=(M1*ux1+M2*ux2)/(M1+M2), Vy0=(M1*uy1+M2*uy2)/(M1+M2);
        v1x=Vx0-C*(ux1-Vx0); v1y=Vy0-C*(uy1-Vy0);
        v2x=Vx0-C*(ux2-Vx0); v2y=Vy0-C*(uy2-Vy0);
      }
    }
    return {v1x,v1y,v2x,v2y,x1,y1,x2,y2};
  }

  function init(){
    v = Math.sqrt(3*kB*(T+273)/m)/1000;
    const Vbig = Math.sqrt(3*kB*(T+273)/M)/1000;
    dt = 0.01*Kn*r/v;
    X = 0.5*a; Y = 0.5*a;
    const th0 = 2*Math.PI*Math.random();
    Vx = Vbig*Math.cos(th0); Vy = Vbig*Math.sin(th0);
    x = new Array(N); y = new Array(N);
    for(let n=0;n<N;n++){
      let d=0;
      while(d < (r+R)){
        x[n] = r + Math.random()*(a-2*r);
        y[n] = r + Math.random()*(a-2*r);
        d = ballDisp(x[n],y[n],X,Y).d;
      }
    }
    vx = new Array(N); vy = new Array(N);
    for(let n=0;n<N;n++){
      const th = 2*Math.PI*Math.random();
      vx[n]=v*Math.cos(th); vy[n]=v*Math.sin(th);
    }
    XX=[X]; YY=[Y]; t=0; tt=0; done=false;
  }

  function physicsStep(){
    t += dt; tt += dt;
    X += Vx*dt; Y += Vy*dt;
    for(let n=0;n<N;n++){ x[n]+=vx[n]*dt; y[n]+=vy[n]*dt; }
    XX.push(X); YY.push(Y);
    for(let n=0;n<N;n++){
      const res = bounce(x[n],y[n],X,Y,vx[n],vy[n],Vx,Vy,C,m,M,r,R);
      vx[n]=res.v1x; vy[n]=res.v1y; Vx=res.v2x; Vy=res.v2y;
      x[n]=res.x1; y[n]=res.y1; X=res.x2; Y=res.y2;
    }
    if(tt > Kn*r/v){
      tt = 0;
      for(let n=0;n<N;n++){
        const th=2*Math.PI*Math.random();
        vx[n]=v*Math.cos(th); vy[n]=v*Math.sin(th);
      }
    }
    if(t > tmax) done = true;
  }

  function render(){
    plot.opts.xlim=[0,a]; plot.opts.ylim=[0,a];
    plot.setSeries([
      { x:[0,a,a,0,0], y:[0,0,a,a,0], color:'rgba(28,36,48,0.55)', lineWidth:2.5 },
      { x:xc.map(v=>X+v), y:yc.map(v=>Y+v), color:'#c14a2f', lineWidth:2 },
      { x:XX, y:YY, color:'rgba(193,74,47,0.55)', lineWidth:1 },
      { x:x.slice(), y:y.slice(), color:'#1f7a94', type:'scatter', markerSize:2.4 },
    ]);
    plot.draw();
    statusEl.textContent = 't = '+t.toFixed(1)+' ps'+(done?' · done':'');
  }

  function loop(){
    if(!active) return;
    for(let i=0;i<STEPS_PER_FRAME && !done;i++) physicsStep();
    render();
    if(!done){ rafId = requestAnimationFrame(loop); } else { rafId = null; }
  }

  function start(){
    if(rafId) cancelAnimationFrame(rafId);
    init();
    if(REDUCED_MOTION){
      while(!done) physicsStep();
      render();
      return;
    }
    render();
    rafId = requestAnimationFrame(loop);
  }

  btn.addEventListener('click', start);
  window.addEventListener('resize', ()=>{ if(!rafId && x) render(); });

  tabControllers.brownian = { onShow(){ active = true; start(); } };
  document.querySelectorAll('.tab-btn').forEach(b=>{
    b.addEventListener('click', ()=>{ if(b.dataset.tab !== 'brownian'){ active=false; if(rafId) cancelAnimationFrame(rafId); } });
  });
})();

/* =========================================================================
   TASK 03 — BLACKBODY RADIATION & EINSTEIN SOLID HEAT CAPACITY
   ========================================================================= */
(function(){
  const c=2.99792458e8, k=1.380649e-23, R=8.314, h=6.62607e-34;

  const planckPlot = new Plot(document.getElementById('planckCanvas'), {
    xlabel:'Wavelength (nm)', ylabel:'Irradiance (W/m²/nm)', xlim:[100,2500], legendPos:'top-right'
  });
  const einsteinPlot = new Plot(document.getElementById('einsteinCanvas'), {
    xlabel:'Temperature (K)', ylabel:'Molar heat capacity (J/mol·K)', xlim:[0,1000], ylim:[0,3*R*1.15], legendPos:'bottom-right'
  });

  const wavelengths = linspace(100e-9, 2500e-9, 400);
  const temps = linspace(0.1, 1000, 400);

  const PLANCK_TEMPS = [4000, 5000, 6000];

  function planckSeries(T, color, label){
    const y = wavelengths.map(wl=>{
      const top = 2.0*h*c*c;
      const exponent = (h*c)/(wl*k*T);
      const bottom = Math.pow(wl,5)*(Math.exp(exponent)-1.0);
      return (top/bottom)/1e9;
    });
    return { x:wavelengths.map(w=>w*1e9), y, color, label:label||(T+' K'), lineWidth:1.7 };
  }

  const crystals = {
    Au:{theta:170, color:'#c9931b', label:'Au'},
    Cu:{theta:343.5, color:'#a85a34', label:'Cu'},
    Fe:{theta:470, color:'#5f6b80', label:'Fe'}
  };
  const customColor = '#1f7a94';

  function einsteinSeries(thetaE, color, label){
    const y = temps.map(T=>{
      const x = thetaE/T;
      const top = 3*R*x*x*Math.exp(-x);
      const bottom = Math.pow(1-Math.exp(-x),2);
      return top/bottom;
    });
    return { x:temps, y, color, label, lineWidth:1.7 };
  }

  function renderPlanck(){
    planckPlot.setSeries(PLANCK_TEMPS.map((T,i)=> planckSeries(T, PALETTE[i])));
    planckPlot.draw();
  }

  const matAu=document.getElementById('matAu'), matCu=document.getElementById('matCu'),
        matFe=document.getElementById('matFe'), matCustom=document.getElementById('matCustom'),
        thetaCustom=document.getElementById('thetaCustom'), thetaCustomVal=document.getElementById('thetaCustomVal');

  function renderEinstein(){
    thetaCustomVal.textContent = thetaCustom.value;
    const series = [];
    if(matAu.checked) series.push(einsteinSeries(crystals.Au.theta, crystals.Au.color, crystals.Au.label));
    if(matCu.checked) series.push(einsteinSeries(crystals.Cu.theta, crystals.Cu.color, crystals.Cu.label));
    if(matFe.checked) series.push(einsteinSeries(crystals.Fe.theta, crystals.Fe.color, crystals.Fe.label));
    if(matCustom.checked) series.push(einsteinSeries(parseFloat(thetaCustom.value), customColor, 'Custom (θE='+thetaCustom.value+'K)'));
    einsteinPlot.setSeries(series);
    einsteinPlot.setRefLines([{type:'h', value:3*R, color:'#4a5568', label:'Dulong–Petit limit'}]);
    einsteinPlot.draw();
  }

  [matAu,matCu,matFe,matCustom,thetaCustom].forEach(el=>{
    el.addEventListener('input', ()=>{
      [matAu,matCu,matFe,matCustom].forEach(cb=> cb.closest('.check-item').classList.toggle('on', cb.checked));
      renderEinstein();
    });
  });

  document.getElementById('thermalTabs').addEventListener('click', e=>{
    const btn = e.target.closest('.subtab-btn');
    if(!btn) return;
    document.querySelectorAll('#thermalTabs .subtab-btn').forEach(b=> b.classList.toggle('active', b===btn));
    document.getElementById('thermal-planck').classList.toggle('active', btn.dataset.sub==='planck');
    document.getElementById('thermal-einstein').classList.toggle('active', btn.dataset.sub==='einstein');
    if(btn.dataset.sub==='planck') renderPlanck(); else renderEinstein();
  });

  window.addEventListener('resize', ()=>{ renderPlanck(); renderEinstein(); });
  tabControllers.thermal = { onShow(){ renderPlanck(); renderEinstein(); } };
  renderPlanck(); renderEinstein();
})();

/* =========================================================================
   TASK 04 — PHOTOELECTRIC EFFECT
   ========================================================================= */
(function(){
  const e=1.6021766208e-19, h=6.62607015e-34;
  const workFunctions = { Ag:4.3, Al:4.3, Au:5.1, Cu:4.7, Sn:4.4, Pb:4.3, W:4.5, Ni:4.6, Na:2.4 };
  const visibleLights = {
    red:'rgba(209,72,58,0.55)', yellow:'rgba(196,158,46,0.6)',
    green:'rgba(63,143,92,0.55)', blue:'rgba(47,111,179,0.55)'
  };
  const visibleFreqs = { red:4.6e14, yellow:5.2e14, green:5.7e14, blue:6.4e14 };
  const frequencies = linspace(0, 2.5e15, 200);

  const plot = new Plot(document.getElementById('photoCanvas'), {
    xlabel:'Frequency (Hz)', ylabel:'Stopping voltage (V)', xlim:[0,2.5e15], ylim:[-5,5], legendPos:'bottom-right'
  });

  const activeMetals = new Set(Object.keys(workFunctions));

  const toggleBox = document.getElementById('metalToggles');
  Object.keys(workFunctions).forEach((metal,i)=>{
    const label = document.createElement('label');
    label.className = 'check-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.dataset.metal = metal;
    cb.addEventListener('change', ()=>{
      if (cb.checked) activeMetals.add(metal); else activeMetals.delete(metal);
      rebuild();
      render();
    });
    label.appendChild(cb);
    label.appendChild(document.createTextNode(' '+metal));
    toggleBox.appendChild(label);
  });

  function rebuild(){
    const series = [];
    const refLines = [];

    Object.keys(visibleLights).forEach(color=>{
      refLines.push({type:'v', value:visibleFreqs[color], color:visibleLights[color], dash:[], lineWidth:1.4});
    });

    Object.keys(workFunctions).forEach((metal,i)=>{
      if (!activeMetals.has(metal)) return;
      const wfJ = workFunctions[metal]*e;
      const fcut = (wfJ/h)/1e15;
      refLines.push({type:'v', value:fcut, color:'rgba(124,134,151,0.6)', dash:[2,3], lineWidth:1});
      const y = frequencies.map(f => (h*f - wfJ)/e);
      series.push({x:frequencies, y, color:PALETTE[i%PALETTE.length], label:metal, lineWidth:1.6});
    });

    plot.setSeries(series);
    plot.setRefLines(refLines);
  }

  rebuild();

  function render(){ plot.draw(); }
  window.addEventListener('resize', render);
  tabControllers.photo = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 05 — BOHR MODEL HYDROGENIC EMISSION SPECTRUM
   ========================================================================= */
(function(){
  const RE=13.6, hc=1240.0;
  const BOHR_Z = 1, BOHR_TRANS = 19;
  const seriesList = [
    {name:'Lyman', nf:1, color:'#8a4fa0'},
    {name:'Balmer', nf:2, color:'#c14a2f'},
    {name:'Paschen', nf:3, color:'#1f7a94'},
    {name:'Brackett', nf:4, color:'#3f8f5c'},
    {name:'Pfund', nf:5, color:'#5f6b80'},
  ];
  const checksWrap = document.getElementById('bohrChecks');
  seriesList.forEach(s=>{
    const label = document.createElement('label');
    label.className = 'check-item on';
    label.innerHTML = `<input type="checkbox" checked data-series="${s.name}" style="accent-color:${s.color}"> ${s.name}`;
    checksWrap.appendChild(label);
  });

  const plot = new Plot(document.getElementById('bohrCanvas'), {
    xlabel:'λ (nm)', ylabel:'Photon energy (eV)', xlim:[0,8000], ylim:[0,14], legendPos:'top-right'
  });

  const titleEl = document.getElementById('bohrTitle');

  function render(){
    const Z = BOHR_Z;
    const nTrans = BOHR_TRANS;
    titleEl.textContent = 'Photon emissions · Z = '+Z;

    const series = [];
    const refLines = [];
    checksWrap.querySelectorAll('input[type=checkbox]').forEach(cb=>{
      const s = seriesList.find(x=>x.name===cb.dataset.series);
      cb.closest('.check-item').classList.toggle('on', cb.checked);
      if(!cb.checked) return;
      const wavelengths=[], energies=[];
      for(let ni=s.nf+1; ni<=s.nf+nTrans; ni++){
        const energy = RE*Z*Z*((1/(s.nf*s.nf)) - (1/(ni*ni)));
        const wavelength = hc/energy;
        wavelengths.push(wavelength); energies.push(energy);
        refLines.push({type:'v', value:wavelength, color:s.color, dash:[3,3], lineWidth:0.6});
      }
      series.push({x:wavelengths, y:energies, color:s.color, label:s.name, type:'scatter', markerSize:4.5});
    });
    plot.setSeries(series);
    plot.setRefLines(refLines);
    plot.draw();
  }

  checksWrap.addEventListener('change', render);
  window.addEventListener('resize', render);
  tabControllers.bohr = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 06 — ELECTRON DIFFRACTION
   ========================================================================= */
(function(){
  const h=6.626e-34, m=9.109e-31, eCharge=1.602e-19, R=0.01, d1=0.123e-9;
  const GREENS_STOPS = [
    [0.968,0.988,0.961],[0.898,0.961,0.878],[0.780,0.913,0.753],[0.631,0.851,0.608],
    [0.455,0.769,0.463],[0.255,0.671,0.365],[0.137,0.545,0.271],[0.000,0.427,0.173],[0.000,0.267,0.106]
  ];
  function greensColor(t){
    t = Math.min(1,Math.max(0,t));
    const n = GREENS_STOPS.length-1;
    const pos = t*n;
    const i0 = Math.min(n-1, Math.floor(pos));
    const frac = pos-i0;
    const c0=GREENS_STOPS[i0], c1=GREENS_STOPS[i0+1];
    return [
      Math.round((c0[0]+(c1[0]-c0[0])*frac)*255),
      Math.round((c0[1]+(c1[1]-c0[1])*frac)*255),
      Math.round((c0[2]+(c1[2]-c0[2])*frac)*255)
    ];
  }

  const gridN = 400, sigma = 0.0009;
  const xs = linspace(-R, R, gridN);
  const radii = [];
  for(let V=1000; V<=5000; V+=1000){
    const wavelength = h/Math.sqrt(2*m*eCharge*V);
    radii.push((R*wavelength/d1)*2);
  }
  const size = Math.max(...radii)*1.2;

  const off = document.createElement('canvas');
  off.width = gridN; off.height = gridN;
  const octx = off.getContext('2d');
  const imgData = octx.createImageData(gridN, gridN);
  for(let j=0;j<gridN;j++){
    const yv = xs[j];
    for(let i=0;i<gridN;i++){
      const xv = xs[i];
      const dist = Math.sqrt(xv*xv+yv*yv);
      let intensity = 0;
      for(const rad of radii){
        const g = Math.exp(-((dist-rad)**2)/(2*sigma*sigma));
        if(g>intensity) intensity=g;
      }
      const [rr,gg,bb] = greensColor(intensity);
      const idx = (j*gridN+i)*4;
      imgData.data[idx]=rr; imgData.data[idx+1]=gg; imgData.data[idx+2]=bb; imgData.data[idx+3]=255;
    }
  }
  octx.putImageData(imgData,0,0);

  const plot = new Plot(document.getElementById('diffractionCanvas'), {
    xlabel:'X (m)', ylabel:'Y (m)', xlim:[-size,size], ylim:[-size,size], equalAspect:true, legend:false,
    customFill(ctx, mL, mT, plotW, plotH){
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, mL, mT, plotW, plotH);
    }
  });

  function render(){ plot.draw(); }
  window.addEventListener('resize', render);
  tabControllers.diffraction = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 07 — PARTICLE IN A BOX
   ========================================================================= */
(function(){
  const m=9.10938e-31, h=6.62607e-34, eV=1.60218e-19;
  const nColors = ['#c07a12','#1f7a94','#c14a2f'];
  const BOX_L_ANG = 0.529;
  const checksWrap = document.getElementById('boxChecks');
  [1,2,3].forEach(n=>{
    const label = document.createElement('label');
    label.className = 'check-item on';
    label.innerHTML = `<input type="checkbox" checked data-n="${n}" style="accent-color:${nColors[n-1]}"> n = ${n}`;
    checksWrap.appendChild(label);
  });

  const plot = new Plot(document.getElementById('boxCanvas'), {
    xlabel:'x (Å)', ylabel:'Probability density', legendPos:'top-right'
  });
  const headEl = document.getElementById('boxHead');

  function render(){
    const L_ang = BOX_L_ANG;
    const L = L_ang*1e-10;
    const x = linspace(0, L, 400);
    const xPlot = x.map(v=>v*1e10);

    const series = [];
    let ymax = 0;
    checksWrap.querySelectorAll('input[type=checkbox]').forEach(cb=>{
      cb.closest('.check-item').classList.toggle('on', cb.checked);
      if(!cb.checked) return;
      const n = parseInt(cb.dataset.n,10);
      const E_joules = (n*n*h*h)/(8*m*L*L);
      const E_eV = E_joules/eV;
      const y = x.map(xi => (2/L)*Math.pow(Math.sin(n*Math.PI*xi/L),2));
      ymax = Math.max(ymax, Math.max(...y));
      series.push({x:xPlot, y, color:nColors[n-1], label:`n=${n}  E=${E_eV.toFixed(4)} eV`, lineWidth:1.8});
    });
    plot.opts.xlim = [0, L_ang];
    plot.opts.ylim = [0, ymax*1.15 || 1];
    plot.setSeries(series);
    plot.draw();
    headEl.querySelector('span').textContent = 'x in Å · L = '+L_ang.toFixed(3)+' Å';
  }

  checksWrap.addEventListener('change', render);
  window.addEventListener('resize', render);
  tabControllers.box = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 08 — CLASSICAL vs QUANTUM DETECTOR MISMATCH
   (combines the two-detector-angle scenario: classical local-hidden-variable
   prediction vs the quantum entangled-pair prediction, toggled in place)
   ========================================================================= */
(function(){
  const canvas = document.getElementById('bellCanvas');
  const ctx = canvas.getContext('2d');
  const thetaEl = document.getElementById('bellTheta'), phiEl = document.getElementById('bellPhi');
  const thetaVal = document.getElementById('bellThetaVal'), phiVal = document.getElementById('bellPhiVal');
  const headEl = document.getElementById('bellHead'), diffEl = document.getElementById('bellDiffReadout');
  const probEl = document.getElementById('bellProbReadout');
  const modeClassical = document.getElementById('bellClassical'), modeQuantum = document.getElementById('bellQuantum');
  const blueColor = '#2f6fb3', greenColor = '#2f9e5c';

  function resize(){
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(rect.width,50), h = Math.max(rect.height,50);
    if(canvas.width !== Math.round(w*DPR) || canvas.height !== Math.round(h*DPR)){
      canvas.width = Math.round(w*DPR); canvas.height = Math.round(h*DPR);
    }
    ctx.setTransform(DPR,0,0,DPR,0,0);
    return {w,h};
  }

  function render(){
    const {w,h} = resize();
    ctx.clearRect(0,0,w,h);

    const thetaDeg = parseFloat(thetaEl.value), phiDeg = parseFloat(phiEl.value);
    thetaVal.textContent = thetaDeg+'°'; phiVal.textContent = phiDeg+'°';
    const theta = thetaDeg*Math.PI/180, phi = phiDeg*Math.PI/180;

    const isQuantum = modeQuantum.checked;
    headEl.textContent = isQuantum ? 'Quantum mismatch scenario' : 'Classical mismatch scenario';

    let mismatch;
    if(isQuantum){
      mismatch = Math.pow(Math.sin(phi-theta), 2);
    } else {
      const c1=Math.cos(theta), c2=Math.cos(phi), s1=Math.sin(theta), s2=Math.sin(phi);
      mismatch = 1 - (c1*c1*c2*c2) - (s1*s1*s2*s2);
    }
    probEl.textContent = 'Mismatch probability: ' + mismatch.toFixed(4);
    diffEl.textContent = 'Δ = ' + Math.round(Math.abs(phi-theta)*180/Math.PI) + '°';

    const pad = 10;
    const size = Math.min(w,h) - pad*2;
    const scale = size/2.4;
    const cx = w/2, cy = h/2;
    const X = x => cx + x*scale, Y = y => cy - y*scale;

    ctx.strokeStyle = 'rgba(20,24,32,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(-1.2),Y(0)); ctx.lineTo(X(1.2),Y(0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(0),Y(-1.2)); ctx.lineTo(X(0),Y(1.2)); ctx.stroke();

    function drawVec(angle, color){
      ctx.strokeStyle = color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(X(0),Y(0)); ctx.lineTo(X(Math.sin(angle)), Y(Math.cos(angle))); ctx.stroke();
    }
    drawVec(theta, blueColor);
    drawVec(phi, greenColor);

    const start = Math.min(theta,phi), end = Math.max(theta,phi);
    const arcR = 0.18;
    ctx.strokeStyle = 'rgba(20,24,32,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for(let t=0;t<=100;t++){
      const a = start + (end-start)*(t/100);
      const px = X(arcR*Math.sin(a)), py = Y(arcR*Math.cos(a));
      if(t===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
    }
    ctx.stroke();

    ctx.fillStyle = '#1c2430'; ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('θ', X(Math.sin(theta)*1.08), Y(Math.cos(theta)*1.08));
    ctx.fillText('φ', X(Math.sin(phi)*1.08), Y(Math.cos(phi)*1.08));
  }

  [thetaEl, phiEl].forEach(el=> el.addEventListener('input', render));
  [modeClassical, modeQuantum].forEach(el=> el.addEventListener('change', render));
  window.addEventListener('resize', render);
  tabControllers.bell = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 09 — COMPTON SCATTERING
   ========================================================================= */
(function(){
  const c=2.99792458e8, m=9.10938e-31, h=6.62607e-34, eCharge=1.60218e-19;
  const defaultEnergies = [50,100,200,500,1000];
  const checksWrap = document.getElementById('comptonChecks');
  defaultEnergies.forEach((E,i)=>{
    const label = document.createElement('label');
    label.className = 'check-item on';
    label.innerHTML = `<input type="checkbox" checked data-e="${E}" style="accent-color:${PALETTE[i]}"> ${E} keV`;
    checksWrap.appendChild(label);
  });

  const shiftPlot = new Plot(document.getElementById('comptonShiftCanvas'), {
    xlabel:'Scattering angle θ (deg)', ylabel:'Δλ / λ', xlim:[0,180], ylim:[0,4], xticks:[0,50,100,150], legendPos:'top-left'
  });
  const speedPlot = new Plot(document.getElementById('comptonSpeedCanvas'), {
    xlabel:'Scattering angle θ (deg)', ylabel:'v / c', xlim:[0,180], ylim:[0,1], xticks:[0,50,100,150], legendPos:'top-left'
  });
  const anglePlot = new Plot(document.getElementById('comptonAngleCanvas'), {
    xlabel:'Scattering angle θ (deg)', ylabel:'Recoil angle φ (deg)', xlim:[0,180], ylim:[0,90], xticks:[0,50,100,150], legendPos:'top-right'
  });

  const thetaDeg = linspace(1e-5, 180, 400);
  const thetaRad = thetaDeg.map(d=> d*Math.PI/180);

  const eCustomOn = document.getElementById('eCustomOn'), eCustom = document.getElementById('eCustom'), eCustomVal = document.getElementById('eCustomVal');
  const customColor = '#111827';

  function computeFor(E_keV){
    const E_J = E_keV*1e3*eCharge;
    const lambda_m = (h*c)/E_J;
    const delta_lambda = thetaRad.map(th => (h/(m*c))*(1-Math.cos(th)));
    const frac_shift = delta_lambda.map(dl => dl/lambda_m);

    const lambda_prime = delta_lambda.map(dl => lambda_m+dl);
    const v_over_c = lambda_prime.map((lp,i)=>{
      const E_prime_J = (h*c)/lp;
      const term = (m*c*c)/(E_J - E_prime_J + m*c*c);
      return Math.sqrt(Math.max(0,1-term*term));
    });

    const alpha = h/(m*c*lambda_m);
    const phiDeg = thetaRad.map(th=>{
      const numerator = Math.sin(th);
      const denominator = 1+alpha*(1-Math.cos(th))-Math.cos(th);
      return Math.atan2(numerator, denominator)*180/Math.PI;
    });

    return { frac_shift, v_over_c, phiDeg };
  }

  function render(){
    eCustomVal.textContent = eCustom.value;
    const shiftSeries=[], speedSeries=[], angleSeries=[];
    checksWrap.querySelectorAll('input[type=checkbox]').forEach((cb,i)=>{
      cb.closest('.check-item').classList.toggle('on', cb.checked);
      if(!cb.checked) return;
      const E = parseFloat(cb.dataset.e);
      const r = computeFor(E);
      const label = E+' keV', color = PALETTE[i];
      shiftSeries.push({x:thetaDeg, y:r.frac_shift, color, label, lineWidth:1.5});
      speedSeries.push({x:thetaDeg, y:r.v_over_c, color, label, lineWidth:1.5});
      angleSeries.push({x:thetaDeg, y:r.phiDeg, color, label, lineWidth:1.5});
    });
    if(eCustomOn.checked){
      const E = parseFloat(eCustom.value);
      const r = computeFor(E);
      const label = E+' keV (custom)';
      shiftSeries.push({x:thetaDeg, y:r.frac_shift, color:customColor, label, lineWidth:1.8, dash:[5,3]});
      speedSeries.push({x:thetaDeg, y:r.v_over_c, color:customColor, label, lineWidth:1.8, dash:[5,3]});
      angleSeries.push({x:thetaDeg, y:r.phiDeg, color:customColor, label, lineWidth:1.8, dash:[5,3]});
    }
    shiftPlot.setSeries(shiftSeries); shiftPlot.draw();
    speedPlot.setSeries(speedSeries); speedPlot.draw();
    anglePlot.setSeries(angleSeries); anglePlot.draw();
  }

  checksWrap.addEventListener('change', render);
  eCustomOn.addEventListener('change', render);
  eCustom.addEventListener('input', render);

  document.getElementById('comptonTabs').addEventListener('click', e=>{
    const btn = e.target.closest('.subtab-btn');
    if(!btn) return;
    document.querySelectorAll('#comptonTabs .subtab-btn').forEach(b=> b.classList.toggle('active', b===btn));
    ['shift','speed','angle'].forEach(name=>{
      document.getElementById('compton-'+name).classList.toggle('active', name===btn.dataset.sub);
    });
    render();
  });

  window.addEventListener('resize', render);
  tabControllers.compton = { onShow: render };
  render();
})();

/* =========================================================================
   TASK 10 — HYDROGEN-LIKE ATOMIC ORBITALS
   ========================================================================= */
(function(){
  const bohrRadius = 0.529177, Z = 1;

  function factorial(n){ let r=1; for(let i=2;i<=n;i++) r*=i; return r; }

  function genLaguerre(k, alpha, x){
    if(k === 0) return 1;
    let Lkm1 = 1, Lk = 1+alpha-x;
    if(k === 1) return Lk;
    for(let i=2;i<=k;i++){
      const Lk1 = ((2*i-1+alpha-x)*Lk - (i-1+alpha)*Lkm1)/i;
      Lkm1 = Lk; Lk = Lk1;
    }
    return Lk;
  }

  function assocLegendre(l, m, x){
    m = Math.abs(m);
    let pmm = 1.0;
    if(m > 0){
      const somx2 = Math.sqrt(Math.max(0,(1-x)*(1+x)));
      let fact = 1.0;
      for(let i=1;i<=m;i++){ pmm *= -fact*somx2; fact += 2.0; }
    }
    if(l === m) return pmm;
    let pmmp1 = x*(2*m+1)*pmm;
    if(l === m+1) return pmmp1;
    let pll = 0;
    for(let ll=m+2; ll<=l; ll++){
      pll = ((2*ll-1)*x*pmmp1 - (ll+m-1)*pmm)/(ll-m);
      pmm = pmmp1; pmmp1 = pll;
    }
    return pll;
  }

  function sphHarmSq(l, m, theta){
    const am = Math.abs(m);
    const x = Math.cos(theta);
    const P = assocLegendre(l, am, x);
    const norm = (2*l+1)/(4*Math.PI) * factorial(l-am)/factorial(l+am);
    return norm*P*P;
  }

  function radialPart(n, l, r, norm){
    const rho = 2*Z*r/(n*bohrRadius);
    return norm*Math.exp(-rho/2)*Math.pow(rho,l)*genLaguerre(n-l-1, 2*l+1, rho);
  }

  function jetColor(t){
    t = Math.min(1,Math.max(0,t));
    const clamp = v=>Math.min(1,Math.max(0,v));
    const fv = 4*t;
    const r = clamp(Math.min(fv-1.5,-fv+4.5));
    const g = clamp(Math.min(fv-0.5,-fv+3.5));
    const b = clamp(Math.min(fv+0.5,-fv+2.5));
    return [Math.round(r*255), Math.round(g*255), Math.round(b*255)];
  }

  const orbitals = [
    { key:'d32', n:3, l:2, m:0, limit:7.5 },
    { key:'f43', n:4, l:3, m:2, limit:12.0 },
    { key:'g54', n:5, l:4, m:-4, limit:16.0 },
    { key:'p21', n:2, l:1, m:-1, limit:4.0 },
  ];

  const GRID2D = 110, GRID3D = 24;

  function buildOrbital(orb){
    const {n,l,m,limit} = orb;
    const norm = Math.sqrt(Math.pow(2*Z/(n*bohrRadius),3) * factorial(n-l-1)/(2*n*factorial(n+l)));
    const grid = linspace(-limit, limit, GRID2D);

    let sideMax = 0;
    const sideData = new Float64Array(GRID2D*GRID2D);
    for(let j=0;j<GRID2D;j++){
      const z = grid[j];
      for(let i=0;i<GRID2D;i++){
        const x = grid[i];
        const r = Math.sqrt(x*x+z*z)+1e-15;
        const theta = Math.acos(Math.max(-1,Math.min(1, z/r)));
        const R = radialPart(n,l,r,norm);
        const val = R*R*sphHarmSq(l,m,theta);
        sideData[j*GRID2D+i] = val;
        if(val > sideMax) sideMax = val;
      }
    }

    let topMax = 0;
    const topData = new Float64Array(GRID2D*GRID2D);
    const thetaTop = Math.PI/2;
    const sphTop = sphHarmSq(l,m,thetaTop);
    for(let j=0;j<GRID2D;j++){
      const y = grid[j];
      for(let i=0;i<GRID2D;i++){
        const x = grid[i];
        const r = Math.sqrt(x*x+y*y)+1e-15;
        const R = radialPart(n,l,r,norm);
        const val = R*R*sphTop;
        topData[j*GRID2D+i] = val;
        if(val > topMax) topMax = val;
      }
    }

    const grid3 = linspace(-limit, limit, GRID3D);
    let maxVal3 = 0;
    const raw = [];
    for(let k=0;k<GRID3D;k++){
      const z = grid3[k];
      for(let j=0;j<GRID3D;j++){
        const y = grid3[j];
        for(let i=0;i<GRID3D;i++){
          const x = grid3[i];
          const r = Math.sqrt(x*x+y*y+z*z)+1e-15;
          const theta = Math.acos(Math.max(-1,Math.min(1, z/r)));
          const R = radialPart(n,l,r,norm);
          const val = R*R*sphHarmSq(l,m,theta);
          if(val > maxVal3) maxVal3 = val;
          raw.push({x,y,z,val});
        }
      }
    }
    const threshold = 0.05*maxVal3;
    const pts = raw.filter(p=>p.val > threshold);

    function rasterize(data, maxV){
      const off = document.createElement('canvas');
      off.width = GRID2D; off.height = GRID2D;
      const octx = off.getContext('2d');
      const img = octx.createImageData(GRID2D, GRID2D);
      for(let idx=0; idx<GRID2D*GRID2D; idx++){
        const t = maxV > 0 ? data[idx]/maxV : 0;
        const [r,g,b] = jetColor(t);
        img.data[idx*4]=r; img.data[idx*4+1]=g; img.data[idx*4+2]=b; img.data[idx*4+3]=255;
      }
      octx.putImageData(img,0,0);
      return off;
    }

    return {
      limit,
      sideImg: rasterize(sideData, sideMax),
      topImg: rasterize(topData, topMax),
      pts, maxVal3
    };
  }

  const cache = {};
  function getData(key){
    if(!cache[key]) cache[key] = buildOrbital(orbitals.find(o=>o.key===key));
    return cache[key];
  }

  const sidePlot = new Plot(document.getElementById('orbitalSideCanvas'), { xlabel:'x / Å', ylabel:'z / Å', equalAspect:true, legend:false });
  const topPlot = new Plot(document.getElementById('orbitalTopCanvas'), { xlabel:'x / Å', ylabel:'y / Å', equalAspect:true, legend:false });
  const canvas3D = document.getElementById('orbital3DCanvas');
  const ctx3D = canvas3D.getContext('2d');

  function draw3D(data){
    const rect = canvas3D.getBoundingClientRect();
    const w = Math.max(rect.width,50), h = Math.max(rect.height,50);
    if(canvas3D.width !== Math.round(w*DPR)){ canvas3D.width=Math.round(w*DPR); canvas3D.height=Math.round(h*DPR); }
    ctx3D.setTransform(DPR,0,0,DPR,0,0);
    ctx3D.clearRect(0,0,w,h);

    const azim = -60*Math.PI/180, elev = 30*Math.PI/180;
    const ca=Math.cos(azim), sa=Math.sin(azim), ce=Math.cos(elev), se=Math.sin(elev);
    const projected = data.pts.map(p=>{
      const x1 = p.x*ca - p.y*sa, y1 = p.x*sa + p.y*ca, z1 = p.z;
      const y2 = y1*ce - z1*se, z2 = y1*se + z1*ce;
      return { sx:x1, sy:z2, depth:y2, val:p.val };
    });
    projected.sort((a,b)=> a.depth-b.depth);

    const scale = Math.min(w,h)*0.42/data.limit;
    const cx = w/2, cy = h/2;
    projected.forEach(p=>{
      const t = p.val/data.maxVal3;
      const [r,g,b] = jetColor(t);
      ctx3D.fillStyle = `rgba(${r},${g},${b},0.35)`;
      ctx3D.beginPath();
      ctx3D.arc(cx+p.sx*scale, cy-p.sy*scale, 1.3, 0, Math.PI*2);
      ctx3D.fill();
    });

    ctx3D.strokeStyle = 'rgba(0,0,0,0.28)'; ctx3D.lineWidth = 1;
    ctx3D.strokeRect(0.5,0.5,w-1,h-1);
  }

  let currentKey = 'd32';
  function render(){
    const data = getData(currentKey);
    sidePlot.opts.xlim = [-data.limit,data.limit]; sidePlot.opts.ylim = [-data.limit,data.limit];
    sidePlot.opts.customFill = (ctx,mL,mT,plotW,plotH)=>{ ctx.imageSmoothingEnabled=true; ctx.drawImage(data.sideImg,mL,mT,plotW,plotH); };
    sidePlot.draw();

    topPlot.opts.xlim = [-data.limit,data.limit]; topPlot.opts.ylim = [-data.limit,data.limit];
    topPlot.opts.customFill = (ctx,mL,mT,plotW,plotH)=>{ ctx.imageSmoothingEnabled=true; ctx.drawImage(data.topImg,mL,mT,plotW,plotH); };
    topPlot.draw();

    draw3D(data);
  }

  document.getElementById('orbitalTabs').addEventListener('click', e=>{
    const btn = e.target.closest('.subtab-btn');
    if(!btn) return;
    document.querySelectorAll('#orbitalTabs .subtab-btn').forEach(b=> b.classList.toggle('active', b===btn));
    currentKey = btn.dataset.orb;
    render();
  });

  window.addEventListener('resize', render);
  tabControllers.orbitals = { onShow: render };
  render();
})();
