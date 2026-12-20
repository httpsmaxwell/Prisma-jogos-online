import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {ludoAdapter} from '../../../ludo/cloud-game.mjs';

export const handleLudoRequest = (request, env) => handlePersistentRequest(request, env, ludoAdapter);
