'use strict';
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const R = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), hm = t => new Date(t.replace(' ', 'T')).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }), tempo = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t.replace(' ', 'T'))) / 6e4)); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const F = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito' }, txt = new TextEncoder(), guarda = { le: () => { try { return sessionStorage.getItem('s'); } catch { return null; } }, poe: v => { try { if (v) sessionStorage.setItem('s', v); else sessionStorage.removeItem('s'); } catch { /* navegador não deixou guardar: pede o PIN de novo */ } } };
let D = null, tela = 'hoje', quando = null, sessao = guarda.le(), pin = '', erro = '', fora = false, ocupado = false, marca = {};

// A chave vem depois do "#" do QR code. Tudo vai e volta cifrado com ela.
const chave = (() => { try { const b = atob(location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/')); return b.length === 32 ? Uint8Array.from(b, c => c.charCodeAt(0)) : null; } catch { return null; } })();
async function pede(o) {
  const n = crypto.getRandomValues(new Uint8Array(24)), i = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
  const c = Cifra.xchacha20poly1305(chave, n, txt.encode('pdv1:ida')).encrypt(txt.encode(JSON.stringify({ ...o, sessao, i }))), corpo = new Uint8Array(24 + c.length); corpo.set(n); corpo.set(c, 24);
  const ab = new AbortController(), tm = setTimeout(() => ab.abort(), 8000);
  try {
    const r = await fetch('/api', { method: 'POST', body: corpo, cache: 'no-store', signal: ab.signal }); if (r.status === 401) return { velho: true }; if (!r.ok) throw new Error(r.status);
    const b = new Uint8Array(await r.arrayBuffer()), d = JSON.parse(new TextDecoder().decode(Cifra.xchacha20poly1305(chave, b.subarray(0, 24), txt.encode('pdv1:volta')).decrypt(b.subarray(24)))); if (d.i !== i) throw new Error('resposta trocada'); return d;
  } finally { clearTimeout(tm); }
}
async function atualiza() {
  if (ocupado || !chave) return; ocupado = true;
  try {
    const r = await pede({ acao: 'ver', dia: quando }); fora = false;
    if (r.velho) { D = null; avisoCheio('Este QR code não vale mais. Leia o novo na tela do caixa, em Gestão, Ajustes.'); return; }
    if (r.entrar) { D = null; sessao = null; guarda.poe(null); if (r.bar) marca = { bar: r.bar, cor: r.cor }; } else if (r.dados) { D = r.dados; marca = D; } else erro = r.erro || '';
  } catch { fora = true; if (!D) { avisoCheio('Não achei o caixa. Confira se o celular está no Wi-Fi do bar e se o programa está aberto no computador.'); return; } } finally { ocupado = false; }
  desenha();
}
const avisoCheio = t => { $('nav').innerHTML = ''; $('tela').innerHTML = `<p class="meio">${esc(t)}</p><button class="sai" data-a="tenta">Tentar de novo</button>`; };
const linha = (a, b, c = '') => `<div class="l ${c}"><span>${a}</span><b>${b}</b></div>`, linhaSub = (a, b, sub, c = '') => `<div class="l q ${c}"><span><b>${a}</b></span><b>${b}</b><p class="sub">${sub}</p></div>`, barra = (n, v, w, y = '') => `<div style="margin-top:12px"><div class="l" style="border:0;padding:0"><span>${n}</span><b>${v}</b></div><div class="t ${y}"><i style="width:${Math.max(0, w)}%"></i></div></div>`;
// Ícones Lucide (licença ISC, https://lucide.dev)
const IC = {"hoje": "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\" /><path d=\"M18 17V9\" /><path d=\"M13 17V5\" /><path d=\"M8 17v-3\" />", "mesas": "<rect width=\"7\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"14\" y=\"3\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"14\" y=\"14\" rx=\"1\" /><rect width=\"7\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\" />", "vendas": "<path d=\"M13 16H8\" /><path d=\"M14 8H8\" /><path d=\"M16 12H8\" /><path d=\"M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z\" />", "estoque": "<path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\" /><path d=\"M12 22V12\" /><polyline points=\"3.29 7 12 12 20.71 7\" /><path d=\"m7.5 4.27 9 5.15\" />"};
const telas = {
  hoje() {
    const p = D.painel; if (!p.dias.length) return '<p class="meio">Os números aparecem depois que o caixa for aberto pela primeira vez.</p>';
    const fv = Object.values(p.formas), e = sum(fv, x => x), pg = p.vendas.filter(v => v.status === 'paga'), top = p.produtos.filter(x => x.q > 0).slice(0, 8), mx = Math.max(1, ...fv), mq = top[0]?.q || 1, d = p.anterior ? Math.round((e - p.anterior.v) / p.anterior.v * 100) : null;
    return `${noites()}<section class="cx gr todo"><span class="sub">Entrou em vendas</span><b>${R(e)}</b>${d == null ? '' : `<span class="${d < 0 ? 'bad' : 'ok'}">${Math.abs(d)}% ${d < 0 ? 'menos' : 'mais'} que a noite anterior</span>`}</section>
<div class="kp todo"><div class="cx">Vendas<b>${pg.length}</b></div><div class="cx">Média por venda<b>${R(pg.length ? Math.round(sum(pg, v => v.total) / pg.length) : 0)}</b></div><div class="cx">Lucro bruto<b>${R(sum(p.produtos, x => x.lucro))}</b></div><div class="cx">Saiu da gaveta<b>${R(sum(p.movs.filter(m => m.tipo !== 'suprimento'), m => m.valor))}</b></div></div>
<section class="cx"><h2>Como pagaram</h2>${Object.entries(F).map(([k, n]) => barra(n, R(p.formas[k] || 0), (p.formas[k] || 0) / mx * 100)).join('')}</section>
<section class="cx"><h2>Mais vendidos</h2>${top.map(x => barra(esc(x.nome), x.q, x.q / mq * 100, 'y')).join('') || '<p class="sub">Nenhuma venda ainda.</p>'}</section>
<section class="cx"><h2>Gaveta</h2>${p.turnos.map(c => linha(`${esc(c.abriu)} abriu às ${hm(c.aberto)}`, R(c.fundo)) + linha('Deve ter na gaveta', R(c.esperado)) + (c.fechado ? linha(`${esc(c.fechou)} contou às ${hm(c.fechado)}`, R(c.contado)) + `<p class="${c.diferenca < 0 ? 'bad' : c.diferenca ? 'war' : 'ok'}" style="margin:4px 0 10px;font-weight:600">${c.diferenca ? (c.diferenca < 0 ? 'Faltaram ' : 'Sobraram ') + R(Math.abs(c.diferenca)) : 'Bateu certinho'}</p>` : '<p class="ok" style="margin:4px 0 10px;font-weight:600">Caixa aberto</p>')).join('')}</section><button class="sai todo" data-a="sair">Sair do painel</button>`;
  },
  mesas: () => `<section class="cx gr todo"><span class="sub">A receber agora</span><b>${R(sum(D.contas, c => c.falta))}</b><span class="sub">${D.contas.length} ${D.contas.length === 1 ? 'conta aberta' : 'contas abertas'}</span></section>${D.contas.map(c => `<section class="cx"><div class="l m" style="padding-top:0"><span><b>${c.mesa ? 'Mesa ' + c.mesa : 'Balcão'}</b><br><span class="sub">${tempo(c.desde)}${c.pago ? ', já pagou ' + R(c.pago) : ''}</span></span><b>${R(c.falta)}</b></div>${c.itens.map(i => linha(`${i.q} × ${esc(i.nome)}`, R(i.q * i.preco))).join('')}</section>`).join('')}`,
  vendas() {
    const p = D.painel; if (!p.dias.length) return '<p class="meio">Nenhuma venda ainda.</p>';
    return `${noites()}<section class="cx"><h2>Vendas</h2>${p.vendas.map(v => linhaSub(`${hm(v.hora)}, ${v.mesa ? 'mesa ' + v.mesa : 'balcão'}`, R(v.total), v.status === 'cancelada' ? 'Cancelada: ' + esc(v.motivo) : esc(v.itens), v.status === 'cancelada' ? 'ris' : '')).join('') || '<p class="sub">Nenhuma venda ainda.</p>'}</section>
<section class="cx"><h2>Itens cancelados</h2>${p.cancelados.map(c => linhaSub(esc(c.nome), hm(c.hora), `${c.mesa ? 'Mesa ' + c.mesa : 'Balcão'}, ${esc(c.motivo)}, por ${esc(c.quem)}`)).join('') || '<p class="sub">Nenhum cancelamento.</p>'}</section>`;
  },
  estoque() { const w = D.estoque.filter(p => p.saldo <= p.min), o = D.estoque.filter(p => p.saldo > p.min), l = p => linha(esc(p.nome), p.saldo <= 0 ? '<span class="bad">Acabou</span>' : p.saldo + ' un.'); return `<section class="cx"><h2 class="${w.length ? 'war' : ''}">Precisa repor</h2>${w.map(l).join('') || '<p class="sub">Nada por enquanto.</p>'}</section><section class="cx"><h2>Em dia</h2>${o.map(l).join('') || '<p class="sub">Nenhum produto.</p>'}</section>`; },
};
const noites = () => `<select id="nt" class="todo" aria-label="Noite">${D.painel.dias.map(x => `<option value="${x}" ${x === D.painel.dia ? 'selected' : ''}>${dia(x)}</option>`).join('')}</select>`;
function desenha() {
  document.documentElement.style.setProperty('--bar', /^#[0-9a-f]{6}$/i.test(marca.cor) ? marca.cor : '#ffc629'); const nome = marca.bar || 'Painel do bar'; document.title = nome;
  $('topo').innerHTML = `<i>${esc([...nome][0]?.toUpperCase())}</i><div><b>${esc(nome)}</b>${D ? `<small class="${fora ? 'off' : ''}">${fora ? 'Sem contato com o caixa' : D.aberto ? 'Caixa aberto, atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Caixa fechado'}</small>` : ''}</div>`;
  if (!D) { $('nav').innerHTML = ''; $('tela').innerHTML = `<div class="pin"><h1>PIN do dono</h1><div class="pts" role="img" aria-label="${pin.length} números digitados">${Array.from({ length: Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div><div class="num">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="n" data-v="${n}">${n}</button>`).join('')}<button data-a="ap" class="pq">Apagar</button><button data-a="n" data-v="0">0</button><button data-a="ok" class="go pq">Entrar</button></div><b class="bad" role="alert">${esc(erro)}</b></div>`; return; }
  if (document.activeElement?.id === 'nt') return; // não fecha a lista de noites na mão da pessoa
  const y = $('tela').scrollTop; $('nav').innerHTML = [['hoje', 'Resumo'], ['mesas', 'Contas'], ['vendas', 'Vendas'], ['estoque', 'Estoque']].map(([v, n]) => `<button data-a="tela" data-v="${v}" ${tela === v ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[v]}</svg>${n}</button>`).join(''); $('tela').innerHTML = `<div class="cols">${telas[tela]()}</div>`; $('tela').scrollTop = y;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const { a, v } = b.dataset;
  if (a === 'n') { pin = (pin + v).slice(0, 6); erro = ''; desenha(); } else if (a === 'ap') { pin = pin.slice(0, -1); desenha(); } else if (a === 'tela') { tela = v; desenha(); $('tela').scrollTop = 0; } else if (a === 'tenta') atualiza();
  else if (a === 'sair') { try { await pede({ acao: 'sair' }); } catch { /* some daqui de qualquer jeito */ } sessao = null; guarda.poe(null); D = null; desenha(); }
  else if (a === 'ok' && !ocupado) { const p = pin; pin = ''; try { const r = await pede({ acao: 'entrar', pin: p }); if (r.sessao) { sessao = r.sessao; guarda.poe(sessao); erro = ''; await atualiza(); return; } erro = r.erro || 'Leia o QR code de novo.'; } catch { erro = 'Não achei o caixa. Confira o Wi-Fi.'; } desenha(); }
});
document.addEventListener('change', e => { if (e.target.id === 'nt') { quando = e.target.value; e.target.blur(); atualiza(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && D) atualiza(); }); setInterval(() => { if (!document.hidden && D) atualiza(); }, 10000); addEventListener('hashchange', () => location.reload());
if (chave) atualiza(); else avisoCheio('Abra este painel pelo QR code que aparece no caixa, em Gestão, Ajustes.');
