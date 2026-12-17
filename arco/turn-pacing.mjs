const quick = Object.freeze({
  impact: 720,
  miss: 280,
  between: 220,
  recovery: 240,
  preparation: 120,
  computerWait: 180,
});

const extended = Object.freeze({
  ...quick,
  impact: 1100,
  miss: 600,
  between: 380,
  recovery: 380,
});

const decisive = Object.freeze({
  ...extended,
  impact: 1250,
  miss: 1100,
  recovery: 420,
});

export function easyTurnPacing(shot, {knockout = false} = {}) {
  if (knockout) return decisive;
  return shot?.special === 'pow' || shot?.falls?.length ? extended : quick;
}
