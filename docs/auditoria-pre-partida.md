# Auditoria das telas antes da partida

Revisão de UI em 2026-12-12. Abrange os 12 jogos e a Sala da turma; configuração e entrada, sem alterar regras ou partidas.

## Antes e depois

| Área | Antes | Agora |
|---|---|---|
| Personalização | Memória tinha botão destacado; Xadrez usava Mais opções; outros ajustes ficavam soltos | Mesmo painel Personalizar partida, descrição curta, borda, fundo, seta e foco visível |
| Nome | Parte dos jogos mostrava Ex.: Max | Orientação Como quer ser chamado(a)?, autocomplete e indicação própria do segundo jogador |
| Entrada por código | Botão visível na Turma, texto sem borda nos jogos | Botão secundário com borda e alvo de 46 px nos 12 jogos |
| Seletores | Alturas e descrições variavam | Alvo mínimo de 44 px, descrições de pelo menos 14 px e foco comum |
| Erros recolhidos | Categoria inválida do Stop podia ficar escondida | Painel abre para expor o erro; campos inválidos também abrem o painel antes do foco nativo |

## Cobertura por jogo

| Jogo | Organização da configuração |
|---|---|
| Memória | Personalizar: temas, regras e tamanho; nomes e dificuldade fora do painel |
| Xadrez | Tempo principal visível; Personalizar: acréscimo por lance |
| Entre Pontos | Personalizar: grade, preenchimento e limite de tempo |
| Batalha Naval | Personalizar: limite de tempo; nomes e dificuldade visíveis |
| Connect Four | Personalizar: desafio, somente no modo aplicável |
| Stop | Personalizar: categorias, rodadas e tempo; nome visível |
| Forca | Personalizar: rodadas; nome e dificuldade solo visíveis |
| Traço | Personalizar: rodadas e tempo; nome e dificuldade visíveis |
| Uno | Nome, adversários e dificuldade visíveis; sem painel vazio |
| Damas | Nomes e dificuldade essenciais visíveis; grupo de dificuldade identificado |
| Velha | Nomes, dificuldade e símbolo essenciais visíveis; sem painel vazio |
| Blackjack | Nomes e início da partida; sem ajustes extras artificiais |
| Sala da turma | Nome, criação/entrada e seleção do próximo jogo; padrão existente mantido |

## Limites

IDs, eventos, valores iniciais e preferências preservados. Os painéis usam details/summary nativos, operáveis por teclado. Regras de lobby continuam como leitura, sem aparência de configuração editável.

Verificação por código e testes. A ferramenta de navegador não iniciou (CreateProcessWithLogonW 32), portanto falta conferir visualmente celular e computador, claro e escuro. Nenhuma publicação incluída nesta revisão.
