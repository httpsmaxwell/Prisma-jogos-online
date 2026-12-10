import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import * as peer from './room.mjs';
import * as cloud from './supabase-room.mjs';
export const requiresPeer=!SUPABASE_CONFIG.unoEnabled;
export const connectUno=SUPABASE_CONFIG.unoEnabled?cloud.connectCloudUno:peer.connectUno;
export const readUnoSession=SUPABASE_CONFIG.unoEnabled?cloud.readCloudSession:peer.readUnoSession;
export const clearUnoSession=SUPABASE_CONFIG.unoEnabled?cloud.clearCloudSession:peer.clearUnoSession;
