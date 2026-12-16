# Casamento de Marianna e Leonardo

Convite inspirado na conversa de referência: papel claro, folhagens, dourado, vinho, nomes em caligrafia e texto em Cormorant Garamond. Data: **29 de maio de 2027, às 12h**, no **Sítio da Vovó Binha, Montes Claros – MG**.

## Executar

Requer **Node.js 24 ou superior**. Sem dependências externas de execução e sem etapa de instalação ou build:

```sh
npm start
```

Abra http://localhost:3000. Não abra apenas `index.html` nem use um servidor exclusivamente estático: a confirmação e as mensagens dependem da API incluída em `server.mjs`.

## O que está implementado

- Convite responsivo, localização por busca no Google Maps e arquivo para salvar na agenda.
- Confirmação em três etapas: quantidades, dados e revisão.
- De 1 a 30 adultos por confirmação, com nome de todos e e-mail e telefone apenas do primeiro adulto.
- Aviso no topo da revisão: os convites serão enviados posteriormente; a entrada exige apresentação do convite e informar nomes não garante convites para todos.
- Crianças com **9 anos ou mais**: quantidade e nome de cada uma. Crianças **menores de 9 anos**: apenas quantidade. Limite de 30 em cada faixa por confirmação.
- Agradecimento e lembrete opcional da lista de presentes depois da confirmação.
- Pix `leodantas70@gmail.com`, titular **Leonardo Rocha Dantas**, com botão para copiar a chave.
- Mensagem com nome, texto e autorização opcional de exibição, desmarcada por padrão.
- Gravação em SQLite no servidor, validação, proteção contra repetição do mesmo envio e tratamento de erros sem apagar o formulário.

Os dados públicos do Pix ficam em `config.js`. Fontes do Google Fonts têm alternativas locais do sistema caso não carreguem. O mapa é uma **busca pelo nome do sítio**, pois o endereço exato ou link oficial não foi informado.

## Consultar as respostas

Com o servidor iniciado ao menos uma vez, execute na máquina que hospeda o site:

```sh
npm run export
```

Será criada uma pasta datada em `exports/` contendo:

- `convidados.csv`: adultos, seus contatos, nomes das crianças maiores e quantidade das menores;
- `mensagens-privadas-dos-noivos.csv`: todas as mensagens e a escolha de autorização;
- `mensagens-autorizadas-para-exibicao.csv`: **somente** mensagens cujo envio autoriza exibição;
- `backup-respostas.json`: cópia estruturada dos registros.

Esses arquivos e o banco não são servidos ao navegador. O convite não possui uma lista pública de contatos nem um mural público de mensagens. A exportação completa é reservada aos noivos; para a exibição no casamento, utilize somente o arquivo de mensagens autorizadas.

## Publicar para enviar aos convidados

### Prévia no GitHub Pages

O fluxo `.github/workflows/pages.yml` publica os arquivos públicos a cada push em `main`. No repositório, selecione **Settings → Pages → Source → GitHub Actions**. O fluxo executa os testes antes da publicação e não inclui o banco, exportações nem código do servidor no site.

Esta versão é uma prévia estática: confirmação e mensagens exibem um aviso de indisponibilidade, sem coletar dados que não poderiam ser salvos. O convite, mapa, agenda e Pix continuam disponíveis. Para receber respostas online, use a hospedagem Node.js descrita abaixo. A aplicação Node.js mantém os formulários completos.

### Site completo com recebimento de respostas

O projeto está preparado para uma hospedagem com **Node.js 24, HTTPS e disco persistente**, mas esta alteração local não cria uma publicação. GitHub Pages e outras hospedagens apenas estáticas não executam esta API.

Comando de início: `npm start`. Na hospedagem, configure:

```text
HOST=0.0.0.0
PORT=3000
DATA_FILE=/caminho/do/volume-persistente/wedding.sqlite
```

`PORT` pode ser a porta fornecida pelo provedor. O padrão local é `127.0.0.1:3000`, com banco em `data/wedding.sqlite`. Execute uma instância do servidor com esse volume. Preserve o cabeçalho HTTP `Host` no proxy e use HTTPS no endereço público. O limite antiabuso usa o IP da conexão direta; atrás de proxy, configure o limite por visitante no proxy e considere o limite agregado de 60 envios por 10 minutos da API.

Mantenha cópias de segurança do banco usando a exportação ou backup consistente do SQLite. Não publique `data/`, `exports/` ou backups em hospedagens estáticas. Após publicar, teste uma confirmação e uma mensagem no endereço público e confirme o recebimento na exportação antes de distribuir o convite.

## Verificar

```sh
npm test
```

Os testes usam bancos isolados e cobrem persistência após reinício, repetição de envio, validação de todos os adultos, faixas infantis, consentimento, bloqueio de acesso ao banco e métodos/origens inválidos. Dados de teste não são inseridos no banco real do casamento.

## Estrutura

- `index.html`, `styles.css`, `app.js`: convite e formulários.
- `config.js`: Pix e configuração pública.
- `assets/`: ilustrações vetoriais e ícone do casal.
- `server.mjs`, `lib/validation.mjs`: servidor e validação.
- `scripts/export.mjs`: exportação local das respostas.
- `tests/`: verificações automatizadas.

A integração do chá revelação foi removida. Nenhuma resposta é enviada ao formulário do projeto de exemplo.
