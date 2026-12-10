import {SUPABASE_CONFIG} from './prisma-supabase-config.mjs';
let clientPromise;
export function getPrismaSupabase(){
  if(clientPromise)return clientPromise;
  clientPromise=(async()=>{
    try{const k='prisma_storage_check';localStorage.setItem(k,'1');localStorage.removeItem(k);}catch{throw Error('Permita o armazenamento deste site para recuperar sua participação ao voltar.');}
    if(!window.supabase?.createClient)await new Promise((resolve,reject)=>{const script=document.createElement('script');let done=false;const finish=error=>{if(done)return;done=true;clearTimeout(timer);script.onload=script.onerror=null;if(error){script.remove();reject(error);}else resolve();};const timer=setTimeout(()=>finish(Error('O carregamento da conexão demorou. Confira a internet e tente novamente.')),10000);script.src=new URL('./vendor/supabase.js',import.meta.url).href;script.onload=()=>finish(window.supabase?.createClient?null:Error('Não foi possível iniciar a conexão. Tente novamente.'));script.onerror=()=>finish(Error('Não foi possível carregar a conexão. Tente novamente.'));document.head.append(script);});
    return window.supabase.createClient(SUPABASE_CONFIG.url,SUPABASE_CONFIG.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal||AbortSignal.timeout(12000)})}});
  })().catch(error=>{clientPromise=null;throw error;});
  return clientPromise;
}
