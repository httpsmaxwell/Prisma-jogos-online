import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDrawingLive,validateDrawingPreview} from './drawing-live.mjs';
const artistId='10000000-0000-4000-8000-000000000001',viewerId='20000000-0000-4000-8000-000000000001',roundId='30000000-0000-4000-8000-000000000001';
const view={phase:'drawing',roundId,artistId,matchId:'match-1',drawingRevision:0,players:[{id:artistId},{id:viewerId}]};
const frame=(seq=0)=>({matchId:view.matchId,roundId,artistId,streamId:crypto.randomUUID(),drawingRevision:0,seq,segment:0,version:1,stroke:{id:'stroke-1',color:'#232321',width:5,points:[[.1,.2],[.2,.3]]}});
function fixture(id=artistId){
 let clock=0,online=true;const channels=[],removed=[];
 const client={realtime:{isConnected:()=>online},removeChannel:async c=>removed.push(c),channel(topic,options){const c={topic,options,state:'joining',sent:[],on(type,filter,fn){this.receive=fn;return this;},subscribe(fn){this.status=fn;return this;},send:async function(p){this.sent.push(p);return 'ok';}};channels.push(c);return c;}};
 const received=[],live=createDrawingLive({client,code:'traco-abc1234',identity:{id},onDrawing:v=>received.push(v),now:()=>clock});
 return {live,channels,removed,received,advance:()=>clock+=80,offline:()=>online=false,ready(){const c=channels.at(-1);c.state='joined';c.status('SUBSCRIBED');return c;}};
}
test('private drawing channel uses round and artist, never sends over disconnected HTTP fallback',()=>{
 const f=fixture();f.live.update({...view,phase:'choosing'});assert.equal(f.channels.length,0);f.live.update(view);
 const c=f.channels[0];assert.equal(c.topic,`traco-live:traco-abc1234:${roundId}:${artistId}`);assert.deepEqual(c.options,{config:{private:true,broadcast:{self:false,ack:false}}});
 assert.equal(f.live.send(frame()),false);f.ready();assert.equal(f.live.send(frame()),true);assert.equal(c.sent.length,1);assert.equal(f.live.send(frame(1)),false);
 f.advance();f.offline();assert.equal(f.live.send(frame(2)),false);assert.equal(c.sent.length,1);f.live.close();assert.equal(f.removed.length,1);assert.equal(f.live.send(frame(3)),false);
});
test('previews reject wrong artist, stale context, malformed points and destructive revisions',()=>{
 for(const changes of [{artistId:viewerId},{roundId:'old'},{matchId:'old'},{drawingRevision:1},{segment:2000},{stroke:{...frame().stroke,points:[[2,0]]}},{stroke:{...frame().stroke,points:Array.from({length:101},()=>[0,0])}}])assert.equal(validateDrawingPreview({...frame(),...changes},view),null);
 const f=fixture(viewerId);f.live.update(view);f.ready();assert.equal(f.live.send(frame()),false);f.live.close();
});
test('viewer accepts fresh stroke frames, rejects duplicates, retired streams and old round channels',()=>{
 const f=fixture(viewerId);f.live.update(view);const c=f.ready(),a=frame(10);c.receive({payload:a});c.receive({payload:a});c.receive({payload:{...a,seq:9}});assert.equal(f.received.length,1);
 const b=frame(0);c.receive({payload:b});c.receive({payload:{...a,seq:11}});assert.equal(f.received.length,2);
 f.live.update({...view,drawingRevision:1});c.receive({payload:{...b,seq:1}});assert.equal(f.received.length,2);
 c.receive({payload:{...b,seq:2,drawingRevision:1}});assert.equal(f.received.length,3);
 f.live.update({...view,roundId:'40000000-0000-4000-8000-000000000001'});c.receive({payload:{...b,seq:3,drawingRevision:1}});assert.equal(f.received.length,3);assert.equal(f.channels.length,2);f.live.close();
});
test('transport sequence survives UI counters resetting and a new artist stream starts fresh',()=>{
 const f=fixture();f.live.update(view);const c=f.ready();f.live.send(frame(100));f.advance();f.live.send(frame(0));assert.equal(c.sent[0].payload.seq,0);assert.equal(c.sent[1].payload.seq,1);assert.equal(c.sent[0].payload.streamId,c.sent[1].payload.streamId);f.live.close();
});
test('migration keeps room state private and restricts private topics to current round artist and members',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/202612110001_traco_live_drawing.sql',import.meta.url),'utf8');
 assert.match(sql,/security definer set search_path = ''/);assert.match(sql,/state->>'roundId'=pg_catalog.split_part/);assert.match(sql,/state->>'artistId'=pg_catalog.split_part/);assert.match(sql,/p->>'id'=\(select auth.uid\(\)\)::text/);assert.match(sql,/not p_write or r.state->>'artistId'=\(select auth.uid\(\)\)::text/);assert.doesNotMatch(sql,/grant select on public.prisma_rooms|disable row level security|alter table realtime.messages/i);
});
