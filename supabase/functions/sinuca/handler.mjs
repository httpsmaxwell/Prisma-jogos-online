import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {sinucaAdapter} from '../../../sinuca/cloud-game.mjs';

export const handleSinucaRequest = (request, env) => handlePersistentRequest(request,env,sinucaAdapter);
