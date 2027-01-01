// Procura, confere e guarda versões novas. Elas só entram em uso na próxima
// vez que o programa abrir, para nunca interromper uma venda.
'use strict';
const { app, net } = require('electron');
const fs = require('original-fs'), path = require('node:path');
const { compara, confereFicha, abrePacote } = require('./pacote.js'), CHAVE = require('./chave-publica.js');
const ENDERECO = (!app.isPackaged && process.env.PDV_ATUALIZACAO) || 'https://github.com/gabrieldias1809/pdv/releases/latest/download/';
const LIMITE = 40e6, { versao: RODANDO, base: BASE, pasta } = global.PDV;
const le = a => { try { return JSON.parse(fs.readFileSync(path.join(pasta, a), 'utf8')); } catch { return null; } };
let situacao = { tipo: 'nada' }, ocupado = null;

function guardada() { try { const d = confereFicha(le('atual.json'), CHAVE); return compara(d.versao, RODANDO) > 0 && !(le('ruins.json') || []).includes(d.versao) && fs.existsSync(path.join(pasta, d.versao + '.asar')) ? d : null; } catch { return null; } }
const pronta = d => (situacao = { tipo: 'pronta', versao: d.versao, notas: String(d.notas || '').slice(0, 600) });
// Diz se vale a pena: 'nova', 'velha' ou 'instalador' (mudou a base do programa).
function avalia(d) { if ((le('ruins.json') || []).includes(d.versao) || compara(d.versao, RODANDO) <= 0) return 'velha'; return d.base === BASE ? 'nova' : 'instalador'; }
function instala(buf) {
  const { ficha, dados, programa } = abrePacote(buf, CHAVE), a = avalia(dados); if (a !== 'nova') return a;
  const alvo = path.join(pasta, dados.versao + '.asar'), grava = (arq, b) => { const t = arq + '.tmp', f = fs.openSync(t, 'w'); try { fs.writeFileSync(f, b); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(t, arq); };
  grava(alvo, programa); const at = le('atual.json'); if (at && JSON.parse(at.dados).versao === RODANDO) grava(path.join(pasta, 'anterior.json'), JSON.stringify(at));
  grava(path.join(pasta, 'atual.json'), JSON.stringify(ficha)); pronta(dados);
  const fica = new Set([dados.versao, RODANDO].map(v => v + '.asar')); for (const f of fs.readdirSync(pasta)) if (f.endsWith('.asar') && !fica.has(f)) fs.rmSync(path.join(pasta, f), { force: true });
  return 'nova';
}
async function baixa(nome, max) {
  const r = await net.fetch(ENDERECO + nome, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error('resposta ' + r.status);
  const ps = []; let n = 0; for await (const p of r.body) { n += p.length; if (n > max) throw new Error('arquivo grande demais'); ps.push(p); } return Buffer.concat(ps);
}
async function busca() {
  const d = confereFicha(JSON.parse((await baixa('atualizacao.json', 65536)).toString('utf8')), CHAVE), a = avalia(d), g = guardada();
  if (g && compara(g.versao, d.versao) >= 0) return pronta(g);
  if (a === 'velha') return (situacao = { tipo: 'nada' }); if (a === 'instalador') return (situacao = { tipo: 'instalador', versao: d.versao });
  instala(await baixa('atualizacao-' + d.versao + '.caixa', LIMITE)); return situacao;
}
const procurar = () => (ocupado ??= busca().finally(() => { ocupado = null; }));
function porArquivo(arq) { if (fs.statSync(arq).size > LIMITE) throw new Error('grande demais'); return instala(fs.readFileSync(arq)); }
const g0 = guardada(); if (g0) pronta(g0);
module.exports = { procurar, porArquivo, situacao: () => situacao };
