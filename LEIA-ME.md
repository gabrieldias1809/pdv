# Caixa do Bar (código do programa)

Programa de caixa para bar. Roda no Windows 10 ou 11 de 64 bits, sem internet. A internet só é usada para buscar atualizações do próprio programa.

## Onde fica cada coisa
- `src/sql/001_inicial.sql`: as tabelas e regras do banco.
- `src/banco.js`: as regras do negócio. Tudo que grava passa por aqui.
- `src/inicio.js`: escolhe a versão mais nova que esteja íntegra e abre ela.
- `src/atualizar.js` e `src/pacote.js`: procuram, conferem e guardam atualizações.
- `src/principal.js`: abre a janela e recebe os pedidos da tela.
- `src/celular.js`: o painel do dono no celular. As telas dele ficam em `src/celular/`.
- `src/ponte.js`: a única ligação entre a tela e o programa.
- `src/ui/`: as telas. `telas.js` é o comportamento, `estilo.css` é o visual.
- `src/exemplos.json`: produtos simulados do primeiro uso.

Caminho de um toque em "Skol": `telas.js` pede `adicionar` -> `ponte.js` -> `principal.js` -> `banco.js` confere e grava -> a tela redesenha.

## Rodar e testar (precisa do Node.js 24)
    npm install
    npm start
    npm test

## Gerar o instalador
Precisa do zip `electron-vX-win32-x64.zip` (página de versões do Electron no GitHub) e do NSIS 3.11.
Foi montado em Linux, com um `makensis` para Linux dentro da pasta `Bin` do NSIS:

    node construir/montar.mjs electron-win32-x64.zip pasta-do-nsis

## Dados no computador do bar
`%APPDATA%\Caixa do Bar\dados`: banco (`pdv.db`), fotos (`imagens`) e cópias (`backups`).
Desinstalar o programa não apaga essa pasta.

## Lançar uma versão nova
1. Aumente `version` no `package.json` (por exemplo, 0.2.0 para 0.3.0) e rode `npm test`.
2. Gere os arquivos, usando a sua chave secreta:

       node construir/publicar.mjs caminho/chave-de-atualizacao.pem "O que mudou nesta versão"

3. No GitHub, no repositório público `pdv-atualizacoes`, crie uma Release com a tag `v0.3.0` e anexe os dois arquivos de `saida/publicar`.

Os caixas com internet baixam sozinhos e usam a versão nova na próxima vez que abrirem. Sem internet,
leve o arquivo `.caixa` no pendrive: Gestão, Ajustes, "Atualizar por um arquivo".

- Os endereços das atualizações estão em `src/atualizar.js`. O programa tenta primeiro `pdv-atualizacoes` e depois `pdv`. Pelo menos um precisa ser público.
- A chave secreta nunca entra no repositório. Sem ela, os caixas instalados recusam qualquer atualização.
- Mudou o banco? Crie `src/sql/002_....sql`, acrescente em `MUDANCAS` (`src/banco.js`) e termine o arquivo com `PRAGMA user_version = 2;`.
- Mudou o `inicio.js` ou a versão principal do Electron? Aí precisa do instalador completo.

## Painel no celular
O próprio programa abre uma página na rede do bar (porta 8737). Vem desligado. O QR code leva uma chave
secreta que o celular nunca envia pela rede, e tudo que passa é cifrado com ela. O painel só lê: não existe
ação que grave alguma coisa. O QR code guarda o endereço do computador na rede; se ele mudar, é só ler de novo.
Para rodar `testes/celular.test.js`, informe o caminho de um Chromium na variável `CHROMIUM`.

## Licenças
- Cada caixa tem um código, em Gestão, Ajustes, Licença. Sem licença, ele funciona 30 dias como teste.
- `node gerador/montar.mjs` cria o `Gerador de licencas.html`, que assina licenças com a chave secreta, sem internet.
- O programa avisa 7 dias antes de vencer e dá 7 dias de tolerância. Depois, não abre vendas novas. O caixa que
  já estava aberto naquela noite vende até fechar, e o dono continua vendo os números e tirando cópia dos dados.
- Opcional: um `licencas.json` na raiz do `pdv-atualizacoes` (ramo `main`) renova os caixas pela internet.
- As regras estão em `src/licenca.js` e na parte "licença" de `src/banco.js`.
