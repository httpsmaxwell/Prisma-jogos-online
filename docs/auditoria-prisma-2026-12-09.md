# Auditoria geral — 2026-12-09

Revisão local dos dez jogos do Prisma. Alterações ainda sem commit ou push nesta etapa.

## Resultado

| Jogo | Navegação/configuração local | Convite por link + recarga | Entrada por código + recarga |
|---|---|---|---|
| Entre Pontos | Passou | Passou | Passou |
| Connect Four | Passou | Passou | Passou |
| Batalha Naval | Passou | Passou após confirmar frotas | Passou após confirmar frotas |
| Memória | Passou | Passou | Passou |
| Blackjack | Passou | Passou | Passou |
| Damas | Passou | Passou | Passou |
| Xadrez | Passou | Passou | Passou |
| Jogo da Velha | Passou | Passou | Passou |
| Stop | Passou, somente modo online | Passou no lobby, início liberado | Passou no lobby, início liberado |
| Forca | Passou, solo/local | Passou no lobby, início liberado | Passou no lobby, início liberado |

Navegador Chromium real, site servido por HTTP local, duas sessões isoladas com nomes de teste. Convites utilizaram PeerJS real e a configuração ICE do projeto. Cada sessão convidada foi recarregada mantendo o armazenamento. Não houve erros JavaScript nas verificações nem falha de entrada/retomada nos dez jogos. O primeiro verificador do Naval esperava nomes ainda na preparação e foi corrigido para confirmar as duas frotas antes da checagem; não era falha do jogo.

Percurso visual: menu em 320, 390 e 1280 px; configurações e abertura dos modos disponíveis em 390 px, incluindo posição de frota e proteção de passagem do aparelho quando aplicável. Verificados temas claro/escuro; não detectada rolagem horizontal nesses percursos. Capturas inspecionadas no tema escuro. Isso não é medição de taxa de quadros nem cobre todas as posições possíveis dos tabuleiros.

## Correções

- Prazo total de entrada/retomada, inclusive canal de dados aberto que ainda não recebeu estado de jogo.
- Nova tentativa e recuperação ao voltar do convite sem reiniciar canal saudável.
- Callbacks de canais antigos e autenticação interrompida protegidos contra alteração tardia de presença.
- Orçamento de reconexão rearmado após queda e cancelamento de tentativas/eleição ao expirar.
- Watchdog negociado nos duelos modulares e recuperação confirmada dos avisos do líder nos grupos.
- Nomenclatura uniforme no catálogo, menus e partida, sem Contra IA ou 2P no catálogo. Identificadores e protocolos internos preservados.
- Apresentação final com tempos compartilhados em `prisma-feedback.js`; removidos efeitos finais duplicados que antecipavam a sequência em três jogos.

## Testes automatizados

A suíte Node disponível no projeto passou com **67 testes**. Inclui regras, transporte simulado, recuperação, privacidade, pontuação e interface. Os quatro clássicos com código inline também tiveram verificação dirigida de timeout/retomada em VM e compilação dos scripts.

Não foram jogadas partidas completas de todos os dez jogos no navegador nesta auditoria. As verificações de regras/encerramento usam os testes disponíveis; entrada e retomada acima foram reais no navegador.

## Reproduzir

Consulte [Padrões do Prisma](padroes-prisma.md) e os scripts `scripts/audit-browser.cjs` e `scripts/audit-online.cjs`. Artefatos locais ficam na pasta de visualizações da sessão, em `prisma-auditoria-2026-12-09`, com relatórios JSON separados para navegação, link/reconexão e código/reconexão.

## Pendências reais

- Verificar celulares/aparelhos diferentes em Wi-Fi e dados móveis, com diferentes NATs e operadoras.
- Conferir partidas completas de cada jogo no navegador, incluindo fim/revanche, teclado virtual e compartilhamento pelo aplicativo instalado.
- A fluidez foi avaliada por navegação/observação e ausência de erros; não há benchmark de quadros por segundo.
- A passagem de liderança em grupo continua sujeita aos limites de privacidade/recuperação descritos nos READMEs de Stop e Forca.
