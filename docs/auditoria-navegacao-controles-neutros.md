# Navegação, escolhas e controles neutros

Revisão de 2026-12-12. Prioridade: Voltar previsível, escolhas preservadas e distinção entre personalização e ajuda, sem destaque azul nesses dois controles.

## Antes e depois

| Área | Antes | Depois |
|---|---|---|
| Personalizar partida | Borda e fundo com mistura de azul | Painel com fundo e borda neutros, descrição e seta; foco neutro |
| Tutorial | Botão largo preenchido em azul, borda colorida e peso forte | Ação de ajuda sem fundo preenchido ou borda colorida, texto menor e foco neutro; alvo de44px |
| Histórico | Avançar para sala descartada podia regravar o convite antigo na URL | Configuração de fallback usa URL limpa antes de registrar o estado |
| Preferências | Utilitário também alcançava seletor usado na partida | Limitado à configuração pública da pré-partida |
| Grupos | Cinco páginas sem utilitário compartilhado; segundo nome da Forca não coberto | Utilitário integrado e segundo nome compartilhado |
| Stop | Campos numéricos e categorias não eram lembrados pelo utilitário | Valores válidos e IDs de categorias públicas preservados; respostas e códigos excluídos |
| Após sair de um convite | O guard inicial podia bloquear novas preferências até recarregar | Guard dinâmico permite salvar ao abrir configuração visível sem sala ativa |
| Convite ativo | Alterações de sala podiam ser confundidas com preferências locais | Configuração confirmada da sala não é sobrescrita por escolhas locais |

## Alcance por jogo

| Jogo | Revisão aplicada |
|---|---|
| Entre Pontos | Histórico compartilhado; preferências restritas à pré-partida; personalização e tutorial neutros |
| Connect Four | Histórico e escolhas; personalização e tutorial neutros |
| Batalha Naval | Histórico e escolhas; personalização e tutorial neutros |
| Memória | Histórico e escolhas de tema/regras/tamanho; controles neutros |
| Damas | Histórico e escolhas; tutorial neutro, sem painel extra artificial |
| Xadrez | Histórico com URL limpa após descartar sala; relógio/acréscimo locais preservados; controles neutros |
| Velha | Histórico e escolhas; tutorial neutro |
| Blackjack | Histórico e nomes; tutorial neutro, sem novas configurações |
| Stop | Preferências públicas de rodadas/tempo/categorias; controles neutros |
| Forca | Dificuldade/rodadas e nomes, incluindo jogador2; controles neutros |
| Traço | Dificuldade/rodadas/tempo e nome; controles neutros |
| Uno | Nome e configuração de computadores; tutorial neutro |
| Sala da turma | Nome compartilhado; escolha do jogo da turma excluída das preferências locais; Como funciona já era neutro |

## O que foi preservado

Voltar mantém os campos do DOM; isso já funcionava e não exigiu reescrever navegação. Avançar não ressuscita uma partida descartada. Regras existentes de saída, autenticação, retomada por identidade e expiração não foram alteradas. Configurações de uma sala ativa continuam sob autoridade do servidor. Sem cartas, palavras secretas, respostas ou códigos de convite nas preferências.

Personalização continua expansível; Tutorial continua abrindo o mesmo conteúdo e exercícios. Contraste calculado do texto neutro do Tutorial sobre os tokens comuns:5,56:1 no claro e5,61:1 no escuro. Os controles permanecem visualmente distintos e acessíveis por teclado.

## Validação técnica

278 testes passaram, incluindo regressões vermelhas antes dos fixes de histórico e preferências. Sintaxe dos utilitários, carregamento único nos cinco grupos e diff-check válidos. Dois agentes de implementação e revisão de contraste/foco forneceram evidências; o guard final de gravação foi ajustado após achado da revisão e testado novamente.

## Validação visual

A ferramenta de navegador não iniciou nesta execução. Portanto, a conferência visual real em celular/computador claro/escuro e teclado aberto continua pendente. As medições de contraste e os testes não equivalem a capturas ou aprovação visual. Nenhuma publicação incluída nesta revisão.
