# Prisma · Jogos online

Portal com 17 jogos de navegador. Jogue em salas online, no mesmo aparelho ou contra o computador, conforme o jogo. Não é preciso criar uma conta. No Android, há também um APK opcional.

🌐 **Site:** https://prisma-io.netlify.app/

## Jogos

| Jogo | Descrição | Modos |
|---|---|---|
| **Traço (Gartic)** | Uma pessoa desenha, a turma envia palpites e todos se revezam. | Online, 2 a 8 pessoas |
| **Batalha Naval** | Posicione sua frota e afunde os navios do adversário. | Online, contra o computador e 2 jogadores locais |
| **Connect Four** | Alinhe quatro peças antes do adversário. | Online, contra o computador e 2 jogadores locais |
| **Entre Pontos** | Ligue os pontos e feche mais quadrados que o oponente. | Online, contra o computador e 2 jogadores locais |
| **Jogo da Memória** | Encontre os pares antes do adversário e lembre onde cada carta estava. | Online, contra o computador e 2 jogadores locais |
| **Damas** | Capture peças em sequência e promova suas peças a damas. | Online, contra o computador e 2 jogadores locais |
| **Xadrez** | Proteja seu rei e dê xeque-mate. | Online, contra o computador e 2 jogadores locais |
| **Blackjack (21)** | Peça cartas ou pare para chegar perto de 21, sem apostas. | Online (duelo direto), contra o computador (dealer) e 2 jogadores locais |
| **Jogo da Velha** | Faça três em linha, coluna ou diagonal. | Online, contra o computador e 2 jogadores locais |
| **Forca** | Descubra palavras com teclado de A a Z na tela e escolha de palavra em rodízio. | Solo, 2 jogadores locais e online em grupo |
| **Stop (Adedonha)** | Uma letra e 8 categorias por rodada, com revisão e votação. | Online em grupo |
| **Uno** | Combine cores e símbolos, acumule +2/+4 e termine suas cartas. | Online em grupo (2–6) e contra o computador |
| **The Mind** | Joguem as cartas na ordem sem combinar os números. | Online, 2 a 4 pessoas |
| **Arco** | Ajuste a mira, considere o vento e use o terreno. | Online, contra o computador, 2 jogadores locais e Treino |
| **Ludo** | Leve os peões até a chegada no modo Clássico ou Rápido. | Online e local, 2 a 4 pessoas. Contra 1 a 3 computadores |
| **Sinuca** | Mire, puxe o taco e jogue pela bola 8. | Online e local, 2 a 4 pessoas. Contra 1 a 3 computadores |
| **Sinal Duplo** | Encontre os dois símbolos em comum em rodadas simultâneas. | Treino e online, 2 a 4 pessoas |

No Blackjack online, cada pessoa joga uma mão e enfrenta diretamente a outra: vence quem chegar mais perto de 21 sem estourar; o dealer não participa. No 2 jogadores locais, as duas mãos enfrentam o dealer e também são comparadas entre si. Contra o computador, você joga contra o dealer. Nos modos com dealer, ele compra até chegar a 17 e para com qualquer 17, inclusive com ás valendo 11.

Regras e limites do Uno: [uno/README.md](uno/README.md). A compra acumulada segue a regra da casa definida para o Prisma.


## Telas antes da partida

Menus, configuração e convites seguem os padrões de `prisma-pregame.css`. Aparecem só os modos disponíveis em cada jogo, na ordem Online, Contra o computador ou Solo e jogo local. O Arco tem direção visual própria na pré-partida.

## Padrões comuns

Nomenclatura, conexão, retomada e efeitos seguem [Padrões do Prisma](docs/padroes-prisma.md). Os tempos comuns de apresentação ficam em `prisma-feedback.js`; os adaptadores preservam os protocolos e a privacidade de cada jogo.

## Recursos de uso

- Tutoriais com regras e demonstrações conforme o jogo.
- Indicação da vez e acesso ao resultado e à revanche conforme o modo.
- No online, pedido e aceite de revanche entre os participantes.
- Nome e opções de configuração lembrados neste navegador.
- QR Code de convite gerado localmente, sem enviar o link a serviços externos.
- Navegação entre etapas pelo Voltar do celular, sem abrir automaticamente o teclado nos formulários de nome. Sem histórico de partidas ou atalho de último jogo.
- Troca de jogo com o mesmo amigo após convite e aceite dos dois, sem compartilhar outro link; indicador de conexão nas salas online.
- Desafios contra o computador em Connect Four e Memória; temas de animais, comidas e objetos nas cartas da Memória.
- Proteção ao passar o aparelho nas partidas locais de Naval e Blackjack.

- A página inicial oferece **Retomar sala** quando encontra uma sala ativa da sua sessão.
- Nos duelos online, a partida pausa ao detectar desconexão. O relógio é preservado, e a interface oferece esperar ou encerrar a partida.

## Instalar no Android

Abra o catálogo e toque em **Baixar Prisma para Android**. Depois, abra o APK baixado e siga a instalação do Android. O ícone do Prisma abre o catálogo em janela própria. Os convites podem ser abertos pelo navegador e o jogo online precisa de conexão.

O APK atual é a versão **1.0.2**, compatível com Android 7 ou superior. O aplicativo precisa de internet para carregar os jogos. Para atualizar o APK, é necessário manter a chave de assinatura original; consulte [o guia de distribuição](docs/android-apk.md).

## Como jogar online

1. Escolha um jogo na página inicial.
2. Crie uma sala e compartilhe o código com seu amigo.
3. Seu amigo entra com o código, abre o link ou escaneia o QR Code da sala, e a partida começa.

A Sala da Turma reúne de 2 a 8 pessoas, com 16 jogos disponíveis conforme o tamanho do grupo. O líder usa **Escolher outro jogo** para voltar à seleção mantendo o mesmo convite. [Guia da Sala da Turma](turma/README.md)

Se a página recarregar durante a partida, reabra o convite no mesmo perfil do navegador ou use **Retomar sala** na página inicial. O código continua válido enquanto a sala estiver ativa.

Todos os jogos online usam salas persistentes no Supabase, no mesmo projeto/banco. O servidor executa as regras e entrega somente a visão de cada participante. Reabrir o convite no mesmo perfil recupera sua participação, mesmo com o navegador do criador fechado. Há Realtime e leitura HTTP alternativa; os modos locais não dependem do serviço. Consulte [configuração](docs/supabase.md) e [publicação dos clássicos](docs/supabase-classicos.md). Os transportes PeerJS anteriores permanecem desativados pelas flags; convites antigos não são convertidos.

## Estrutura do projeto

```
prisma/
├── index.html              # Página inicial com a lista de jogos
├── img/                    # Ícones e imagem de pré-visualização (og.jpg)
├── batalha-naval/
│   ├── index.html
│   └── img/
├── connect-four/
│   ├── index.html
│   └── img/
├── entre-pontos/
│   ├── index.html
│   └── img/
├── jogo-da-memoria/
│   ├── index.html
│   └── img/
├── damas/
│   ├── index.html
│   └── img/
├── xadrez/
│   ├── index.html
│   ├── img/
│   └── vendor/             # chess.js incluído localmente
├── blackjack/             # Mesa de 21, regras e conexão online
├── jogo-da-velha/          # Tabuleiro 3×3, computador, salas por convite e capa (og.jpg)
├── stop/                  # Stop em grupo, catálogo de categorias, regras e reconexão
├── forca/                 # Forca solo, local e online em grupo
├── uno/                   # Uno online em grupo e contra o computador
├── traco/                 # Desenho e palpites online
├── the-mind/              # Cartas online para 2 a 4 pessoas
├── arco/                  # Arena, treino e partidas online
├── ludo/                  # Modos Clássico e Rápido
├── sinuca/                # Bola 8 e escolha de mesa
├── sinal-duplo/           # Treino e rodadas simultâneas por símbolos
├── turma/                 # Sala com convite compartilhado entre jogos
├── supabase/              # Regras de servidor, funções e migrações
├── prisma-accessibility.css # Ajustes comuns de acessibilidade e toque
├── prisma-recovery.js     # Ações comuns para recuperar convites
├── tabuleiro/              # Base compartilhada de Damas e Xadrez
│   ├── damas.mjs
│   ├── xadrez.mjs
│   ├── ui.mjs
│   ├── peer-config.mjs
│   └── prisma.css
└── MELHORIAS.md            # Histórico de melhorias e observações técnicas
```

O guia de atualização do APK fica em `docs/android-apk.md`.

Cada jogo tem sua própria página HTML e deve ser aberto por HTTP local. Damas e Xadrez compartilham a base em `tabuleiro/`. As páginas são estáticas. O empacotamento das funções do Supabase usa as dependências de desenvolvimento.

## Como rodar localmente

Para abrir todos os jogos e testar o modo online entre duas abas ou dispositivos, use um servidor HTTP local, por exemplo:

```bash
npx serve .
```

ou a extensão *Live Server* do VS Code.

## Testes

Use Node.js 24 e rode `npm test`. A mesma suíte roda no GitHub Actions quando há um push para a `main` ou um pull request com destino a ela. Os testes da suíte usam dados locais e serviços simulados. [Configuração dos testes](.github/workflows/tests.yml)

## Tecnologias

- HTML, CSS e JavaScript puro
- Supabase Auth, Postgres, Realtime e Edge Functions para salas persistentes; PeerJS preservado como transporte legado
- Hospedagem estática no [Netlify](https://www.netlify.com/)

## Tema

O site segue automaticamente o tema claro ou escuro do sistema operacional.

## Autor

Desenvolvido por **Maxwell** ([@httpsmaxwell](https://github.com/httpsmaxwell)).
