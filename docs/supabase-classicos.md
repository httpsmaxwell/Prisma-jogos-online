# Supabase — jogos clássicos

Os onze jogos usam o mesmo projeto, autenticação anônima e tabelas de salas. Cada jogo tem seu endpoint e suas regras no servidor. O frontend continua estático, sem build obrigatório para jogar.

| Jogo | Função | Prefixo do convite |
|---|---|---|
| Entre Pontos | `entre-pontos` | `pontinhos-` |
| Connect Four | `connect-four` | `connect-` |
| Jogo da Velha | `jogo-da-velha` | `velha-` |
| Batalha Naval | `batalha-naval` | `naval-` |
| Jogo da Memória | `jogo-da-memoria` | `memoria-` |
| Blackjack | `blackjack` | `blackjack-` |
| Damas | `damas` | `damas-` |
| Xadrez | `xadrez` | `xadrez-` |

## Publicação

- `npm ci`: instala as versões fixadas da CLI e do empacotador.
- `npm run build:classicos`: gera os oito arquivos `supabase/functions/*/index.ts` com esbuild. Não editar os arquivos gerados diretamente.
- `npm run deploy:classicos`: gera e publica as oito funções pelo projeto remoto explícito, sem Docker nem cópia no painel.
- `npm run deploy:grupos`: gera/publica Stop e Forca.
- `npm run deploy:uno`: gera/publica Uno.
- `npm run supabase:functions`: lista as funções remotas.

Mudanças de regras, catálogos ou handlers exigem republicar a função correspondente, além do Git quando os arquivos do site mudarem. Para publicar apenas uma função clássica, gere os bundles e use `npx supabase functions deploy NOME --remote=asiadzhzjagnxdmqmpvo --use-api --no-verify-jwt --yes`. A CLI guarda a credencial fora do repositório. Nunca copiar chaves administrativas para o frontend.

Não reaplicar o SQL inicial nem executar `db push`: esta migração reutiliza o esquema existente. Publicar as funções e conferir o serviço antes de ativar as flags do frontend. Deploy de função e push do site são operações separadas.

## Recuperação e privacidade

O código identifica a sala salva no servidor. A identidade anônima fica nos dados do navegador; reabrir o convite no mesmo perfil recupera a participação. Limpar esses dados, trocar de perfil ou aparelho não recupera automaticamente a identidade anterior. Fechar o navegador não é a ação explícita de sair.

O servidor valida participantes, vez, movimentos e versão da rodada. Grava estado e visões numa transação com controle de concorrência e recibos de ações para evitar duplicações. Só a visão do usuário é legível via RLS; estado completo, baralho e frotas não ficam acessíveis ao cliente. Realtime entrega atualizações, com consulta HTTP alternativa quando o canal não estiver disponível.

O prazo inicial de 24 horas foi substituído pela [migração de salas vazias](supabase-salas.md), aplicada em2026-12-10: 90s sem contato de ninguém, com liberação imediata quando todos saírem. Permanecem cinco salas ativas por criador e 90 comandos por minuto por participante/sala. Custo e frequência das sincronizações devem ser acompanhados com uso real. Bloqueio de HTTPS/WebSocket pela rede da faculdade continua dependendo dessa rede.

Convites antigos do PeerJS não são convertidos. Após a migração, criar novas salas. Motores e transporte legado permanecem no código para comparação e reversão; os modos locais continuam independentes do Supabase.

## Referências

[Publicação de funções](https://supabase.com/docs/guides/functions/deploy), [autenticação e novas chaves](https://supabase.com/docs/guides/functions/auth-headers) e [empacotamento esbuild](https://esbuild.github.io/api/).

## Verificação de 2026-12-10

Funções dos oito clássicos publicadas e configuradas no Supabase real. Em cada jogo: criação, entrada de segundo participante, jogada, repetição idempotente, retomada do criador, RLS e erros de sala inexistente/ação inválida aprovados. Memória, Naval e Blackjack conferidos quanto a dados ocultos. Lobbies cancelados dos três jogos privados recusam entrada. Damas e Memória retomaram o mesmo estado após 48s sem presença do criador, com liderança transferida.

64 testes existentes passaram, sem criar/editar testes. Agentes percorreram partidas/revanches dos oito motores. Sintaxe de 48 scripts/módulos e HTML visual preservado conferidos. Nenhum navegador foi usado nesta tarefa; aparelhos/redes diferentes e aceitação visual no site permanecem pendentes. Evidências em prisma-classicos-supabase/api.json e cancelamento-retomada.json na pasta de visualizações da sessão.

## Pausa por desconexão — 2026-12-10

Os oito endpoints importam o controle comum de pausa em supabase/functions/_shared/duel-pause.mjs. Qualquer alteração nele exige gerar/publicar os oito clássicos. Action away registra ausência temporária; sync/join do mesmo usuário confirma retorno. O comando finish-wait só encerra depois de60s de pausa e para quem está presente. Não usa tabelas novas. Campos opcionais duelPause/pause mantêm leitura de checkpoints anteriores. Ver contrato de relógios e detecção em padroes-prisma.md.
