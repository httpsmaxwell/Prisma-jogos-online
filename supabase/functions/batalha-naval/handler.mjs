import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {navalAdapter} from '../../../batalha-naval/cloud-game.mjs';
export const handleNavalRequest=(request,env)=>handlePersistentRequest(request,env,navalAdapter);
