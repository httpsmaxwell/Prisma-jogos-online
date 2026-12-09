import {COLORS} from './game.mjs';

/* Estratégia dos computadores. Recebe a visão do próprio bot (engine.view) e devolve
   {catch, cmd}. Não altera o estado: quem chama despacha os comandos. */
const count=(hand,color)=>hand.filter(c=>c.color===color).length;

export function botColor(hand,random=Math.random){
  const best=Math.max(...COLORS.map(c=>count(hand,c)));
  const pool=COLORS.filter(c=>count(hand,c)===best);
  return pool[Math.floor(random()*pool.length)];
}

function nextPlayer(v){
  const list=v.players,i=list.findIndex(p=>p.id===v.turnId);
  return list[((i+v.direction)%list.length+list.length)%list.length];
}

export function scoreCard(card,v,hand,random=Math.random){
  const next=nextPlayer(v),threat=next&&next.id!==v.turnId&&next.count<=2;
  let score=random()*2;
  if(card.color==='wild'){
    // Coringas são reserva: só valem a pena sob ameaça ou quando a mão está acabando.
    score-=card.value==='draw4'?18:22;
    if(threat&&card.value==='draw4')score+=34;
    if(hand.length<=3)score+=14;
  }else{
    const sameColor=count(hand,card.color);
    score+=6+sameColor*1.5;
    if(card.value==='draw2')score+=9+(threat?18:0);
    else if(card.value==='skip'||card.value==='reverse')score+=5+(threat?16:0);
    else score+=Number(card.value)/10;
    if(card.color!==v.color&&sameColor>=3)score+=2;
  }
  if(v.pending)score+=card.value==='draw4'?3:6;
  return score;
}

export function chooseBotMove(v,{random=Math.random,unoChance,catchChance,difficulty='medium'}={}){
  unoChance??=difficulty==='easy'?.6:difficulty==='hard'?1:.85;catchChance??=difficulty==='easy'?.2:difficulty==='hard'?.95:.5;
  const me=v.players.find(p=>p.id===v.turnId),hand=v.hand;
  const wantsCatch=!!v.unoId&&v.unoId!==v.turnId&&random()<catchChance;
  const cards=hand.filter(c=>v.playableIds.includes(c.id));
  if(!cards.length)return {catch:wantsCatch,cmd:{type:v.drawn?'pass':'draw'}};
  // Compra acumulada: com dois jogadores ou quando a pilha já está grande, sempre empilha se puder.
  const ranked=cards.map(c=>({c,s:scoreCard(c,v,hand,random)})).sort((a,b)=>b.s-a.s);
  const card=difficulty==='easy'?cards[Math.floor(random()*cards.length)]:ranked[0].c;
  const rest=hand.filter(c=>c.id!==card.id);
  const cmd={type:'play',cardId:card.id,uno:hand.length!==2||random()<unoChance};
  if(card.color==='wild')cmd.color=botColor(rest.length?rest:hand,random);
  return {catch:wantsCatch,cmd,me:me?.id};
}
