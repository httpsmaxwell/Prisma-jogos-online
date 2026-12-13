import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const catalog=html.slice(html.indexOf('wrap.innerHTML = GAMES.map'),html.indexOf('/* Roleta de escolha'));
const spin=html.slice(html.indexOf('function spinRoulette()'),html.indexOf('function closeRoulette()'));

function fixture({reduced=false,hidden=false}={}){
 const games=Array.from({length:12},(_,i)=>({nome:'Jogo '+i,url:'jogo-'+i+'/index.html'})),flights=[],timers=[];
 const classes=()=>({add(){},remove(){}});
 const rect=(left,top=250)=>({left,top,right:left+100,bottom:top+100,width:100,height:100});
 const wrap={hidden,innerHTML:'',querySelectorAll(selector){
  return [...this.innerHTML.matchAll(/<a\s+([^>]+)>/g)].filter(([,attrs])=>!selector.includes('[data-roulette-game]')||attrs.includes('data-roulette-game')).map(([,attrs],i)=>({getBoundingClientRect:()=>rect(i*110,500),attrs}));
 }};
 const cards=Array.from({length:48},(_,i)=>({getBoundingClientRect:()=>rect(i*110),offsetWidth:100}));
 const context=vm.createContext({GAMES:games,wrap,spinning:false,rouletteRun:0,selectedGame:null,flyLayer:null,
  pickBtn:{},rPanel:{},rStatus:{},rWindow:{getBoundingClientRect:()=>rect(0),clientWidth:320,classList:classes()},
  rTrack:{style:{},querySelectorAll:()=>cards,querySelector:()=>cards[24]},
  cancelRoulette(){context.rouletteRun++;},ensureAudio(){},coverMarkup:()=>'<span></span>',playRiseSound(){},
  document:{documentElement:{classList:{contains:()=>false}},body:{appendChild(){}},createElement(){const node={style:{},appendChild(child){flights.push(child);}};return node;}},
  matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>fn(),setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;}
 });
 vm.runInContext(catalog+spin+';spinRoulette();',context);
 return {flights,timers,wrap};
}

test('roulette flies all 12 eligible cards even when GTA is an extra catalog card',()=>{
 const f=fixture();assert.equal(f.wrap.querySelectorAll('.game').length,13);
 assert.equal(f.flights.length,12,'extra card must not disable the original flight');
 assert.match(f.flights[0].style.transition,/transform 1000ms cubic-bezier\(\.22,\.65,\.2,1\) 0ms/);
 assert.match(f.flights[1].style.transition,/55ms/);assert.equal(f.timers[0].ms,1705);
});

test('reduced motion and reroll without visible source cards skip the flight',()=>{
 for(const options of [{reduced:true},{hidden:true}]){
  const f=fixture(options);assert.equal(f.flights.length,0);assert.equal(f.timers[0].ms,0);
 }
});
