// Metadados públicos. Não inclui mãos, palavras nem estado das partidas.
export const PARTY_GAMES=Object.freeze([
  ['uno','Uno','uno','uno',6,'prisma_uno_cloud_'],
  ['stop','Stop (Adedonha)','stop','stop',8,'prisma_stop_cloud_'],
  ['traco','Traço (Gartic)','traco','traco',8,'prisma_traco_cloud_'],
  ['forca','Forca','forca','forca',8,'prisma_forca_cloud_'],
  ['jogo-da-velha','Jogo da Velha','jogo-da-velha','velha',2,'prisma_jogo-da-velha_cloud_'],
  ['jogo-da-memoria','Jogo da Memória','jogo-da-memoria','memoria',2,'prisma_cloud_memoria_'],
  ['damas','Damas','damas','damas',2,'prisma_damas_cloud_'],
  ['batalha-naval','Batalha Naval','batalha-naval','naval',2,'prisma_cloud_naval_'],
  ['connect-four','Connect Four','connect-four','connect',2,'prisma_connect-four_cloud_'],
  ['xadrez','Xadrez','xadrez','xadrez',2,'prisma_xadrez_cloud_'],
  ['ludo','Ludo','ludo','ludo',4,'prisma_cloud_ludo_'],
  ['sinuca','Sinuca','sinuca','sinuca',4,'prisma_cloud_sinuca_'],
  ['sinal-duplo','Sinal Duplo','sinal-duplo','sinal',4,'prisma_cloud_sinal_'],
  ['entre-pontos','Entre Pontos','entre-pontos','pontinhos',2,'prisma_entre-pontos_cloud_'],
  ['the-mind','The Mind','the-mind','mind',4,'prisma_cloud_mind_'],
  ['blackjack','Blackjack (21)','blackjack','blackjack',2,'prisma_cloud_blackjack_'],
].map(([id,name,path,prefix,max,storageKeyPrefix])=>Object.freeze({id,name,path:path+'/index.html',prefix,min:2,max,storageKeyPrefix})));
export const getPartyGame=id=>PARTY_GAMES.find(game=>game.id===id)||null;
