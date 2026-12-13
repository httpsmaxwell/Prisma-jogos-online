import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

for(const game of ['stop','forca','uno','traco']){
 test(game+': choosing another game closes the finished session before navigating',()=>{
  const source=readFileSync(new URL('../'+game+'/ui.mjs',import.meta.url),'utf8');
  const start=source.indexOf('function chooseAnotherGame('),end=source.indexOf('\n}',start)+2;
  assert(start>=0);let closed=0,prevented=0;const context={model:{phase:'finished'},location:{href:'old'},exit(){closed++;},leave(){closed++;},leaveSession(){closed++;}};
  vm.createContext(context);vm.runInContext(source.slice(start,end),context);
  const event={button:0,defaultPrevented:false,currentTarget:{href:'https://prisma.test/index.html'},preventDefault(){prevented++;}};
  context.chooseAnotherGame({...event,defaultPrevented:true});assert.equal(closed,0,'Turma interception owns navigation');
  context.chooseAnotherGame({...event,ctrlKey:true});assert.equal(closed,0,'opening a new tab leaves the original session alone');
  context.model.phase='result';context.chooseAnotherGame(event);assert.equal(closed,0,'intermediate rounds keep their exit confirmation');
  context.model.phase='finished';context.chooseAnotherGame(event);assert.equal(closed,1);assert.equal(context.location.href,event.currentTarget.href);assert.equal(prevented,2);
 });
}
