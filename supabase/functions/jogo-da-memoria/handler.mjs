import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {memoryAdapter} from '../../../jogo-da-memoria/cloud-game.mjs';
export const handleMemoryRequest=(request,env)=>handlePersistentRequest(request,env,memoryAdapter);
