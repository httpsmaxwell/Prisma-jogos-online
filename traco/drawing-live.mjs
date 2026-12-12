// Prévia efêmera: nunca transporta palavras, palpites ou pontuação.
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export function validateDrawingPreview(value,view){
  if(!value||!uuid(value.streamId)||value.drawingRevision!==(view?.drawingRevision??0)||view?.phase!=='drawing'||value.matchId!==view.matchId||value.roundId!==view.roundId||value.artistId!==view.artistId||!Number.isSafeInteger(value.seq)||value.seq<0||!Number.isInteger(value.segment)||value.segment<0||value.segment>=2000||!Number.isSafeInteger(value.version)||value.version<0)return null;
  const s=value.stroke;
  if(!s||typeof s.id!=='string'||!/^[\w-]{1,128}$/.test(s.id)||!/^#[a-f0-9]{6}$/i.test(s.color)||![2,5,10,18].includes(s.width)||!Array.isArray(s.points)||!s.points.length||s.points.length>100)return null;
  if(!s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))return null;
  return {streamId:value.streamId,drawingRevision:value.drawingRevision,matchId:value.matchId,roundId:value.roundId,artistId:value.artistId,seq:value.seq,segment:value.segment,version:value.version,final:value.final===true,stroke:{id:s.id,color:s.color.toLowerCase(),width:s.width,points:s.points.map(p=>[...p])}};
}
export function createDrawingLive({client,code,identity,onDrawing=()=>{},now=Date.now}){
  const streamId=crypto.randomUUID();
  let view=null,channel=null,topic='',subscribed=false,closed=false,lastSent=-Infinity,lastSentSeq=-1,lastReceived=-1,receivedStream='',retiredStreams=new Set();
  function release(){const previous=channel;channel=null;topic='';subscribed=false;lastSent=-Infinity;lastSentSeq=lastReceived=-1;receivedStream='';retiredStreams.clear();if(previous)void client.removeChannel(previous);}
  function update(next){
    view=next;
    const valid=next?.phase==='drawing'&&uuid(next.roundId)&&uuid(next.artistId)&&next.players?.some(p=>p.id===identity.id&&!p.left);
    const wanted=!closed&&valid?'traco-live:'+code+':'+next.roundId+':'+next.artistId:'';
    if(wanted===topic)return;
    release();if(!wanted)return;topic=wanted;
    const current=client.channel(wanted,{config:{private:true,broadcast:{self:false,ack:false}}});channel=current;
    current.on('broadcast',{event:'drawing'},packet=>{
      if(closed||channel!==current||!subscribed||identity.id===view?.artistId)return;
      const frame=validateDrawingPreview(packet.payload,view);if(!frame||retiredStreams.has(frame.streamId))return;if(receivedStream!==frame.streamId){if(receivedStream)retiredStreams.add(receivedStream);while(retiredStreams.size>16)retiredStreams.delete(retiredStreams.values().next().value);receivedStream=frame.streamId;lastReceived=-1;}if(frame.seq<=lastReceived)return;lastReceived=frame.seq;onDrawing(frame);
    }).subscribe(status=>{if(channel===current)subscribed=status==='SUBSCRIBED';});
  }
  return {
    update,
    send(payload){
      if(closed||!channel||!subscribed||identity.id!==view?.artistId||channel.state!=='joined'||!client.realtime?.isConnected()||now()-lastSent<80)return false;
      const frame=validateDrawingPreview({...payload,streamId,seq:lastSentSeq+1},view);if(!frame)return false;
      lastSent=now();lastSentSeq=frame.seq;
      // send() tem fallback REST no SDK. As verificações acima garantem o caminho
      // WebSocket síncrono; não enfileirar prévias quando o canal cair.
      void channel.send({type:'broadcast',event:'drawing',payload:frame}).catch(()=>{});return true;
    },
    close(){closed=true;view=null;release();}
  };
}
