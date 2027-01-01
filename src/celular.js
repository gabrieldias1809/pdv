// Painel do dono no celular, pela rede Wi-Fi do bar. Só mostra, não altera nada.
//
// Como fica protegido:
// - O QR code leva uma chave secreta depois do "#", parte do endereço que o
//   celular nunca envia pela rede.
// - Pedidos e respostas vão cifrados com essa chave. Quem só está no mesmo
//   Wi-Fi não lê nada e nem consegue tentar PINs.
// - Mesmo com o QR code, precisa do PIN do dono.
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), vm = require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'celular', 'cifra.js'), 'utf8').replace('"use strict";', ''));
const { xchacha20poly1305 } = globalThis.Cifra, txt = new TextEncoder(), IDA = txt.encode('pdv1:ida'), VOLTA = txt.encode('pdv1:volta');
const PORTA = 8737, DURA = 12 * 36e5, ARQS = { '/': ['index.html', 'text/html; charset=utf-8'], '/painel.js': ['painel.js', 'text/javascript; charset=utf-8'], '/cifra.js': ['cifra.js', 'text/javascript; charset=utf-8'], '/painel.css': ['painel.css', 'text/css; charset=utf-8'] };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const cifra = (chave, aad, obj) => { const n = crypto.randomBytes(24); return Buffer.concat([n, xchacha20poly1305(chave, n, aad).encrypt(txt.encode(JSON.stringify(obj)))]); };
const decifra = (chave, aad, b) => JSON.parse(Buffer.from(xchacha20poly1305(chave, new Uint8Array(b.subarray(0, 24)), aad).decrypt(new Uint8Array(b.subarray(24)))).toString('utf8'));
const TESTE = process.env.PDV_TESTE_REDE; // só para os testes automáticos
const local = ip => { ip = String(ip || '').replace(/^::ffff:/, ''); return (!!TESTE && ip.startsWith(TESTE)) || /^(127\.|10\.|192\.168\.|169\.254\.)/.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip); };
// Endereços deste computador, deixando por último as redes virtuais.
function enderecos() {
  const virtual = /virtual|vmware|vethernet|hyper-v|wsl|docker|tailscale|zerotier|vpn|loopback|br-|veth/i;
  return Object.entries(os.networkInterfaces()).flatMap(([nome, xs]) => xs.filter(x => x.family === 'IPv4' && !x.internal && local(x.address) && !x.address.startsWith('169.254.')).map(x => ({ nome, ip: x.address })))
    .sort((a, b) => virtual.test(a.nome) - virtual.test(b.nome) || b.ip.startsWith('192.168.') - a.ip.startsWith('192.168.'));
}

class Celular {
  constructor(banco, registra = () => {}) { this.banco = banco; this.registra = registra; this.sessoes = new Map(); this.falhas = new Map(); this.srv = null; this.porta = null; this.erro = null; }
  ativo() { return this.banco.cfg('celular') === '1'; }
  chave() { const k = this.banco.cfg('celular_chave'); return k ? new Uint8Array(Buffer.from(k, 'base64url')) : null; }
  async ligar() {
    if (!this.chave()) this.banco.poeCfg('celular_chave', crypto.randomBytes(32).toString('base64url'));
    this.banco.poeCfg('celular', '1'); await this.subir();
  }
  async desligar() { this.banco.poeCfg('celular', '0'); this.sessoes.clear(); await this.descer(); }
  trocarChave() { this.banco.poeCfg('celular_chave', crypto.randomBytes(32).toString('base64url')); this.sessoes.clear(); }
  descer() { const s = this.srv; this.srv = null; this.porta = null; return s ? new Promise(r => { s.close(() => r()); s.closeAllConnections(); }) : Promise.resolve(); }
  async subir() {
    if (this.srv) return; this.erro = null;
    for (let p = PORTA; p < PORTA + 5; p++) {
      const s = http.createServer((q, r) => this.atende(q, r)); s.headersTimeout = 5000; s.requestTimeout = 10000; s.keepAliveTimeout = 15000; s.maxConnections = 40;
      const ok = await new Promise(f => { s.once('error', e => { this.erro = e.code; f(false); }); s.listen(p, '0.0.0.0', () => f(true)); });
      if (ok) { s.on('error', this.registra); this.srv = s; this.porta = p; this.erro = null; return; }
      if (this.erro !== 'EADDRINUSE' && this.erro !== 'EACCES') return;
    }
  }
  situacao() {
    const k = this.banco.cfg('celular_chave'); if (!this.srv) return { ligado: false, erro: this.erro };
    return { ligado: true, links: enderecos().map(e => ({ ...e, url: `http://${e.ip}:${this.porta}/#${k}` })) };
  }
  atende(q, r) {
    const ip = q.socket.remoteAddress, fim = (c, b = '', t = 'text/plain') => { r.writeHead(c, { 'content-type': t, 'content-length': Buffer.byteLength(b), 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); r.end(b); };
    try {
      if (!local(ip)) return fim(403);
      if (q.method === 'GET') { const a = Object.hasOwn(ARQS, q.url) && ARQS[q.url]; return a ? fim(200, fs.readFileSync(path.join(__dirname, 'celular', a[0])), a[1]) : fim(404); }
      if (q.method !== 'POST' || q.url !== '/api') return fim(405);
      const f = this.falhas.get(ip); if (f && f.ate < Date.now()) this.falhas.delete(ip); else if (f?.n >= 20) { fim(429); return q.destroy(); }
      const ps = []; let n = 0; q.on('error', () => {});
      q.on('data', p => { n += p.length; if (n > 2048) { fim(413); q.destroy(); } else ps.push(p); });
      q.on('end', () => {
        if (n > 2048) return; const k = this.chave(); let d;
        try { d = decifra(k, IDA, Buffer.concat(ps)); } catch { // chave errada ou QR code antigo
          if (this.falhas.size > 500) this.falhas.clear(); const g = this.falhas.get(ip) || { n: 0 }; g.n++; g.ate = Date.now() + 60000; this.falhas.set(ip, g); return fim(401);
        }
        let s; try { s = this.responde(d); } catch (e) { const aviso = e.constructor.name === 'Aviso'; if (!aviso) this.registra(e); s = { erro: aviso ? e.message : 'Algo deu errado. Tente de novo.' }; }
        fim(200, cifra(k, VOLTA, { ...s, i: d.i }), 'application/octet-stream'); // "i" prova que a resposta é deste pedido
      });
    } catch (e) { this.registra(e); if (!r.headersSent) fim(500); }
  }
  responde(d) {
    for (const [t, s] of this.sessoes) if (s.ate < Date.now()) this.sessoes.delete(t);
    if (d.acao === 'entrar') {
      const u = this.banco.donoPorPin(d.pin), t = crypto.randomBytes(24).toString('base64url'); if (this.sessoes.size > 50) this.sessoes.clear();
      this.sessoes.set(t, { u: u.id, h: u.pin_hash, ate: Date.now() + DURA }); return { sessao: t };
    }
    const s = typeof d.sessao === 'string' && this.sessoes.get(d.sessao), u = s && this.banco.um("SELECT pin_hash FROM usuarios WHERE id=? AND ativo=1 AND perfil='admin'", s.u);
    if (!u || u.pin_hash !== s.h) { if (s) this.sessoes.delete(d.sessao); return { entrar: true, bar: this.banco.cfg('nome_bar'), cor: this.banco.cfg('cor_topo') }; } // trocou o PIN ou perdeu o acesso: sai
    if (d.acao === 'sair') { this.sessoes.delete(d.sessao); return { entrar: true }; }
    return { dados: this.banco.resumoCelular(typeof d.dia === 'string' ? d.dia : null) };
  }
}
module.exports = { Celular, cifra, decifra, IDA, VOLTA, local };
