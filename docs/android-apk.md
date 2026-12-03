# Distribuição do APK Android

## Versão disponível

- APK: `downloads/Prisma-1.0.2.apk`
- Pacote Android: `app.prisma.jogos`
- Compatibilidade registrada: Android 7 ou superior
- O aplicativo abre o catálogo do Prisma e precisa de internet para carregar o site e jogar online.

## Publicar uma atualização

1. Gere uma nova versão do aplicativo e aumente o número interno da versão e o nome exibido (por exemplo, `1.0.3`).
2. Assine com o mesmo certificado da versão publicada. O Android só instala a atualização sobre a versão existente se o certificado for o mesmo.
3. Verifique a assinatura e instale a atualização por cima da versão anterior em um aparelho de validação antes de distribuir.
4. Salve o pacote com o número da versão em `downloads/` e atualize o link e o texto de versão em `index.html` e neste guia.
5. Preserve a associação em `.well-known/assetlinks.json` se o pacote ou certificado forem mantidos. Não publique o arquivo de chave nem a senha.

## Proteção da chave

A chave de assinatura e sua senha devem ficar fora do repositório, em armazenamento seguro com cópia de segurança. Não regenere a chave para uma atualização e não a envie por Git, Netlify ou mensagem. Se a chave for perdida, o Android não aceitará a nova versão como atualização da instalada.
