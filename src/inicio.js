// Primeira coisa que roda. Escolhe a versão mais nova que esteja íntegra:
// a instalada ou uma baixada depois. Se uma versão nova falhar 2 vezes ao
// abrir, volta sozinho para a anterior. Mexa aqui o mínimo possível: este
// arquivo só muda com o instalador completo.
'use strict';
const { app } = require('electron');
const fs = require('original-fs'), path = require('node:path');
const { compara, sha, confereFicha } = require('./pacote.js'), CHAVE = require('./chave-publica.js');
app.setName('Caixa do Bar'); if (process.env.PDV_PASTA) app.setPath('userData', process.env.PDV_PASTA); // usado nos testes
const pasta = path.join(app.getPath('userData'), 'versoes'), tent = path.join(pasta, 'tentando.json'), ruinsArq = path.join(pasta, 'ruins.json');
const le = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch { return p; } };

if (!app.requestSingleInstanceLock()) app.quit(); // dois caixas abertos no mesmo PC confundem
else {
  const base = process.versions.electron.split('.')[0], embutida = require('../package.json').version;
  let escolha = { versao: embutida, raiz: path.join(__dirname, '..') };
  try {
    fs.mkdirSync(pasta, { recursive: true });
    const t = le(tent, null), ruins = le(ruinsArq, []);
    if (t?.n >= 2 && !ruins.includes(t.versao)) { ruins.push(t.versao); fs.writeFileSync(ruinsArq, JSON.stringify(ruins)); fs.rmSync(tent, { force: true }); }
    for (const nome of ['atual.json', 'anterior.json']) {
      try {
        const d = confereFicha(le(path.join(pasta, nome), null), CHAVE), arq = path.join(pasta, d.versao + '.asar');
        if (d.base === base && compara(d.versao, escolha.versao) > 0 && !ruins.includes(d.versao) && sha(fs.readFileSync(arq)) === d.sha256) { escolha = { versao: d.versao, raiz: arq, baixada: true }; break; }
      } catch { /* não há, ou está estragada: tenta a próxima */ }
    }
    if (escolha.baixada) { const a = le(tent, null); fs.writeFileSync(tent, JSON.stringify({ versao: escolha.versao, n: a?.versao === escolha.versao ? a.n + 1 : 1 })); }
  } catch { /* sem acesso à pasta: segue com a versão instalada */ }
  global.PDV = { versao: escolha.versao, base, pasta, funcionou: () => fs.rmSync(tent, { force: true }) };
  require(path.join(escolha.raiz, 'src', 'principal.js'));
}
