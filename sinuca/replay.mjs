export function interpolateBalls(frames, position) {
  const index = Math.floor(position);
  const from = frames[index], to = frames[index + 1];
  const part = position - index;
  if (!to || !part) return from;
  return from.map((ball,i)=>{
    const next = to[i];
    if (ball.down || next.down) return ball;
    return {...ball,x:ball.x + (next.x - ball.x) * part,y:ball.y + (next.y - ball.y) * part};
  });
}
