import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function fixture({muted=false,hidden=false}={}){
 const voices=[],peaks=[],events=new Map(),buzz=[];
 class Source{constructor(){this.frequency={value:0};this.stopped=0;voices.push(this);}connect(node){return node;}disconnect(){this.disconnected=true;}start(){}stop(){this.stopped++;}}
 class Audio{constructor(){this.currentTime=0;this.state='running';this.destination={};this.sampleRate=1000;}createOscillator(){return new Source();}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime:value=>peaks.push(value)},connect(){}};}createBuffer(){return {getChannelData:()=>new Float32Array(250)};}createBufferSource(){return new Source();}createBiquadFilter(){return {frequency:{value:0},connect:node=>node};}}
 const document={hidden,documentElement:{classList:{contains:()=>false}},addEventListener:(name,fn)=>events.set(name,fn)};
 const context=vm.createContext({window:{PrismaFeedback:{audio:{actionPeak:.05,resultPeak:.08,maxPeak:.1}}},AudioContext:Audio,document,navigator:{vibrate:p=>buzz.push(p)},localStorage:{getItem:()=>muted?'0':'1',setItem(){}},matchMedia:()=>({matches:false}),cancelAnimationFrame(){}});
 const code=readFileSync(new URL('./fx.mjs',import.meta.url),'utf8').replaceAll('export ','');vm.runInContext(code+';globalThis.fx={play,buzz,toggleSound};',context);
 return {fx:context.fx,voices,peaks,buzz,document,hide(){document.hidden=true;events.get('visibilitychange')?.();}};
}
test('ações e resultados respeitam picos compartilhados e não usam ganho de ruído alto',()=>{const f=fixture();f.fx.play('deal');assert.ok(f.peaks.every(p=>p<=.05));f.fx.play('win');assert.ok(f.peaks.every(p=>p<=.08));});
test('aba oculta e som desligado não emitem novas vozes nem vibração',()=>{for(const options of [{hidden:true},{muted:true}]){const f=fixture(options);f.fx.play('win');f.fx.buzz(35);assert.equal(f.voices.length,0);assert.equal(f.buzz.length,0);}});
test('silenciar ou ocultar cancela vozes já agendadas',()=>{for(const action of ['mute','hide']){const f=fixture();f.fx.play('deal',1);const source=f.voices[0],before=source.stopped;if(action==='mute')f.fx.toggleSound();else f.hide();assert.ok(source.stopped>before);}});
