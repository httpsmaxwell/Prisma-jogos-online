import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {mindAdapter} from '../../../the-mind/cloud-game.mjs';

export const handleMindRequest = (request, env) => handlePersistentRequest(request, env, mindAdapter);
