const presets = {
  easy: {skill:0, time:180, depth:4},
  mid: {skill:6, time:400, depth:9},
  hard: {skill:15, time:1100},
  master: {skill:18, time:3000},
  rafael: {skill:20, time:6000},
};

export function createChessEngine() {
  const worker = new Worker(new URL('../xadrez/vendor/stockfish-19-lite-single.js',import.meta.url));
  let pending;
  let ready = false;
  function send(...commands) {
    commands.forEach(command => worker.postMessage(command));
  }
  function finish(move) {
    if (!pending) return;
    const {resolve,timer} = pending;
    pending = null;
    clearTimeout(timer);
    resolve(move);
  }
  function run() {
    const {history,skill,time,depth} = pending;
    send(`setoption name Skill Level value ${skill}`,
      history.length ? `position startpos moves ${history.join(' ')}` : 'position startpos',
      `go movetime ${time}${depth ? ' depth ' + depth : ''}`);
  }
  worker.onmessage = ({data}) => {
    if (data === 'uciok') send('setoption name Hash value 16','isready');
    else if (data === 'readyok') {
      ready = true;
      if (pending) run();
    } else if (typeof data === 'string' && data.startsWith('bestmove ')) finish(data.split(/\s+/)[1]);
  };
  worker.onerror = () => { worker.terminate(); finish(null); };
  send('uci');
  return {
    find(history,level) {
      return new Promise(resolve => {
        pending = {resolve,history,...(presets[level] || presets.mid),timer:setTimeout(() => {
          worker.terminate();
          finish(null);
        },12000)};
        if (ready) run();
      });
    },
    close() { worker.terminate(); finish(null); },
  };
}
