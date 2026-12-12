# Prisma · Jogos no navegador

O Prisma reúne 12 jogos que rodam direto no navegador, sem cadastro. Jogue com amigos em salas online, divida o mesmo aparelho ou enfrente o computador, conforme o jogo escolhido.

**[Jogar no Prisma](https://prisma-io.netlify.app/)** · [Baixar para Android](https://prisma-io.netlify.app/downloads/Prisma-1.0.2.apk)

## Como jogar online

1. Escolha um jogo e crie uma sala no modo **Online**.
2. Compartilhe o link, o código ou o QR Code da sala.
3. Quando todos entrarem, inicie a partida seguindo as instruções na tela.

Se a conexão cair ou a página recarregar, abra o convite no mesmo perfil do navegador ou use **Retomar sala** na página inicial. A retomada fica disponível enquanto a sala estiver ativa. Nos duelos online, a partida pausa ao detectar a ausência de um jogador e preserva o relógio.

## Catálogo

| Jogo | Modos disponíveis |
| --- | --- |
| [Batalha Naval](https://prisma-io.netlify.app/batalha-naval/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Blackjack (21)](https://prisma-io.netlify.app/blackjack/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Connect Four](https://prisma-io.netlify.app/connect-four/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Damas](https://prisma-io.netlify.app/damas/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Entre Pontos](https://prisma-io.netlify.app/entre-pontos/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Forca](https://prisma-io.netlify.app/forca/) | Online, solo, 2 jogadores no mesmo aparelho |
| [Jogo da Memória](https://prisma-io.netlify.app/jogo-da-memoria/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Jogo da Velha](https://prisma-io.netlify.app/jogo-da-velha/) | Online, contra o computador, 2 jogadores no mesmo aparelho |
| [Stop (Adedonha)](https://prisma-io.netlify.app/stop/) | Online |
| [Traço (Gartic)](https://prisma-io.netlify.app/traco/) | Online |
| [Uno](https://prisma-io.netlify.app/uno/) | Online, contra o computador |
| [Xadrez](https://prisma-io.netlify.app/xadrez/) | Online, contra o computador, 2 jogadores no mesmo aparelho |

O catálogo acima lista os jogos próprios do Prisma. O atalho para conteúdo externo na página inicial fica fora da contagem.

## Recursos da plataforma

- Tutoriais com regras e instruções para começar.
- Sorteio de jogo na página inicial.
- Tema claro e escuro, controle de som e interface para celular e computador.
- Nome e preferências lembrados no navegador.

## Android

Baixe o APK pelo site, abra o arquivo e siga as instruções do Android. O aplicativo é compatível com Android 7 ou superior e usa internet para carregar o catálogo. Confira o [guia de distribuição](docs/android-apk.md) para detalhes técnicos.

## Desenvolvimento local

O site usa HTML, CSS e JavaScript e é hospedado no Netlify. Para abrir o catálogo e os jogos sem compilar o frontend, sirva a raiz do repositório por HTTP:

```bash
npx serve .
```

O modo online usa Supabase Auth anônimo, Postgres, Realtime e Edge Functions. O servidor mantém o estado da sala e entrega a cada participante a visão prevista pelas regras do jogo. Os modos locais funcionam independentemente do Supabase.

- [Padrões de interface e comportamento](docs/padroes-prisma.md)
- [Configuração do Supabase](docs/supabase.md)
- [Ciclo de vida e retomada das salas](docs/supabase-salas.md)
- [Conexão e diagnóstico](docs/supabase-conexao.md)

Desenvolvido por [Maxwell](https://github.com/httpsmaxwell).
