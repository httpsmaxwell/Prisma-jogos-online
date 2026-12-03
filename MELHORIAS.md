# Prisma — melhorias aplicadas

## Conexão online
- Reconexão do PeerJS ao servidor de sinalização quando ele desconecta, nos dois jogos.
- Mensagens de status mais claras durante reconexão e erros de criação de sala.
- Limpeza do estado de conexão ao fechar o DataConnection.
- IDs de sala com maior espaço de combinação (7 caracteres aleatórios em vez de 5), reduzindo colisões.
- Debug do PeerJS reduzido para evitar logs desnecessários no console.

## Observações importantes
- Os jogos usam conexão P2P via PeerJS. O sucesso de conexão depende de rede, firewall, NAT e disponibilidade dos servidores públicos de sinalização/STUN/TURN configurados.
- Os sete jogos recuperam a partida após recarga da aba com os dados da sessão preservados. Em Batalha Naval, cada navegador guarda sua própria frota e repete apenas o disparo ainda sem resposta, identificado pelo mesmo código.
- Em redes restritas, a retomada ainda depende de conseguir abrir o canal P2P. TURN próprio permanece como opção para ampliar a cobertura dessas redes.

## Melhorias de experiência — 2026-12-03
- Os sete jogos compartilham agora foco visível, preferência por movimento reduzido, alvos de toque maiores nos controles e anúncio acessível dos estados de sala/convite.
- Mensagens de conexão falha ou encerrada orientam a conferir a internet, tentar o mesmo convite e pedir outro quando a sala não existe. Durante a partida, ações comuns permitem recarregar a sessão salva e copiar o convite disponível.
- O catálogo mostra a versão e os requisitos registrados do APK Android. `docs/android-apk.md` explica como preservar a assinatura nas atualizações.
- Esta alteração não foi testada nem publicada nesta rodada.
