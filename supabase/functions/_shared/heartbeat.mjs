export async function handleRoomHeartbeat({action,code,actor,game,api,reply,responseView}) {
  if (action !== 'sync') return null;
  const result = await api('/rest/v1/rpc/prisma_heartbeat_room', {method:'POST',body:{p_code:code,p_actor:actor,p_game:game}});
  if (result === 'touched') return responseView();
  if (result === 'refresh') return null;
  if (result === 'not-found') return reply({error:'Sala não encontrada. Confira o código ou peça um novo convite.'},404);
  if (result === 'expired') return reply({error:'Esta sala expirou após ficar inativa. Crie outra sala.'},410);
  if (result === 'forbidden') return reply({error:'Você não participa desta partida. Entre pelo convite novamente.'},403);
  return reply({error:'Não foi possível confirmar a presença. Tente reconectar.'},503);
}
