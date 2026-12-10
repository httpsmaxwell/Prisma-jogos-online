import {SUPABASE_CONFIG} from './prisma-supabase-config.mjs';
import {recordConnectionEvent,flushConnectionDiagnostics} from './prisma-diagnostics.mjs';
let clientPromise;
let anonymousPromise=null, retryAfter=0;
const retryKey='prisma_auth_retry_after';
export async function getPrismaSession(client) {
  const {data,error}=await client.auth.getSession();
  if(error){recordConnectionEvent(client,{kind:'auth_falha',action:'auth',status:Number(error.status)||0,reason:error.status?'identidade':'rede'});throw Error('Não foi possível recuperar sua identificação. Tente novamente.');}
  if(data?.session){void flushConnectionDiagnostics(client);return data.session;}
  try{retryAfter=Math.max(retryAfter,Number(localStorage.getItem(retryKey))||0);}catch{}
  if(Date.now()<retryAfter){const failure=Error('Muitas pessoas estão entrando por esta rede. Aguarde um minuto antes de tentar novamente.');failure.status=429;throw failure;}
  const identify=async()=>{
    // Outra aba pode ter criado a identificação enquanto esta aguardava o lock.
    const cached=await client.auth.getSession();if(cached.error)throw Error('Não foi possível recuperar sua identificação. Tente novamente.');if(cached.data?.session)return cached.data.session;
    try{retryAfter=Math.max(retryAfter,Number(localStorage.getItem(retryKey))||0);}catch{}
    if(Date.now()<retryAfter){const failure=Error('Muitas pessoas estão entrando por esta rede. Aguarde um minuto antes de tentar novamente.');failure.status=429;throw failure;}
    const started=Date.now();const result=await client.auth.signInAnonymously();
    if(result.error){const status=Number(result.error.status)||0;if(status===429){retryAfter=Date.now()+60000;try{localStorage.setItem(retryKey,String(retryAfter));}catch{}}
      recordConnectionEvent(client,{kind:status===429?'auth_limite':'auth_falha',action:'auth',status,reason:status===429?'limite_ip':status===0?'rede':'identidade',duration:Date.now()-started});
      const failure=Error(status===429?'Muitas pessoas estão entrando por esta rede. Aguarde um minuto antes de tentar novamente.':'Não foi possível criar sua identificação. Confira a conexão e tente novamente.');failure.status=status;throw failure;}
    if(!result.data?.session?.access_token)throw Error('Sua identificação não está disponível. Tente novamente.');
    retryAfter=0;try{localStorage.removeItem(retryKey);}catch{}void flushConnectionDiagnostics(client);return result.data.session;
  };
  if(!anonymousPromise)anonymousPromise=(globalThis.navigator?.locks?.request ? navigator.locks.request('prisma-anonymous-auth',identify) : identify()).finally(()=>{anonymousPromise=null;});
  return anonymousPromise;
}
export function getPrismaSupabase(){
  if(clientPromise)return clientPromise;
  clientPromise=(async()=>{
    try{const k='prisma_storage_check';localStorage.setItem(k,'1');localStorage.removeItem(k);}catch{throw Error('Permita o armazenamento deste site para recuperar sua participação ao voltar.');}
    if(!window.supabase?.createClient)await new Promise((resolve,reject)=>{const script=document.createElement('script');let done=false;const finish=error=>{if(done)return;done=true;clearTimeout(timer);script.onload=script.onerror=null;if(error){script.remove();reject(error);}else resolve();};const timer=setTimeout(()=>finish(Error('O carregamento da conexão demorou. Confira a internet e tente novamente.')),10000);script.src=new URL('./vendor/supabase.js',import.meta.url).href;script.onload=()=>finish(window.supabase?.createClient?null:Error('Não foi possível iniciar a conexão. Tente novamente.'));script.onerror=()=>finish(Error('Não foi possível carregar a conexão. Tente novamente.'));document.head.append(script);});
    return window.supabase.createClient(SUPABASE_CONFIG.url,SUPABASE_CONFIG.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal||AbortSignal.timeout(12000)})}});
  })().catch(error=>{clientPromise=null;throw error;});
  return clientPromise;
}
