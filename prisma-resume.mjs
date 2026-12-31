import {SUPABASE_CONFIG} from './prisma-supabase-config.mjs';
import {getPrismaSupabase} from './prisma-supabase.mjs';

const games=[
  ['turma','Sala da turma','turma','turmaEnabled'],
  ['uno','Uno','uno','unoEnabled'],['stop','Stop (Adedonha)','stop','stopEnabled'],
  ['traco','Traço (Gartic)','traco','tracoEnabled'],['forca','Forca','forca','forcaEnabled'],['damas','Damas','damas','damasEnabled'],
  ['xadrez','Xadrez','xadrez','xadrezEnabled'],
  ['entre-pontos','Entre Pontos','pontinhos','entrePontosEnabled'],
  ['connect-four','Connect Four','connect','connectFourEnabled'],
  ['jogo-da-velha','Jogo da Velha','velha','velhaEnabled'],
  ['batalha-naval','Batalha Naval','naval','navalEnabled'],
  ['jogo-da-memoria','Jogo da Memória','memoria','memoriaEnabled'],
  ['the-mind','The Mind','mind','mindEnabled'],
  ['arco','Arco','arco','arcoEnabled'],
  ['ludo','Ludo','ludo','ludoEnabled'],
  ['sinuca','Sinuca','sinuca','sinucaEnabled'],
  ['sinal-duplo','Sinal Duplo','sinal','sinalDuploEnabled'],
  ['blackjack','Blackjack (21)','blackjack','blackjackEnabled'],
].map(([game,name,prefix,flag])=>({game,name,prefix,flag,
  key:['naval','memoria','blackjack','mind','arco','ludo','sinuca','sinal'].includes(prefix)?'prisma_cloud_'+prefix+'_':'prisma_'+game+'_cloud_'}));

export function readResumeCandidates(storage,config=SUPABASE_CONFIG){
  const candidates=[];
  try{
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i),game=games.find(g=>config[g.flag]&&key?.startsWith(g.key));
      if(!game)continue;
      const code=key.slice(game.key.length);
      if(!new RegExp('^'+game.prefix+'-[a-z0-9]{7}$').test(code))continue;
      try{
        const record=JSON.parse(storage.getItem(key));
        if(record?.provider!=='supabase'||record.code!==code||typeof record.identity?.id!=='string')continue;
        const partyCode=storage.getItem('prisma_party_parent_'+code);
        if(game.game!=='turma'&&/^turma-[a-z0-9]{7}$/.test(partyCode||'')){
          const party=JSON.parse(storage.getItem('prisma_turma_cloud_'+partyCode)||'null');
          if(party?.provider==='supabase'&&party.identity?.id===record.identity.id)continue;
        }
        candidates.push({game:game.game,name:game.name,code,userId:record.identity.id,
          savedAt:Number.isFinite(record.savedAt)?record.savedAt:0,
          last:storage.getItem(game.key+'last')===code,url:'/'+game.game+'/index.html#'+code});
      }catch{}
    }
  }catch{}
  return candidates.sort((a,b)=>b.savedAt-a.savedAt||Number(b.last)-Number(a.last)||a.code.localeCompare(b.code));
}

export function selectResumeRoom(candidates,rows,started,now=Date.now()){
  if(!Array.isArray(rows))return null;
  for(const candidate of candidates){
    const row=rows.find(r=>r.room_code===candidate.code&&r.game===candidate.game&&r.phase!=='closed');
    if(!row)continue;
    // Compensa diferenças de relógio sem prolongar a validade pela latência.
    const expiresAt=started+Date.parse(row.expires_at)-Date.parse(row.server_now);
    if(Number.isFinite(expiresAt)&&expiresAt>now)return {...candidate,expiresAt};
  }
  return null;
}

export function mountRoomResume(root,{getClient=getPrismaSupabase,storage,navigate=url=>location.assign(url),game}={}){
  if(!root)return;
  try{storage??=globalThis.localStorage;}catch{return;}
  const button=root.querySelector('button'),label=root.querySelector('[data-resume-game]'),status=root.querySelector('[role="status"]');
  const readCandidates=()=>readResumeCandidates(storage).filter(candidate=>!game||candidate.game===game);
  let current=null,pending=null,disposed=false,opening=false,revision=0,recheckQueued=false;
  const hide=()=>{current=null;root.hidden=true;status.textContent='';};
  const show=value=>{current=value;label.textContent=value.name;root.hidden=false;status.textContent='';};
  async function check(){
    const run=revision;
    try{
      const candidates=readCandidates();
      if(!candidates.length){hide();return null;}
      const client=await getClient();
      // Não usar getPrismaSession: visitar o catálogo não cria uma identidade.
      const {data,error}=await client.auth.getSession();
      if(error)throw error;
      const userId=data?.session?.user?.id;
      if(!userId){hide();return null;}
      const own=candidates.filter(c=>c.userId===userId).slice(0,64);
      if(!own.length){hide();return null;}
      const started=Date.now();
      const result=await client.rpc('prisma_resumable_rooms',{p_codes:own.map(c=>c.code)});
      if(result.error)throw result.error;
      if(disposed||run!==revision)return null;
      // Uma saída em outra aba pode ter apagado o registro enquanto aguardávamos.
      const fresh=readCandidates().filter(c=>c.userId===userId);
      const selected=selectResumeRoom(fresh,result.data,started);
      if(selected)show(selected);else hide();
      return selected;
    }catch{
      if(!disposed&&run===revision){
        if(!current||current.expiresAt<=Date.now())hide();
        else status.textContent='Não foi possível conferir a sala. Tente novamente.';
      }
      return null;
    }
  }
  const refresh=()=>{
    if(disposed)return Promise.resolve(null);
    if(!pending)pending=check().finally(()=>{pending=null;});
    return pending;
  };
  button.onclick=async()=>{
    if(opening)return;
    opening=true;button.disabled=true;
    try{const room=await refresh();if(room&&!disposed)navigate(room.url);}
    finally{opening=false;button.disabled=false;}
  };
  const update=()=>{if(!document.hidden)void refresh();};
  const changed=()=>{
    revision++;
    if(current&&!readCandidates().some(c=>c.code===current.code&&c.userId===current.userId))hide();
    if(pending){if(!recheckQueued){recheckQueued=true;void pending.then(()=>{recheckQueued=false;update();});}}else update();
  };
  const stored=event=>{if(!event.key||games.some(g=>event.key.startsWith(g.key))||event.key.startsWith('sb-'))changed();};
  const timer=setInterval(update,15000);
  const expiry=setInterval(()=>{if(current&&current.expiresAt<=Date.now())hide();},1000);
  addEventListener('storage',stored);addEventListener('online',update);addEventListener('pageshow',changed);
  document.addEventListener('visibilitychange',update);
  void refresh();
  return ()=>{disposed=true;revision++;clearInterval(timer);clearInterval(expiry);removeEventListener('storage',stored);removeEventListener('online',update);removeEventListener('pageshow',changed);document.removeEventListener('visibilitychange',update);};
}

if(typeof document!=='undefined')mountRoomResume(document.getElementById('resume-room'));
