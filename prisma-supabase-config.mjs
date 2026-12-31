// Dados públicos de conexão. Nenhuma senha ou chave administrativa pertence aqui.
export const SUPABASE_CONFIG = Object.freeze({
  url: 'https://asiadzhzjagnxdmqmpvo.supabase.co',
  publishableKey: 'sb_publishable_-iHsAk0Y54ykbUVKTxiVWw_VnRfh4_u',
  entrePontosEnabled: true,
  connectFourEnabled: true,
  velhaEnabled: true,
  damasEnabled: true,
  xadrezEnabled: true,
  navalEnabled: true,
  memoriaEnabled: true,
  mindEnabled: true,
  arcoEnabled: true,
  ludoEnabled: true,
  sinucaEnabled: true,
  sinalDuploEnabled: true,
  blackjackEnabled: true,
  stopEnabled: true, // Função publicada pela CLI e validada no Supabase real.
  forcaEnabled: true, // Função publicada pela CLI e validada no Supabase real.
  tracoEnabled: true, // Publicar a função traco antes de disponibilizar o novo jogo.
  turmaEnabled: true, // Publicar migração e função turma antes do site.
  unoEnabled: true, // SQL e função validados; publicação do site ainda exige autorização.
});
