export const TABLE_THEMES = {
  jacaranda:{name:'Jacarandá',felt:'#2d604b',rail:'#50271a',trim:'#bd8544'},
  mare:{name:'Maré',felt:'#256274',rail:'#172641',trim:'#9dbbc2'},
  vinho:{name:'Vinho',felt:'#663d52',rail:'#431e27',trim:'#c38f67'},
  onix:{name:'Ônix',felt:'#435365',rail:'#24272b',trim:'#b5774c'},
  'the-rock':{name:'The Rock',felt:'#494844',rail:'#252323',trim:'#ad8c63'},
};

const themeIds = Object.keys(TABLE_THEMES);
export const DEFAULT_TABLE_THEME = themeIds[0];

export function resolveTableTheme(choice,random) {
  if (choice === 'random') return themeIds[Math.floor(random() * themeIds.length)];
  if (typeof choice === 'string' && Object.hasOwn(TABLE_THEMES,choice)) return choice;
  throw new RangeError('Escolha uma das mesas da Sinuca.');
}
