import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import * as peer from './room.mjs';
import * as cloud from './supabase-room.mjs';
export const requiresPeer=!SUPABASE_CONFIG.forcaEnabled;
export const connectHangman=requiresPeer?peer.connectHangman:cloud.connectCloudHangman;
export const readHangmanSession=requiresPeer?peer.readHangmanSession:cloud.readCloudSession;
export const clearHangmanSession=requiresPeer?peer.clearHangmanSession:cloud.clearCloudSession;
