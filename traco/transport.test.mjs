import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {withConnectionFeedback} from '../prisma-connection.mjs';
const code='traco-abc1234',key='prisma_traco_cloud_',id='10000000-0000-4000-8000-000000000001';
async function failedBoot(status,packet){
 const saved={provider:'supabase',code,name:'Ana',identity:{id}},values=new Map([[key+code,JSON.stringify(saved)],[key+'last',code]]);
 const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
 const page={hidden:false,addEventListener(){},removeEventListener(){}};
 let resolveError;const error=new Promise(resolve=>resolveError=resolve);
 const ctx={withConnectionFeedback,SUPABASE_CONFIG:{url:'https://mock.local',publishableKey:'public'},recordConnectionEvent(){},connectionReason(){return 'sala';},getPrismaSupabase:async()=>({}),getPrismaSession:async()=>({user:{id},access_token:'test'}),localStorage,document:page,crypto,structuredClone,AbortController,setTimeout,clearTimeout,setInterval,clearInterval,fetch:async()=>new Response(JSON.stringify(packet),{status,headers:{'Content-Type':'application/json'}})};
 const source=fs.readFileSync(new URL('./supabase-room.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
 vm.runInNewContext(source+'\nglobalThis.transport={connectCloudTrace,readCloudSession};',ctx);
 const api=ctx.transport.connectCloudTrace({roomCode:code,saved,onError:(message,details)=>resolveError({message,details})});
 let timeout;try{const failure=await Promise.race([error,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('O cliente não informou a falha inicial.')),1000);})]);return {failure,saved:ctx.transport.readCloudSession(code),last:localStorage.getItem(key+'last')};}finally{clearTimeout(timeout);api.close();}
}

test('invalid or expired room errors clear only that saved room and expose a fatal status',async()=>{
 for(const [status,error] of [[404,'Sala não encontrada. Confira o código ou peça um novo convite.'],[410,'Esta sala expirou após ficar inativa. Crie outra sala.']]){
  const result=await failedBoot(status,{error});assert.equal(result.saved,null);assert.equal(result.last,null);assert.equal(result.failure.details.status,status);assert.equal(result.failure.details.fatal,true);assert.equal(result.failure.details.transient,false);
 }
});

test('missing function and transient service errors preserve the saved invitation for retry',async()=>{
 for(const [status,packet] of [[404,{code:'NOT_FOUND',message:'Requested function was not found'}],[503,{error:'Serviço temporariamente indisponível.'}]]){
  const result=await failedBoot(status,packet);assert.equal(result.saved.code,code);assert.equal(result.last,code);assert.equal(result.failure.details.status,status);assert.equal(result.failure.details.fatal,false);
 }
});
