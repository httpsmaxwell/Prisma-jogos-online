# Supabase no Prisma — ativação do Uno

Estado atual (2026-12-10): onze jogos ativos no mesmo projeto Supabase, publicados pela CLI. Este guia preserva a ativação inicial; para operação atual, veja [conexões](supabase-conexao.md), [salas](supabase-salas.md), [grupos](supabase-grupos.md) e [clássicos](supabase-classicos.md). Publicação exige pedido explícito.

## 1. Criar as tabelas

No painel do projeto Prisma, abra **SQL Editor → New query**.
Copie todo o conteúdo de `supabase/migrations/202612090001_persistent_rooms.sql`, cole no editor e execute **Run**. A migração cria três tabelas, políticas de leitura individual, permissões restritas e função transacional.

- `prisma_rooms`: estado completo; somente servidor acessa.
- `prisma_room_views`: uma visão por jogador; RLS permite ler somente a própria, enquanto a sala não expirou.
- `prisma_room_requests`: recibos privados para impedir repetição de comandos.
- `prisma_commit_room`: atualiza sala/visões/recibo na mesma transação, com controle de versão; somente `service_role` pode executá-la.

Não liberar acesso às tabelas privadas para `anon` ou `authenticated`. A chave pública do navegador nunca deve ter acesso ao estado completo.

## 2. Publicar a função do jogo

O arquivo pronto para o editor do Supabase é `supabase/functions/uno/index.ts`.
Ele é gerado a partir de `uno/game.mjs` e `supabase/functions/uno/handler.mjs`:

```powershell
node scripts/build-uno-function.mjs
```

No Supabase: **Edge Functions → Deploy a new function → Via Editor**. Nome: **uno**. Cole o conteúdo completo de `index.ts` e publique.

A configuração desta função usa `verify_jwt = false`, como registrado em `supabase/config.toml`. No painel, desative a checagem legada de JWT da plataforma para esta função. **A função continua exigindo e validando o JWT do jogador em `/auth/v1/user`**; não confia no ID recebido do navegador. Isso permite usar a chave pública nova no cabeçalho `apikey`.

O Supabase fornece as variáveis de ambiente do projeto. O código lê a chave administrativa de `SUPABASE_SECRET_KEYS` (JSON) e aceita `SUPABASE_SERVICE_ROLE_KEY` como compatibilidade. Essas chaves ficam só no ambiente da função; nunca colar em arquivos públicos ou no chat. Revogue a chave secreta anteriormente exibida na captura antes de colocar este serviço em produção.

Alternativa por CLI já autenticada:

```powershell
supabase link --project-ref asiadzhzjagnxdmqmpvo
supabase db push
supabase functions deploy uno --no-verify-jwt
```

Não executar `db push` se a migração já foi aplicada manualmente sem alinhar o histórico da CLI.

## 3. Validar antes de ativar

- Entrada anônima habilitada no Auth (a consulta pública de configuração já retornou habilitada).
- Função GET `/functions/v1/uno` responde com `service: uno` e `configured: true`. Isso verifica a função, não substitui teste das tabelas/políticas.
- Testar com dois perfis de navegador: o mesmo perfil compartilha a identidade anônima e representa o mesmo jogador.
- Criar sala, entrar pelo link, fechar/reabrir a aba do criador e recuperar as mesmas mãos/vez.
- Conferir o acesso de um usuário à visão de outro: deve ser negado por RLS.
- Testar comandos simultâneos e repetidos; apenas uma aplicação de cada identificador.
- Só então mudar `unoEnabled: true` e publicar o Prisma após pedido explícito.

SQL e função executados pelo usuário e verificados via API real: tabela de estado negada ao cliente e visão RLS restrita ao próprio usuário. Novas mudanças de esquema exigem nova validação. Salas PeerJS antigas não são convertidas automaticamente. Encerrar as sessões antigas antes da troca de transporte evita confusão com links já distribuídos.

## Funcionamento preparado

- Identidade anônima persistida pelo SDK Supabase no navegador, sem cadastro na interface. Recarregar/fechar o Chrome não apaga o acesso se o navegador mantiver os dados locais. Limpar dados/usar outro perfil/aparelho não recupera automaticamente a mesma mão.
- Regras executadas no servidor com o mesmo motor `uno/game.mjs`. O cliente só envia comandos e recebe sua visão privada. Conta anônima não equivale a acesso público ao baralho.
- Banco guarda a sala por **24h de inatividade**, com renovação em cada sincronização. Prazo inicial de implementação, ajustável antes da ativação. Salas expiradas são rejeitadas e removidas na próxima criação de sala. Sem rotina de limpeza em segundo plano nesta versão.
- Realtime acompanha só as visões individuais. Se WebSocket falhar, leitura HTTP protegida verifica atualizações a cada 2,5s. Sincronização de presença a cada 15s enquanto a página está visível; servidor marca ausência após 45s. A remoção manual continua sujeita ao prazo do motor.
- Se o criador desaparecer, outro participante conectado pode assumir a liderança. Como o motor completo está no banco, a troca não precisa descartar mãos nem reiniciar a partida. A identidade antiga pode voltar ao mesmo lugar se não saiu explicitamente ou foi removida.
- `Sair da mesa` encerra a participação explicitamente; fechar o navegador ou trocar de aplicativo apenas interrompe presença. Nenhum `beforeunload` envia saída definitiva.
- Até cinco salas ativas por criador e até 90 comandos/minuto por participante/sala, além dos limites de Auth/provedor. Revisar volume e proteção contra abuso antes de ampliar o público.

## Arquivos

- `prisma-supabase-config.mjs`: URL/chave **pública**, ativação desligada.
- `prisma-supabase.mjs`: carregamento do SDK oficial vendorizado e sessão persistente.
- `uno/online.mjs`: seleciona transporte; preserva o antigo enquanto desativado.
- `uno/supabase-room.mjs`: adaptação às callbacks existentes, retomada e Realtime/HTTP.
- `supabase/functions/uno/handler.mjs`: fonte do endpoint autenticado.
- `supabase/functions/uno/index.ts`: pacote para publicação, gerado sem dependência externa.
- `supabase/migrations/202612090001_persistent_rooms.sql`: banco/permissões/transação.
- `vendor/supabase.js` e `vendor/supabase.LICENSE`: SDK oficial supabase-js 2.120.0, MIT.

A arquitetura permite integrar outros jogos depois; somente o Uno tem adaptador/motor preparado nesta etapa. O restante do Prisma continua usando os transportes existentes.

## Validação no Supabase real — 2026-12-09

- Função respondeu 200/configured=true após o usuário desativar a verificação JWT legada.
- Dois usuários anônimos de teste: criar, entrar, iniciar, repetir compra com mesmo requestId, retomar a mesma mão e sincronizar ações concorrentes passaram. Cliente não conseguiu consultar prisma_rooms; prisma_room_views retornou apenas a própria linha. Participantes saíram das salas de teste ao final.
- Navegador local conectado ao projeto real: convidado entrou enquanto a aba do criador estava fechada; após iniciar e fechar novamente o criador, a partida permaneceu jogando por 55s, e o criador voltou no mesmo perfil com os mesmos IDs de cartas. Saída pela interface funcionou, sem erros JavaScript. Isso não equivale a teste em dois celulares ou no Wi-Fi da faculdade.
- Ainda sem publicação do frontend. Evidências na pasta de visualizações da sessão prisma-supabase-real/report.json.

## Próximos jogos
Stop e Forca publicados pela CLI e validados em 2026-12-10; flags ativas localmente, frontend aguardando publicação autorizada. Passo a passo em [supabase-grupos.md](supabase-grupos.md). Mesmo projeto e tabelas; duas novas Edge Functions, sem reaplicar o SQL do Uno.

## CLI local — 2026-12-10

CLI oficial 3.6.0 instalada como devDependency exata. Não exige build do site nem Docker para publicar as funções. `node_modules`, cache/branches locais do Supabase estão ignorados no Git. Nenhum token deve entrar em arquivos versionados.

- Autenticar uma vez: `npm run supabase:login`. A CLI guarda a credencial em seu armazenamento local; senha/token não pertencem ao chat.
- Conferir funções: `npm run supabase:functions`.
- Gerar/publicar somente Uno: `npm run deploy:uno`.
- Gerar/publicar somente Stop e Forca: `npm run deploy:grupos`.

Comandos apontam explicitamente ao projeto asiadzhzjagnxdmqmpvo, usam empacotamento remoto e no-verify-jwt. A autenticação do jogador continua no handler. Não fazem db push, não apagam funções e não publicam o site. A migração SQL inicial foi aplicada manualmente; não executar db push sem alinhar seu histórico.

Instalação de CLI não é publicação nem autorização permanente de Git. Publicar apenas mudanças autorizadas; commit/push do site continuam por pedido explícito.

## Demais jogos — 2026-12-10

Migração dos oito clássicos e publicação pela CLI em [supabase-classicos.md](supabase-classicos.md). Todos reutilizam o mesmo banco e as mesmas políticas; regras/visões continuam próprias. Use npm run deploy:classicos para gerar/publicar esse grupo.

## Liberação de salas vazias — 2026-12-10

Migração aplicada em2026-12-10: substitui as24h iniciais por90s sem contato de nenhum participante e libera imediatamente salas em que todos saíram. Fontes locais ainda sem commit/push. Fluxo em [supabase-salas.md](supabase-salas.md); npm run deploy:salas aplica somente essa migração, sem db push.
