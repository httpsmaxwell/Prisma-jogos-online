import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import * as peer from './room.mjs';
import * as cloud from './supabase-room.mjs';
export const requiresPeer=!SUPABASE_CONFIG.stopEnabled;
export const connectStop=requiresPeer?peer.connectStop:cloud.connectCloudStop;
export const readStopSession=requiresPeer?peer.readStopSession:cloud.readCloudSession;
export const clearStopSession=requiresPeer?peer.clearStopSession:cloud.clearCloudSession;
