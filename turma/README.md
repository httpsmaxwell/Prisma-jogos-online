# Sala da turma · Prisma

Coordenador online em `turma/index.html` para manter de 2 a 8 pessoas juntas entre jogos, com o mesmo convite `#turma-xxxxxxx`. A implementação está no código; a nova migração e a função `turma` precisam ser publicadas antes de disponibilizar a página em produção.

## Uso

1. Uma pessoa cria a sala e compartilha o link, código ou QR.
2. Quando todos estiverem conectados, o líder escolhe um jogo compatível com o tamanho da turma e toca em **Jogar juntos**.
3. Todos abrem automaticamente a mesma partida, com os nomes e identificações existentes.
4. Para trocar, o líder usa **Escolher outro jogo** e confirma o encerramento da partida atual. Todos voltam à seleção na mesma sala, sem outro convite.

Os duelos aceitam exatamente duas pessoas; Uno aceita de 2 a 6; Stop, Forca e Traço aceitam de 2 a 8 dentro da sala da turma. Ludo e Sinuca aceitam de 2 a 4. Ao escolher Ludo, o líder define Clássico ou Rápido. Na Sinuca, **Jogar juntos** abre diretamente a mesa, com aviso de rotação no celular em pé. A escolha não exclui participantes silenciosamente: jogos sem capacidade para todos ficam bloqueados. Se alguém estiver ausente, o início aguarda sua volta; o líder pode remover pessoas ausentes no lobby.

Quem chega pelo convite enquanto a turma já joga aguarda o próximo jogo. Essa chegada não cria participação nem visão privada na partida em andamento.

**Sair da turma** é diferente de sair apenas do jogo aberto dentro dela. Quando alguém que participa da partida confirma a saída da turma, essa partida é encerrada e os demais voltam ao lobby para escolher outro jogo; sair como convidado que ainda aguardava não interrompe a partida atual.

## Retomada e presença

A sala usa a identificação anônima persistida pelo Supabase. Reabrir o mesmo convite no mesmo perfil do navegador recupera a turma e a partida atribuída, sem pedir outro nome. A home oferece **Retomar sala** para o convite estável da turma, em vez de priorizar um convite interno de jogo.

Uma ausência temporária não encerra a turma imediatamente. A presença é confirmada enquanto a página está visível; a sala segue a expiração compartilhada de 90 segundos sem presença. A liderança passa para uma pessoa conectada quando necessário. Se a partida interna expirar, o coordenador retorna à seleção de jogos.

## Arquitetura e privacidade

- `game.mjs` mantém participantes, liderança e a referência da partida atual.
- `catalog.mjs` registra as rotas, chaves de sessão e capacidades dos jogos compatíveis.
- `child-game.mjs` reutiliza os motores existentes para preparar a partida com os mesmos `auth.uid`. As regras e visões privadas continuam próprias de cada jogo.
- `room.mjs` conecta ao endpoint `/functions/v1/turma`, com Auth anônimo, Realtime e leitura HTTP alternativa. Entrada e recuperação têm prazo finito e permitem nova tentativa.
- `bridge.mjs` prepara apenas a sessão atribuída ao usuário antes de abrir o jogo em um iframe da mesma origem. O iframe não é recriado a cada confirmação de presença. As ações de convite continuam apontando para a turma.
- `supabase/functions/turma/handler.mjs` autentica cada ação e limita escolha, retorno e remoção ao líder. O estado público da turma contém somente metadados e participantes; não contém mãos, palavras, palpites ou tabuleiros privados.

A migração `202612120001_shared_party.sql` adiciona o RPC privado `prisma_commit_party`, que grava a turma e a nova partida na mesma transação, verifica versão e recibo da ação e expira a partida anterior. A troca não acumula partidas ativas até estourar a cota de cinco salas por criador.

O vínculo `prisma_party_children` fica privado, com RLS e acesso de serviço. Seus guards impedem acrescentar identificações externas ao estado ou às visões de uma partida interna, mesmo por seu código. O vínculo permanece caso a limpeza remova a turma antes da partida. Os handlers existentes mantêm seus contratos; nessa tentativa de entrada externa bloqueada, o handler legado pode apresentar erro genérico de sincronização.

## Publicação seletiva

Na primeira publicação, executar nesta ordem:

```sh
npm run build:turma
npm run deploy:turma-sql
npm run deploy:turma
```

Depois, enviar a interface ao Git para atualização pelo Netlify, somente com autorização do usuário para subir. Mudanças posteriores somente na interface não exigem republicar os jogos; alterações do coordenador, factories ou dependências do servidor exigem regenerar e publicar a função `turma`. A nova migração não foi executada no banco real durante a implementação local.

Para habilitar o Ludo depois da implantação inicial da Turma, aplicar `202612200001_ludo_party.sql` e publicar a função `turma` antes de atualizar o Netlify. A partida usa a função `ludo` já publicada com suporte às duas variantes.

Para habilitar a Sinuca, aplicar `202612200002_sinuca_party.sql` e publicar a função `turma` antes de disponibilizar a opção no Netlify. A partida usa a função `sinuca` do jogo.

Para habilitar Sinal Duplo, aplicar `202612290001_sinal_duplo_party.sql` e publicar as funções `sinal-duplo` e `turma` antes de disponibilizar a opção no catálogo. O líder escolhe a densidade dos painéis e o tempo na Turma e inicia a busca quando o jogo abrir para o grupo.

## Validação

```sh
node --test turma/*.test.mjs
```

A cobertura automatizada inclui liderança, capacidades, criação dos jogos, visões individuais, troca idempotente, reconexão, expiração, saída e chegada tardia. Os testes do handler usam banco simulado. A conferência em produção depende da migração aplicada e de uma partida entre aparelhos.
