# Forca · Prisma

Décimo jogo do catálogo. Solo com catálogo local de 386 palavras em categorias variadas; local com duas pessoas no mesmo aparelho; online com duas ou mais pessoas, por código/link e QR. Não exige cadastro. Interface e teclado A–Z seguem os temas do Prisma. O teclado do aparelho não é usado para palpites; nome, palavra e categoria têm seus formulários próprios, sem foco automático.

## Participantes no lobby online

O líder inicia a partida quando há participantes conectados suficientes. Cada pessoa aparece com número de entrada, avatar e borda de cor atribuída no lobby. A cor se mantém durante as atualizações da lista. O cabeçalho mostra a quantidade de participantes e quantos estão online.


## Funcionamento

Padrão de três rodadas. No local/online, uma pessoa escolhe a palavra e a categoria; a autoria alterna entre participantes online. Os demais escolhem uma letra por turno, com troca de vez após acerto ou erro. Quem preparou a palavra não dá palpites. Há seis erros compartilhados; letras já escolhidas não se repetem. Acentos e Ç correspondem às letras sem acento, e espaços/hífens já aparecem.

Cada letra correta escolhida vale um ponto, independentemente do número de ocorrências; completar a palavra vale mais três. Se a turma atingir seis erros, quem preparou a palavra ganha três pontos. O líder avança rodadas intermediárias; ao final aparece ranking e revanche. No solo, o catálogo escolhe as palavras.

## Conexão e privacidade

O transporte ativo é Supabase, selecionado por online.mjs. O motor e a palavra completa ficam no servidor; cada jogador recebe sua visão privada por RLS. Fechar a aba não abandona a palavra: reabrir o convite no mesmo perfil retoma o estado, mesmo após troca de líder. Saída explícita conserva as regras de abandono do motor. Publicação e limites em [Supabase dos grupos](../docs/supabase-grupos.md).

### Transporte PeerJS legado (desativado pelas flags)

Transporte próprio em `room.mjs`, adaptado das correções do Stop, sem modificar os demais jogos: PeerJS/WebRTC, serialização JSON, autenticação de identidade, snapshots personalizados, timeout de entrada de 25 segundos e retomada. Só a pessoa que escolheu a palavra recebe o segredo na sua visualização; ele é revelado a todos ao terminar a rodada.

O anfitrião executa o motor e necessariamente conhece a palavra tecnicamente. P2P pressupõe anfitrião honesto; não impede um cliente modificado. O checkpoint público esconde o segredo. Se a liderança migrar sem um checkpoint privado válido, a rodada em andamento volta à escolha de palavra, desfazendo somente seus pontos provisórios e preservando rodadas anteriores. Esse reinício é preferível a expor a palavra aos adversários. Saída da pessoa que escolheu a palavra também pode exigir reiniciar a rodada.

Retomada depende do armazenamento da mesma aba, dos pares disponíveis e do serviço de sinalização. No modo local, a palavra deve ser preparada em segredo e o aparelho passado após a proteção de privacidade.

## Arquivos

`game.mjs`: regras; `words.mjs`: catálogo; `room.mjs`: rede; `index.html`, `ui.mjs`, `style.css`: telas. Capa vetorial em `img/capa.svg`. Tutorial e QR reutilizam os componentes do Prisma. Catálogo e roleta incluem Forca em `../index.html`.

As verificações Node usam motor, rede e DOM simulados. Não substituem conferência em celular ou conexão entre redes diferentes. Consulte o plano do projeto para resultados desta entrega.

## Dificuldade no solo

Escolha Fácil, Médio (padrão) ou Difícil como ponto de partida. O catálogo tem 30 faixas editoriais por familiaridade, grafia e variedade de letras. Cada palavra descoberta aumenta o alvo da próxima em uma faixa, até o limite 30; após perder, o desafio é mantido. Palavras não se repetem durante a partida. A revanche volta ao nível inicial escolhido. Continuam seis erros por palavra e a mesma pontuação. Online e local mantêm palavras escolhidas pelos participantes.
