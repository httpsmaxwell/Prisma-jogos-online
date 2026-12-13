import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
test('aviso de vez não vibra silenciado nem com aba oculta',()=>{const block=source.slice(source.indexOf('if(myTurn&&!wasMyTurn)'),source.indexOf('wasMyTurn=myTurn;')+'wasMyTurn=myTurn;'.length);for(const options of [{soundEnabled:false,hidden:false},{soundEnabled:true,hidden:true},{soundEnabled:true,hidden:false}]){const calls=[];vm.runInNewContext(block,{...options,myTurn:true,wasMyTurn:false,document:{hidden:options.hidden},navigator:{vibrate:value=>calls.push(value)}});assert.equal(calls.length,options.soundEnabled&&!options.hidden?1:0);}});

function audioFixture({hidden=false,muted=false}={}){
 const voices=[],peaks=[],events=new Map(),button={setAttribute(){}};
 class Audio{constructor(){this.currentTime=0;this.state='running';this.destination={};}createOscillator(){const voice={stopped:0,frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){this.stopped++;}};voices.push(voice);return voice;}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime:value=>peaks.push(value)},connect(){},disconnect(){}};}}
 const document={hidden,addEventListener:(name,fn)=>events.set(name,fn)};
 const context={window:{AudioContext:Audio,PrismaFeedback:{audio:{actionPeak:.05,maxPeak:.1}}},document,localStorage:{getItem:()=>muted?'0':'1',setItem(){}},$:()=>button};
 const fragment=source.slice(source.indexOf('let soundEnabled=true'),source.indexOf('function reducedMotion()'));
 vm.runInNewContext(fragment+';globalThis.api={tone};',context);
 return {voices,peaks,tone:context.api.tone,mute:()=>button.onclick(),hide(){document.hidden=true;events.get('visibilitychange')?.();}};
}
test('tom do Uno respeita pico comum e silêncio por preferência ou aba oculta',()=>{
 const f=audioFixture();f.tone('draw');assert.equal(f.voices.length,1);assert.ok(f.peaks.every(value=>value<=.05));
 for(const options of [{hidden:true},{muted:true}]){const silent=audioFixture(options);silent.tone('play');assert.equal(silent.voices.length,0);}
});
test('silenciar ou ocultar o Uno cancela o tom ativo',()=>{
 for(const action of ['mute','hide']){const f=audioFixture();f.tone('play');const voice=f.voices[0],before=voice.stopped;f[action]();assert.ok(voice.stopped>before);}
});
