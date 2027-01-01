// Formato e conferência das atualizações. Um pacote .caixa é:
// 4 bytes com o tamanho da ficha + ficha assinada (JSON) + programa (asar).
'use strict';
const crypto = require('node:crypto');
const compara = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// Devolve os dados da ficha só se a assinatura for nossa.
function confereFicha(ficha, chave) {
  if (typeof ficha?.dados !== 'string' || typeof ficha.assinatura !== 'string') throw new Error('ficha inválida');
  if (!crypto.verify(null, Buffer.from(ficha.dados), chave, Buffer.from(ficha.assinatura, 'base64'))) throw new Error('assinatura inválida');
  const d = JSON.parse(ficha.dados);
  if (!/^\d+\.\d+\.\d+$/.test(d.versao) || !/^\d+$/.test(d.base) || !/^[0-9a-f]{64}$/.test(d.sha256)) throw new Error('ficha incompleta');
  return d;
}
function abrePacote(buf, chave) {
  const n = buf.length > 4 ? buf.readUInt32BE(0) : 0; if (!n || n > 65536 || n + 4 >= buf.length) throw new Error('pacote inválido');
  const ficha = JSON.parse(buf.subarray(4, 4 + n).toString('utf8')), dados = confereFicha(ficha, chave), programa = buf.subarray(4 + n);
  if (sha(programa) !== dados.sha256) throw new Error('pacote corrompido'); return { ficha, dados, programa };
}
function fazPacote(dados, programa, secreta) {
  const txt = JSON.stringify({ ...dados, sha256: sha(programa) }), ficha = { dados: txt, assinatura: crypto.sign(null, Buffer.from(txt), secreta).toString('base64') }, f = Buffer.from(JSON.stringify(ficha)), n = Buffer.alloc(4);
  n.writeUInt32BE(f.length); return { ficha, pacote: Buffer.concat([n, f, programa]) };
}
module.exports = { compara, sha, confereFicha, abrePacote, fazPacote };
