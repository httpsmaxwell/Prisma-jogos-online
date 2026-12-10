# Operação das conexões — 2026-12-10

Aplicado aos onze jogos, sem alteração de regras ou aparência. Complementa [ciclo das salas](supabase-salas.md).

## Diagnóstico privado

Os seis adaptadores registram entrada, falha, recuperação e erro de Realtime com jogo, ação, status, duração, categoria de dispositivo e versão do diagnóstico. O código da sala recebe SHA-256; nenhum nome, resposta, palavra, carta, token, IP ou corpo HTTP é enviado por este coletor. A identidade técnica vem de auth.uid(), para deduplicação e limite, sem identificação nominal.

prisma_connection_events não permite leitura nem escrita direta a jogadores. A RPC prisma_record_connection_event exige autenticação, aceita somente campos definidos e limita a 12 eventos por usuário/minuto. Repetições são deduplicadas; falhas do diagnóstico não interrompem partidas. Buffer por aba de até20 eventos/24h; ao receber sessão válida tenta enviar pendências. Uma falha antes de obter qualquer sessão pode ficar apenas no buffer: consultar também os logs do Auth. Registros com mais de7dias são eliminados na próxima inserção aceita, sem agendador.

Para investigar, consultar a tabela pelo SQL Editor administrativo, agregando por game, kind, action, status e created_at. Não abrir SELECT público. Exemplo:

```sql
select game,kind,action,status,count(*) as eventos,round(avg(duration_ms)) as media_ms
from public.prisma_connection_events
where created_at>now()-interval '24 hours'
group by game,kind,action,status order by eventos desc;
```

## Redes compartilhadas

O limite real de novos usuários anônimos era30/hora por IP. auth.rate_limit.anonymous_users passa a120/hora por IP para acomodar redes compartilhadas. Isso não comprova bloqueio na faculdade nem remove restrições de firewall. Sessões existentes são reaproveitadas; inicializações simultâneas compartilham a mesma promessa e, quando disponível, um lock entre abas. Após429, o navegador aguarda60s antes de nova criação, preservando sessões válidas. Limites de salas e ações continuam ativos. Revisar o valor conforme uso/abuso observado; não foi feito teste físico em Wi-Fi universitário.

## Presença com menos processamento

A RPC privada prisma_heartbeat_room atualiza apenas last_seen, a versão CAS da sala e sua validade quando não há mudança de jogo. Evita reconstruir motor, serializar todos os estados e reescrever as visões de todos os jogadores em cada confirmação de presença. Há escrita no registro da sala; não se trata de eliminar todo tráfego ou cobrança.

Ausência nova, retorno, troca de líder, pausa de duelo e prazo de jogo vencido retornam ao processamento completo. As visões por RLS acompanham a validade do pai, sem renovar cada linha de visão. A versão da sala avança para impedir perda de presença por corrida com comandos; a versão da visão fica estável. Realtime continua distribuindo mudanças reais; frequência de heartbeat dos clientes preservada. Uno atualiza o contador de remoção de ausente por relógio local alinhado ao servidor, independente de novos snapshots.

## Publicação

- Migração isolada: npm run deploy:conexao. Não usar db push, pois o esquema inicial foi aplicado manualmente.
- Limite de autenticação: npm run deploy:auth. Configuração declara somente o campo alterado; propriedades remotas omitidas são preservadas. Conferir supabase config diff antes de mudar outros campos.
- Funções e bundles: npm run deploy:online. Publica os onze serviços; build:online apenas gera os artefatos.
- Frontend: commit/push autorizado em main. Não republicar funções quando só frontend mudar.

SQL validado em transação com ROLLBACK: heartbeat/CAS, prazos/pausa, separação por jogador, expiração pelo pai, deduplicação e limite/permissões dos diagnósticos. Também conferidas concorrência de autenticação, reaproveitamento de sessão, cooldown e sanitização inline, sem criar/alterar testes. Entrada de dois usuários e estabilidade da visão verificadas via APIs reais após publicação. Sem navegador ou aparelhos/redes reais.

## Retomar sala na home — 2026-12-10

prisma-resume.mjs acrescenta um botão compacto acima da grade, somente quando há registro Supabase local correspondente à sessão atual e participação ativa confirmada pelo servidor. Caso existam várias salas, mostra a mais recentemente salva. Os seis adaptadores guardam savedAt; registros anteriores continuam compatíveis, com prioridade inferior. Não é histórico de partidas nem atalho para criar outra sala.

A RPC prisma_resumable_rooms recebe até64 códigos e devolve somente código, jogo, fase, validade e horário do servidor. Exige visão própria, participante não removido, last_seen da identidade e sala viva/não fechada. Não exige online=true, permitindo retorno após ausência. last_seen também exclui saídas explícitas de Stop/Forca, cujos motores podem manter o participante offline. Nenhum estado secreto é devolvido e a consulta não renova o prazo.

A home não cria identidade anônima: usa somente getSession. Só carrega o SDK se houver registros candidatos. Consulta ao abrir/voltar, recuperar internet, alterar registros entre abas e a cada15s enquanto visível; expiração calculada com horário do servidor, sem prolongar pela latência. Antes de navegar, revalida. Falha transitória preserva registros e impede navegação sem confirmação; se a sala já estava confirmada e ainda no prazo, permite tentar novamente. Sem sessão ou sala válida o bloco permanece oculto. Sem armazenamento disponível, o catálogo continua funcionando.

Saída/expiração oculta o botão; visitar a home não prolonga os90s. Continuar exige o mesmo perfil do navegador. Navegação usa os hashes já existentes dos onze jogos, sem alterar regras, rotas ou telas de partida.

Publicação: npm run deploy:retomada aplica somente supabase/migrations/202612100004_resume_rooms.sql via CLI, sem db push. Funções dos jogos não mudaram e não exigem republicação. Frontend segue pelo Git/Netlify. Revisão estática por dois agentes, skill gemini-frontend-design aplicada respeitando restrição de não usar navegador. Validação SQL com rollback e cenários Node inline, sem criar ou editar arquivos de teste.
