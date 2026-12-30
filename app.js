'use strict';
const $=id=>document.getElementById(id);
function surface(el){
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,2);
  el.width=w*d;el.height=h*d;const g=el.getContext('2d');g.scale(d,d);return [g,w,h];
}
function line(g,p,color,width=1,dash=[]){
  g.beginPath();g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;
  p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();g.setLineDash([]);
}
const seq=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches,phase=0,last=0;
const field=$('field'),mesh=document.createElement('canvas');
let path=[];
function landscape(){
  const [g,w,h]=surface(field);mesh.width=field.width;mesh.height=field.height;
  const m=mesh.getContext('2d');m.scale(mesh.width/w,mesh.height/h);
  const z=(x,y)=>.54*Math.exp(-((x-.64)**2/.04+(y-.4)**2/.092))+.29*Math.exp(-((x-.23)**2/.029+(y-.73)**2/.10))+.085*Math.cos(8*x+3*y)+.045*Math.sin(7*y-4*x);
  const pt=(x,y,a=z(x,y))=>[w*(.30+.67*x-.25*y),h*(.43+.195*x+.28*y-a)];
  for(let k=0;k<=10;k++){
    let a=k/10;line(m,[pt(a,0,-.04),pt(a,1,-.04)],'#adc3ba',.7,[2,4]);
    line(m,[pt(0,a,-.04),pt(1,a,-.04)],'#adc3ba',.7,[2,4]);
  }
  for(let i=0;i<=70;i++){
    let y=i/70,points=seq(100,x=>pt(x,y));
    if(i){
      let old=seq(100,x=>pt(x,y-1/70));
      m.beginPath();[...points,...old.reverse()].forEach(([x,y])=>m.lineTo(x,y));
      m.closePath();m.fillStyle='#f1f7ef';m.fill();m.fillStyle='rgba(6,124,108,'+(.05+.20*(1-y))+')';m.fill();
      for(let j=0;j<=48;j++)line(m,[pt(j/48,y-1/70),pt(j/48,y)],'#16796e99',.7);
    }
    line(m,points,'#006d62',.87);
  }
  path=seq(180,t=>pt(.025+.94*t,.83-.51*t+.084*Math.sin(6*t)));
  line(m,path,'#fafaf5',4);line(m,path,'#ca5123',2.1);
  for(let j=0;j<=180;j+=18){
    const [x,y]=path[j];m.beginPath();m.arc(x,y,3.6,0,7);m.fillStyle='#c95021';m.fill();m.strokeStyle='#fff';m.lineWidth=1.2;m.stroke()
  }
  drawField();
}
function drawField(){
  const g=field.getContext('2d'),w=field.clientWidth,h=field.clientHeight;
  g.clearRect(0,0,w,h);g.drawImage(mesh,0,0,w,h);
  const [x,y]=path[Math.round(180*phase)];
  for(const [r,color] of [[13,'#d65c2938'],[6,'white'],[4.5,'#ca5123']]){
    g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=color;g.fill()
  }
}
function tick(t){
  if(!moving)return;
  if(t-last>32){phase=(phase+Math.min(65,t-last)/9200)%1;last=t;if(field.getBoundingClientRect().bottom>0)drawField()}
  requestAnimationFrame(tick)
}
function motion(){
  $('motion').textContent=moving?'Ⅱ':'▶';
  $('motion').title=(moving?'Pause':'Play')+' illustration';$('motion').setAttribute('aria-label',$('motion').title);
  if(moving)requestAnimationFrame(tick)
}
$('motion').onclick=()=>{moving=!moving;motion()};
const inputs=['pause','ambient','power','load'].map($);
function simulate(pause,ambient,power,load){
  // Synthetic two-state plant, with a one-minute explicit integration step.
  const room={t:-19,goods:-19,on:false};
  function thermostat(r,off){
    if(r.t>=-18)r.on=true;if(r.t<=-20)r.on=false;
    return off?0:Number(r.on);
  }
  function step(r,i,stop){
    const on=thermostat(r,i>=0&&i<stop);
    const flow=(r.goods-r.t)*(.006+load*.00016);
    r.goods-=flow/(2+load*.12);
    r.t+=.00145*(ambient-r.t)+flow+.002*Math.sin(i/18)-.205*on*power/100;
    return on;
  }
  // Centered least squares: delta T = a*(ambient - T) + b*on + c.
  let X=0,U=0,Y=0,XX=0,UU=0,XU=0,XY=0,UY=0;
  const data=[],n=720;
  for(let i=-n;i<0;i++){
    const t=room.t,x=ambient-t,u=step(room,i,0),y=room.t-t;
    X+=x;U+=u;Y+=y;XX+=x*x;UU+=u*u;XU+=x*u;XY+=x*y;UY+=u*y;
    if(i>=-120)data.push([i,t,null,t]);
  }
  XX-=X*X/n;UU-=U*U/n;XU-=X*U/n;XY-=X*Y/n;UY-=U*Y/n;
  const det=XX*UU-XU*XU;
  const a=det>1e-8?(XY*UU-UY*XU)/det:.00145,b=det>1e-8?(UY*XX-XY*XU)/det:-.205*power/100,c=(Y-a*X-b*U)/n;
  const base={...room},twin={...room};
  const mass=2+load*.12,heat=r=>r.t+mass*r.goods,initial=heat(room);
  const energy=[[0,0],[0,0]];
  for(let i=0;i<=360;i++){
    data.push([i,room.t,twin.t,base.t]);
    if(i===360)break;
    energy[0][i<60?0:1]+=step(room,i,pause)*power/6000;
    energy[1][i<60?0:1]+=step(base,i,0)*power/6000;
    twin.t+=a*(ambient-twin.t)+b*thermostat(twin,i<pause)+c;
  }
  [room,base].forEach((r,j)=>{energy[j][1]+=(heat(r)-initial)/(.205*60)});
  data.energy=energy;
  return data;
}
const rates=['kw','high','low'].map($);
function price(){
  const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const [kw,high,low]=rates.map(e=>e.valueAsNumber);
  const ok=rates.every(e=>Number.isFinite(e.valueAsNumber)&&e.validity.valid);
  const [actual,base]=data.energy.map(([x,y])=>Math.round(kw*(x*high+y*low)));
  const delta=base-actual;
  $('costTitle').textContent=(ok&&delta<0?'Extra cost':'Savings')+' · Noon to 6 pm';
  const days=$('days').valueAsNumber,validDays=$('days').validity.valid;
  const loss=ok&&validDays&&days>0&&delta<0;
  $('annualTitle').textContent=loss?'Annual extra cost':'Annual savings';
  $('annual').textContent=ok&&validDays?currency.format(Math.abs(delta)*days/100):'N/A';
  $('annual').style.color=loss?'#ffd1ab':'';
  $('scenarioTitle').textContent=ok&&delta<0?'Annual extra cost':'Annual savings';
  for(const count of [50,100,200]){
    const cell=$('scenario'+count);
    cell.textContent=ok?currency.format(Math.abs(delta)*count/100):'N/A';
    cell.parentElement.classList.toggle('selected',ok&&validDays&&days===count);
  }
  $('calculation').textContent=!validDays?'Enter a whole number of days from 0 to 365.':ok?currency.format(Math.abs(delta)/100)+' × '+days+(days===1?' day':' days'):'';
  $('savings').textContent=ok?currency.format(Math.abs(delta)/100):'N/A';
  $('savings').style.color=delta<0?'#ffd1ab':'';
  $('compare').textContent=ok?'No pause: '+currency.format(base/100)+' · Selected: '+currency.format(actual/100):'Enter 1–10,000 whole kW and rates from 0 to 999¢.';
  $('constraint').textContent=data.slice(120).some(r=>r[1]>-15)?'Above −15°C: this schedule exceeds the example limit.':'';
}
let data=[],pause=0,selected=null;
const fmt=t=>t.toFixed(2).replace('-','−')+'°C';
function update(){
  const settings=inputs.map((el,i)=>{
    const v=+el.value;$(el.id+'Val').textContent=v+[' min','°C','%','%'][i];
    el.style.setProperty('--v',100*(v-el.min)/(el.max-el.min)+'%');return v
  });
  pause=settings[0];data=simulate(...settings);selected=null;
  const future=data.slice(120),peak=Math.max(...future.map(r=>r[1])),above=future.slice(0,-1).filter(r=>r[1]>-15).length;
  $('peak').textContent=fmt(peak);$('above').textContent=above+' min';
  $('error').textContent=(future.reduce((s,r)=>s+Math.abs(r[1]-r[2]),0)/future.length).toFixed(2)+'°C';
  const peakBase=Math.max(...future.map(r=>r[3]));
  $('result').textContent=(pause?'With a '+pause+'-minute pause, the room peaks at '+fmt(peak)+', versus '+fmt(peakBase)+' without a pause. ':'Cooling stays available throughout the simulation. ')+(above?'The room spends '+above+' minute'+(above===1?'':'s')+' above the example threshold.':'The room stays at or below the example threshold.');
  price();plot();
}
const chart=$('chart');
function plot(){
  const [g,w,h]=surface(chart),l=36,r=w-12,b=h-33,t=25;
  let nums=data.flatMap(row=>row.slice(1)).filter(Number.isFinite);
  const lo=Math.floor(Math.min(-20,...nums))-0.2,hi=Math.ceil(Math.max(-14,...nums))+.25;
  const x=i=>l+(i+120)*(r-l)/480,y=v=>b-(v-lo)*(b-t)/(hi-lo);
  g.font='11px -apple-system, Arial';g.fillStyle='#faf0e5';g.fillRect(x(0),t,x(pause)-x(0),b-t);
  g.fillStyle='#526566';g.textAlign='right';
  for(let v=-20;v<=hi;v+=Math.max(2,Math.ceil((hi-lo)/5))){
    line(g,[[l,y(v)],[r,y(v)]],'#dce5e1',.8);g.fillText(v+'°',l-7,y(v)+4)
  }
  g.textAlign='center';
  for(let i=-120;i<=360;i+=w<490?120:60)g.fillText((12+i/60)+':00',Math.min(w-17,x(i)),b+19);
  line(g,[[l,y(-15)],[r,y(-15)]],'#bd835e',1,[3,4]);
  line(g,[[x(0),t],[x(0),b]],'#a4b4ae',1,[4,3]);
  g.fillStyle='#9a461e';g.textAlign='left';g.fillText(pause?'Cooling paused · '+pause+' min':'Forecast starts',x(0),14);
  g.textAlign='right';g.fillText('−15°C',r,y(-15)-4);
  for(const [k,col,thick,dash] of [[3,'#9badb1',1.8,[]],[1,'#00685e',2.4,[]],[2,'#c65323',2,[6,4]]])
    line(g,data.filter(row=>row[k]!==null).map(row=>[x(row[0]),y(row[k])]),col,thick,dash);
  const tip=$('tip');tip.hidden=selected===null;
  if(selected!==null){
    const [i,s,f,base]=data[selected],px=x(i);
    line(g,[[px,t],[px,b]],'#405859');g.fillStyle='#00685e';g.beginPath();g.arc(px,y(s),4,0,7);g.fill();
    tip.textContent=Math.floor((720+i)/60)+':'+String((720+i)%60).padStart(2,'0')+'\nSensor: '+fmt(s)+(f===null?'\nTraining period':'\nTwin: '+fmt(f))+'\nNo pause: '+fmt(base);
    tip.style.left=Math.max(0,px>w/2?px-tip.offsetWidth-8:px+8)+'px'
  }
}
chart.onpointermove=chart.onpointerdown=e=>{selected=Math.max(0,Math.min(480,Math.round((e.clientX-chart.getBoundingClientRect().left-36)*480/(chart.clientWidth-48))));plot()};
chart.onpointerleave=chart.onblur=()=>{selected=null;plot()};
chart.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selected=Math.min(480,Math.max(0,(selected??120)+(e.key==='ArrowLeft'?-5:5)));plot()}};
[...rates,$('days')].forEach(el=>el.oninput=price);
inputs.forEach(el=>el.oninput=update);$('reset').onclick=()=>{[...inputs,...rates,$('days')].forEach(el=>el.value=el.defaultValue);update()};
landscape();motion();update();window.addEventListener('resize',()=>{landscape();plot()});

const industrialInputs=['facility','sites','tariff','gain','fee','setup'].map($);
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2});
function industrial(){
  const [kw,count,cents,gain,fee,setup]=industrialInputs.map(el=>el.valueAsNumber);
  const invalid=industrialInputs.find(el=>!el.validity.valid);
  const spend=kw*8760*cents/100*count,gross=spend*gain/100,fees=fee*count,install=setup*count;
  const net=gross-fees;
  $('scope').textContent=invalid?'Check assumptions':count+' '+(count===1?'facility':'facilities')+' · USD';
  for(const [id,value] of Object.entries({net,spend,gross,fees,install,first:net-install,five:5*net-install})){
    $(id).textContent=invalid?'N/A':dollars.format(Math.abs(value)<.005?0:value);
    $(id).style.color=!invalid&&value<-.00499?'#ffd1ab':'';
  }
  const threshold=fees/spend*100;
  $('breakeven').textContent=invalid?invalid.labels[0].firstChild.textContent.trim()+': '+invalid.validationMessage:
    !fees?'No subscription to cover.':!spend||fees>spend?'Even eliminating all electricity use would not cover the subscription.':
    'Subscription break-even: '+(threshold<.01?'under 0.01':threshold.toFixed(2))+'% lower energy use.';
}
industrialInputs.forEach(el=>el.oninput=industrial);
$('resetIndustrial').onclick=()=>{industrialInputs.forEach(el=>el.value=el.defaultValue);industrial()};
industrial();
