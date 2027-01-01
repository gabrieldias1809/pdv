// Licença de uso. É um texto curto, assinado com a chave secreta, que diz até
// quando um caixa (pelo código dele) pode ser usado. Mudar uma letra invalida.
'use strict';
const crypto = require('node:crypto');
const DIA = 864e5, TESTE = 30, AVISO = 7, TOLERANCIA = 7, LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const diaDe = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const ehDia = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const entre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DIA); // dias de a até b
const soma = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
const novoCodigo = () => Array.from({ length: 8 }, () => LETRAS[crypto.randomInt(LETRAS.length)]).join('').replace(/^(.{4})/, '$1-');
const corpo = t => Buffer.from('licenca-v1:' + t); // o prefixo impede usar a assinatura de outra coisa aqui

function fazLicenca({ codigo, validade, emitida }, secreta) { const t = Buffer.from(JSON.stringify({ codigo, validade, emitida })).toString('base64url'); return t + '.' + crypto.sign(null, corpo(t), secreta).toString('base64url'); }
// Devolve { codigo, validade, emitida } ou null. validade nula = para sempre.
function abreLicenca(texto, chave) {
  try {
    const [t, a, sobra] = String(texto ?? '').replace(/\s+/g, '').split('.'); if (!t || !a || sobra !== undefined || t.length > 600) return null;
    if (!crypto.verify(null, corpo(t), chave, Buffer.from(a, 'base64url'))) return null;
    const d = JSON.parse(Buffer.from(t, 'base64url').toString('utf8')); return typeof d.codigo === 'string' && ehDia(d.emitida) && (d.validade === null || ehDia(d.validade)) ? d : null;
  } catch { return null; }
}
// fase: vitalicia, teste, ativa, vencida (ainda na tolerância) ou bloqueada
function situacao({ licenca, inicio, agora }) {
  const hoje = diaDe(agora); if (licenca && licenca.validade === null) return { fase: 'vitalicia', avisa: false };
  const ate = licenca ? licenca.validade : soma(inicio, TESTE), dias = entre(hoje, ate), teste = !licenca;
  const fase = dias >= 0 ? (teste ? 'teste' : 'ativa') : dias >= -TOLERANCIA ? 'vencida' : 'bloqueada';
  return { fase, teste, ate, dias, para: soma(ate, TOLERANCIA), avisa: dias <= AVISO };
}
module.exports = { fazLicenca, abreLicenca, situacao, novoCodigo, diaDe, ehDia, soma, TESTE, TOLERANCIA };
