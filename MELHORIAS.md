# Prisma — melhorias aplicadas

## Conexão online
- Reconexão do PeerJS ao servidor de sinalização quando ele desconecta, nos dois jogos.
- Mensagens de status mais claras durante reconexão e erros de criação de sala.
- Limpeza do estado de conexão ao fechar o DataConnection.
- IDs de sala com maior espaço de combinação (7 caracteres aleatórios em vez de 5), reduzindo colisões.
- Debug do PeerJS reduzido para evitar logs desnecessários no console.

## Observações importantes
- Os jogos usam conexão P2P via PeerJS. O sucesso de conexão depende de rede, firewall, NAT e disponibilidade dos servidores públicos de sinalização/STUN/TURN configurados.
- Os sete jogos recuperam a partida após recarga da aba com os dados da sessão preservados. Em Batalha Naval, cada navegador guarda sua própria frota e repete apenas o disparo ainda sem resposta, identificado pelo mesmo código.
- Em redes restritas, a retomada ainda depende de conseguir abrir o canal P2P. TURN próprio permanece como opção para ampliar a cobertura dessas redes.

## Melhorias de experiência — 2026-12-03
- Os sete jogos compartilham agora foco visível, preferência por movimento reduzido, alvos de toque maiores nos controles e anúncio acessível dos estados de sala/convite.
- Mensagens de conexão falha ou encerrada orientam a conferir a internet, tentar o mesmo convite e pedir outro quando a sala não existe. Durante a partida, ações comuns permitem recarregar a sessão salva e copiar o convite disponível.
- O catálogo mostra a versão e os requisitos registrados do APK Android. `docs/android-apk.md` explica como preservar a assinatura nas atualizações.
- Esta alteração não foi testada nem publicada nesta rodada.

## Jogo da Velha — 2026-12-06
- Quem abre a partida alterna a cada rodada (X nas ímpares, O nas pares), em todos os modos. A regra deriva do número da rodada, então não muda o protocolo online nem as sessões salvas.
- Novo contador de empates e linha com rodada atual e quem começa.
- Navegação do tabuleiro pelas setas do teclado.
- Testes da lógica em `jogo-da-velha/game.test.mjs` (`node --test jogo-da-velha/game.test.mjs`).
- Testado localmente nos modos 2 jogadores e contra o computador (lógica); o modo online (PeerJS) não foi testado nesta rodada. Não publicado.
- Capa do Jogo da Velha refeita no padrão dos demais (ilustração plana em fundo creme, 1376×768, `img/og.jpg`), com metas Open Graph/Twitter e apple-touch-icon no `index.html`; o catálogo usa o novo arquivo e o `capa.svg` provisório foi removido.

## Uno — 2026-12-09
- Visual das cartas refeito (índices nos cantos, símbolo de cor, coringa de quatro cores), cor ativa em destaque, mão ordenada com cartas jogáveis elevadas, dicas de jogada, leque de cartas dos adversários e contagem do monte.
- UNO! armável antes da penúltima carta; protocolo online inalterado.
- Computadores mais estratégicos (`uno/bot.mjs`), com chance de esquecer UNO.
- Correção da vez quando o jogador da vez sai da partida.
- Testes do motor e dos bots em `uno/game.test.mjs` (11 testes, incluindo 40 partidas simuladas).
- Não testado no navegador nem online (PeerJS) nesta rodada. Não publicado.

