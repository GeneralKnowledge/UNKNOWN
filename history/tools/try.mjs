// A quick look at some worlds: node tools/try.mjs 1 2 3
import {Years,TRADES} from '../years.js';
for(const seed of process.argv.slice(2).map(Number)){let t=performance.now();const w=new Years({seed});for(let i=0;i<150;i++)w.step();const ms=performance.now()-t;const l=w.live().sort((a,b)=>b.pop-a.pop);
console.log('\n'+seed,ms.toFixed(0)+'ms','people/places',w.s.years.filter((_,i)=>i%25==0).map(y=>y[0]+'/'+y[1]).join(' '),'ever',w.s.people.length,'ended',w.s.places.filter(p=>p&&p.end!==null).length,'|',l.map(p=>p.pop).join(' '));
const k={};for(const e of w.s.events)if(e)k[e.kind]=(k[e.kind]||0)+1;console.log(Object.entries(k).sort((a,b)=>b[1]-a[1]).map(x=>x.join(' ')).join(', '));
const tot=TRADES.map((t,i)=>t.slice(0,6)+' '+Math.round(l.reduce((a,p)=>a+p.net[i],0)));console.log(tot.join(', '));
for(const p of l.slice(0,3))console.log(' ',p.name,p.why,'since',p.since,'folk',p.folk,p.pop,TRADES.map((t,i)=>[t.slice(0,5),Math.round(p.net[i])]).filter(x=>x[1]).join(' '),'price',p.price.map(v=>v.toFixed(1)).join(),'pass',p.pass.toFixed(0),'traded',p.traded.toFixed(0))}
