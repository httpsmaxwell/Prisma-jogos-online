import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {blackjackAdapter} from '../../../blackjack/cloud-game.mjs';
export const handleBlackjackRequest=(request,env)=>handlePersistentRequest(request,env,blackjackAdapter);
