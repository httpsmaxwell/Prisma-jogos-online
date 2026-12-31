import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {signalAdapter} from '../../../sinal-duplo/cloud-game.mjs';

export const handleSignalRequest = (request, env) => handlePersistentRequest(request, env, signalAdapter, {includeServerClock:true});
