import {handlePersistentRequest} from '../../../blackjack/server-common.mjs';
import {arcoAdapter} from '../../../arco/game.mjs';

export const handleArcoRequest = (request, env) =>
  handlePersistentRequest(request, env, arcoAdapter, {includeServerClock: true});
