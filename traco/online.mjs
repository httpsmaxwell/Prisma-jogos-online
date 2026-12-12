// As salas do Traço usam exclusivamente o serviço persistente compartilhado.
export {connectCloudTrace as connectTrace,readCloudSession as readTraceSession,clearCloudSession as clearTraceSession} from './supabase-room.mjs';
