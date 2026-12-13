# Botões e formulários no celular

Revisão de 2026-12-12 nos 12 jogos e Sala da turma, com foco em menus, entrada, nomes e configuração. Tabuleiros, cartas, desenho e teclado de palpites permanecem próprios de cada partida.

| Encontrado | Padronizado |
|---|---|
| Seleções de dificuldade/regra/tamanho indicadas visualmente, sem estado acessível consistente | aria-pressed acompanha a classe real de seleção; contorno adicional e peso de texto distinguem seleção sem depender apenas da cor |
| Atributos de teclado e correção variavam entre campos equivalentes | Nome com autocomplete de apelido, teclado de texto e correção ortográfica/automática desativada; código com capitalização/correção desativadas |
| Botões de configuração sem tipo explícito | type=button nas ações que não enviam formulário, preservando submits existentes |
| Campos inválidos sem marcação compartilhada | aria-invalid após validação; correção válida limpa a indicação apenas na pré-partida; opções recolhidas abrem para correção |
| Enter no código do Connect não seguia os outros clássicos | Avança ao nome sem tentar conectar |
| Opções com descrições em duas colunas estreitas | Empilhadas até380px; campos de nome e controles mantêm os alvos de toque comuns |

## Cobertura

- Entre Pontos, Connect Four, Naval, Memória, Damas, Xadrez, Velha e Blackjack: rótulos de nome/código já associados; mantidos e atributos de digitação alinhados.
- Stop, Forca, Traço, Uno e Turma: mesmo contrato; segundo nome da Forca com autocomplete correto e ações do Uno com tipo explícito.
- Não foram criadas exigências novas para nomes ou códigos. IDs, limites, valores iniciais e campos obrigatórios preservados.
- Botões selecionados, normais, desabilitados e com foco usam os tokens existentes e alvos de pelo menos44px na pré-partida. Não redimensionar células dos tabuleiros para obter esse mínimo.
- Dicas de teclado indicam a ação disponível: Concluído encerra digitação; Ir somente onde já existe formulário/handler; Próximo no código acompanha a navegação para nome. Não foi criado envio automático genérico.

## Validação e limites

266 testes passaram;15 dirigidos passaram após a delimitação final da validação. Sintaxe inline/utilitário e diff-check válidos; IDs dos13HTML comparados com HEAD. Dois agentes, skill gemini-frontend-design e revisão independente aplicados.

A ferramenta do navegador não iniciou nesta execução; falta conferir visualmente celular/computador claro/escuro e teclado real em aparelho. Sem publicação incluída, nem mudanças de servidor/Supabase.
