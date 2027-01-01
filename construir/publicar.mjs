// Cria os dois arquivos de uma atualização, em saida/publicar:
//   atualizacao.json e atualizacao-X.Y.Z.caixa
// Uso: node construir/publicar.mjs <chave-de-atualizacao.pem> "O que mudou"
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { createPackage } from '@electron/asar';
const exige = createRequire(import.meta.url), { fazPacote, abrePacote } = exige('../src/pacote.js'), publica = exige('../src/chave-publica.js');
const raiz = path.resolve(import.meta.dirname, '..'), P = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'))), sai = process.env.SAIDA || path.join(raiz, 'saida/publicar'), tmp = fs.mkdtempSync(path.join(raiz, '.tmp-'));
try {
  const fonte = process.env.FONTE || path.join(raiz, 'src'), versao = process.env.VERSAO || P.version; fs.cpSync(fonte, path.join(tmp, 'p/src'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'p/package.json'), JSON.stringify({ name: P.name, productName: P.productName, version: versao, main: 'src/inicio.js' })); await createPackage(path.join(tmp, 'p'), path.join(tmp, 'a'));
  const base = exige('electron/package.json').version.split('.')[0], { ficha, pacote } = fazPacote({ versao, base, notas: process.argv[3] || '' }, fs.readFileSync(path.join(tmp, 'a')), fs.readFileSync(process.argv[2], 'utf8'));
  abrePacote(pacote, publica); // se a chave for outra, para aqui
  fs.rmSync(sai, { recursive: true, force: true }); fs.mkdirSync(sai, { recursive: true }); fs.writeFileSync(path.join(sai, 'atualizacao.json'), JSON.stringify(ficha)); fs.writeFileSync(path.join(sai, `atualizacao-${versao}.caixa`), pacote);
  console.log(`Versão ${versao}: ${(pacote.length / 1000).toFixed(0)} KB`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
