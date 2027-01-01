// Cria saida/Gerador de licencas.html, um arquivo só. Não leva a chave secreta. Uso: node gerador/montar.mjs
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { buildSync } from 'esbuild';
const raiz = path.resolve(import.meta.dirname, '..'), exige = createRequire(import.meta.url), pub = crypto.createPublicKey(exige('../src/chave-publica.js')).export({ format: 'jwk' }).x;
const js = buildSync({ stdin: { contents: "export { ed25519 } from '@noble/curves/ed25519.js';", resolveDir: raiz }, bundle: true, minify: true, format: 'iife', globalName: 'Curva', target: 'es2020', write: false }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.mkdirSync(path.join(raiz, 'saida'), { recursive: true }); const sai = path.join(raiz, 'saida/Gerador de licencas.html');
fs.writeFileSync(sai, fs.readFileSync(path.join(raiz, 'gerador/modelo.html'), 'utf8').replace('/*CURVA*/', () => '/* noble-curves, licença MIT, Paul Miller */' + js).replace('/*PUBLICA*/', pub)); console.log(sai);
