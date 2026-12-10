# Supabase — próxima etapa: Stop e Forca

Stop e Forca publicados e validados em 2026-12-10. Em 2026-12-10, o Stop recebeu o modo de 8 categorias e foi republicado; o frontend correspondente está em `origin/main` no commit `5154908`. Uno intacto.

## Publicação pela CLI

A CLI já está autenticada. Execute npm run deploy:grupos para gerar/publicar Stop e Forca e npm run supabase:functions para conferir. Não exige Docker nem novo projeto/banco/SQL. A autenticação do jogador continua no handler. Mudanças em motor/catálogo/handler exigem deploy da função; interface exige publicação do site.

Os segredos ficam no ambiente das funções, como no Uno. Não copiar chaves secretas para o chat/código. Entrada anônima já habilitada; mesma chave pública para todos os jogos.

## Arquitetura preparada

- stop/online.mjs e forca/online.mjs escolhem os adaptadores respectivos conforme flags. Interfaces recebem os mesmos callbacks/visões; modos solo/local da Forca intactos.
- Fontes de endpoint em supabase/functions/{stop,forca}/handler.mjs. Código empacotado inclui o motor/catálogo do respectivo jogo. Gerar com **node scripts/build-group-functions.mjs** após modificar fontes.
- Estado completo só no banco privado; Realtime/HTTP enviam visões individuais protegidas por RLS. Rascunhos não aparecem a outros participantes durante escrita; palavra não aparece a adivinhadores antes de resultado.
- Presença temporária tratada no serviço, sem acionar a regra de abandono do autor da Forca. Fechar aba não equivale a sair; palavra e rodada continuam persistidas. Saída explícita conserva o comportamento do motor.
- Stop sincroniza via serviço a cada ~2,5s em primeiro plano, avançando relógio absoluto ao processar leitura/comando. Sem alguém conectado, o prazo não precisa de processo executando: próxima sincronização aplica o deadline salvo. Revisão permanece manual e sem prazo.
- Comandos sequenciais no cliente com deduplicação de envios pendentes; Stop agrupa rascunhos ainda não enviados e espaça confirmações para evitar excesso de gravações. O banco mantém idempotência e compare-and-swap existentes.
- A migração de ciclo de vida em [supabase-salas.md](supabase-salas.md), aplicada em2026-12-10, substitui as24h iniciais por90s sem contato de ninguém e liberação imediata quando todos saem; permanecem5salas ativas por criador e90comandos/minuto por participante/sala. Avaliar custos de sincronização/Realtime com uso real. Não há garantia de acesso no Wi-Fi da faculdade.

## Validação e publicação — 2026-12-10

CLI oficial 3.6.0 autenticada neste computador. Stop e Forca publicados por npm run deploy:grupos, no mesmo projeto/tabelas do Uno, sem reaplicar SQL. Flags stopEnabled/forcaEnabled ativas na cópia local; frontend ainda sem commit/push. Uno não republicado.

API real com três identidades: uma rodada completa de Stop e Forca, retomada com respostas/palavra preservadas, sigilo e RLS restrita à própria visão aprovados. Participantes de teste saíram ao final. Navegador local: entrada por link em dois contextos e recarga do convidado passaram nos dois jogos, sem erros JavaScript. Evidências: prisma-grupos-supabase-real/online.json nas visualizações da sessão.

Validações anteriores: 20 testes existentes de motor e 24 de rede legada; simulação com criador ausente por 60s e liderança sem reset. Nenhum teste criado/editado. Entrada por código e partida completa no navegador não repetidas nesta etapa; percurso completo conferido pela API. Pendente: frontend mediante pedido explícito de Git e celulares/redes diferentes. Salas antigas PeerJS não são convertidas.

## Início pelo líder — 2026-12-10

A confirmação de prontidão foi removida por pedido do usuário. O líder inicia manualmente com participantes suficientes. Uno exige os participantes ativos conectados e Stop/Forca exigem pelo menos dois online. Campos ready antigos são ignorados e comandos legados recebem resposta compatível. Ocultar o lobby não exige confirmação ao retornar.

A publicação exige regenerar e publicar as funções Uno/Stop/Forca. Não há migração SQL. As cores da lista de participantes são apresentação local.
