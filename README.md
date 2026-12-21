# Casamento de Marianna e Leonardo

O site reúne o [convite](index.html), a [lista de presentes](presentes.html), as [fotos](fotos.html) e os [recados](recados.html). A celebração será em 29 de maio de 2027, às 12h, no Sítio da Vovó Binha, em Montes Claros, MG.

## Publicar no GitHub Pages

O [workflow](.github/workflows/pages.yml) publica o site estático a cada push em `main`. Em **Settings → Pages**, a fonte deve ser **GitHub Actions**. As páginas usam caminhos relativos para funcionar tanto no domínio do casamento quanto no endereço padrão do Pages. O build inclui uma assinatura do conteúdo no nome de cada arquivo JavaScript e CSS para evitar que páginas recentes carreguem versões antigas do cache.

O navegador chama um aplicativo da Web do Google Apps Script. A planilha, a autorização do Google Fotos e o ID do álbum são gerenciados no Google. Sem a URL do aplicativo, os formulários do GitHub Pages exibem um aviso e a galeria fica aguardando a configuração.

### Configurar o Google Apps Script

1. Abra um projeto no [Google Apps Script](https://script.google.com/) com a conta que será dona do álbum e que pode editar a planilha privada do casamento. Copie [Code.gs](google/Code.gs) e [Photos.gs](google/Photos.gs) para o editor. Em **Configurações do projeto**, habilite a exibição do arquivo de manifesto e use o conteúdo de [appsscript.json](google/appsscript.json).
2. Em **Propriedades do script**, crie `SPREADSHEET_ID` com o trecho entre `/d/` e `/edit` da URL da planilha. As abas `Convidados` e `Mensagens` são criadas no primeiro envio de cada tipo. Cada convidado identificado ganha uma linha. As crianças menores de 9 anos são registradas pela quantidade.
3. Em **Configurações do projeto → Projeto do Google Cloud**, associe o número do projeto **Casamento**. Ative a **Google Photos Library API** nesse projeto e configure o consentimento OAuth. Em modo de teste, inclua a conta dona do álbum entre os usuários de teste. Para uso continuado, configure o OAuth para produção conforme as exigências do Google. Para contas externas em modo de teste, o Google pode exigir nova autorização após sete dias. [Projetos do Apps Script](https://developers.google.com/apps-script/guides/cloud-platform-projects) · [OAuth do Google](https://developers.google.com/identity/protocols/oauth2#expiration)
4. Execute `configurarAlbum` no editor e conceda as permissões solicitadas. A função cria o álbum **Casamento de Marianna e Leonardo** no Google Fotos e registra `PHOTOS_ALBUM_ID` automaticamente. Ao executar novamente, ela reutiliza o ID já salvo.
5. Use **Implantar → Nova implantação → Aplicativo da Web**. Selecione **Executar como eu** e acesso **Qualquer pessoa**, inclusive sem login. A URL termina em `/exec`. Ao alterar o código do Apps Script, abra **Gerenciar implantações** e publique uma versão nova da mesma implantação para manter a URL.
6. No GitHub, em **Settings → Secrets and variables → Actions → Variables**, crie `WEDDING_GOOGLE_API_URL` com a URL `/exec`. Rode o workflow **Publicar convite no GitHub Pages** ou faça push em `main`. No site publicado, faça uma confirmação, um recado e um envio de foto de teste. Confira as duas abas e o álbum usando a conta dos noivos.

As abas recebem um identificador por envio. Tentativas repetidas com os mesmos dados e o mesmo identificador retornam o registro existente. O aplicativo da Web aceita novos registros, lista fotos do álbum e retorna nome e texto dos recados autorizados para o site. O compartilhamento da planilha deve ficar restrito aos noivos.

### Carrossel de recados

Todos os envios ficam na aba `Mensagens`. O carrossel mostra somente as linhas com `Sim` em **Pode exibir no site**. Essa coluna é criada no primeiro envio com a API atualizada. Para retirar um cartão do ar, troque o valor dessa coluna para `Não`. A autorização **Pode exibir no casamento** é independente.

### Álbum e envios

O Google Fotos permite listar pela Library API apenas fotos criadas pelo mesmo aplicativo. Para exibir fotos que já estão em outro álbum, selecione as imagens do casamento, baixe-as e envie-as pela página **Fotos**. O álbum exibido é o que `configurarAlbum` criou. [Mudanças da API do Google Fotos](https://developers.google.com/photos/support/updates)

A galeria é pública. Cada pessoa pode selecionar várias fotos na mesma operação e autorizar a publicação. O formulário aceita JPG, PNG, WebP e HEIC com até 12 MB por arquivo. O envio tem um limite agregado de 120 fotos por hora. Os noivos podem pausar novos envios definindo `PHOTO_UPLOADS_ENABLED` como `false` nas propriedades do script. Para retirar uma foto da galeria, remova-a do álbum no Google Fotos.

## Desenvolvimento local

Com Node.js 24 ou superior, execute `npm start` e abra [localhost:3000](http://localhost:3000). Em desenvolvimento, os formulários gravam em SQLite quando a URL do Google estiver vazia. Para verificar o aplicativo do Google localmente, preencha `googleApiUrl` em [config.js](config.js) com uma implantação de teste.

`npm test` executa os testes com dados isolados. `npm run export` exporta as respostas que foram recebidas pelo servidor local em `exports/`. No site publicado com Apps Script, consulte as respostas diretamente na planilha.
