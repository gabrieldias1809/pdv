'use strict';
const $ = i => document.getElementById(i), sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const R = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), V = c => (c / 100).toFixed(2).replace('.', ',');
// "12", "12,5", "1.234,50" viram centavos. Texto inválido vira NaN e é recusado.
const C = s => { s = String(s).replace(/R\$|\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(+s * 100) : NaN; };
const F = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito' };
const hm = t => new Date(t.replace(' ', 'T')).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const diaBr = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
let E, P, U, ui = { v: 'vender', cat: null, bu: '', mesa: null, ab: false, dia: null, sub: 'resumo' }, ent = { id: null, pin: '' }, ed, fila = Promise.resolve();

const btn = (a, v, t, c = '', x = '') => `<button type="button" data-a="${a}" data-v="${esc(v)}" class="${c}" ${x}>${t}</button>`;
const go = (t, x = '') => `<button class="go cobrar" ${x}>${t}</button>`;
const erro = '<b class="bad" id="fe" role="alert"></b>';
const dono = () => E.usuario?.perfil === 'admin', prod = id => E.prods.find(p => p.id == id), mesaN = id => E.mesas.find(m => m.id === id)?.numero;
const VAZIA = { id: null, itens: [], pags: [], total: 0, pago: 0, falta: 0, servico: 0 };
const conta = (m = ui.mesa) => E.contas.find(c => c.mesa === m) || { ...VAZIA, mesa: m }, lug = m => m ? 'Mesa ' + mesaN(m) : 'Balcão';
const disp = p => p.x ? Math.min(...p.x.map(([i, q]) => { const y = prod(i); return y?.saldo != null ? Math.floor(y.saldo / q) : Infinity; })) : p.saldo ?? Infinity;

let tt;
const avisa = (m, ruim) => { $('toast').innerHTML = esc(m); $('toast').style.background = ruim ? '#b3261e' : ''; ($('dlg').open ? $('dlg') : document.body).append($('toast')); $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), ruim ? 6000 : 3500); };
const abre = (h, larga) => { const d = $('dlg'); if (d.contains($('toast'))) document.body.append($('toast')); d.innerHTML = h; d.className = larga ? 'larga' : ''; if (!d.open) d.showModal(); };
const fecha = () => { if ($('dlg').contains($('toast'))) document.body.append($('toast')); $('dlg').close(); };
const topo = (t, x = 'Fechar') => `<div class="row sp"><h2 id="dt">${t}</h2>${btn('x', '', x)}</div>`;
// Pede uma ação ao programa. Se der erro, mostra e interrompe.
class Recusado extends Error {}
async function pede(n, ...a) { const r = await window.caixa.pedir(n, ...a); if (r.erro) { const fe = $('dlg').open && $('fe'); if (fe) fe.textContent = r.erro; else avisa(r.erro, true); throw new Recusado(r.erro); } return r.ok; }
async function atualiza() { E = await pede('estado'); if (E.usuario && ui.v === 'dono') { P = await pede('painel', ui.dia); U = await pede('usuarios'); } desenha(); }

/* ---------- entrada ---------- */
const relogio = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), hoje = () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const ini = n => `<i class="av">${esc([...String(n)][0]?.toUpperCase())}</i>`, selo = (t, c = '') => `<span class="sel ${c}">${t}</span>`;
const capa = h => `<div class="porta"><section class="capa"><div class="faixa">${ic('produtos', 38)}</div><div class="nome">${E.instalado ? esc(E.bar) : 'Caixa do Bar'}</div><div><div class="hora" data-hora>${relogio()}</div><div class="data">${hoje()}</div></div></section><section class="lugar">${h}</section></div>`;
const porta = {
  instalar: () => capa(`<form id="f-instalar" class="g"><h2>Vamos configurar o caixa</h2><label>Nome do bar<input id="i-bar" required maxlength="40" autofocus></label><label>Seu nome (dono)<input id="i-nome" required maxlength="30"></label>
    <div class="f2"><label>PIN, 4 a 6 números<input id="i-pin" type="password" inputmode="numeric" required maxlength="6" autocomplete="off"></label><label>Repita o PIN<input id="i-pin2" type="password" inputmode="numeric" required maxlength="6" autocomplete="off"></label></div>
    <label class="row nw"><input type="checkbox" id="i-ex" checked>Começar com produtos de exemplo</label><b class="bad" id="fi" role="alert"></b>${go('Começar')}</form>`),
  entrar: () => capa(ent.id == null ? `<div class="g"><h2>Quem está no caixa?</h2><div class="pessoas">${E.pessoas.map(p => btn('pessoa', p.id, ini(p.nome) + `<span>${esc(p.nome)}</span>` + (p.perfil === 'admin' ? selo('Dono') : ''))).join('')}</div>${btn('esqueci', '', 'Esqueci o PIN do dono')}</div>`
    : `<div class="g"><div class="row sp nw"><div class="row nw">${ini(E.pessoas.find(p => p.id == ent.id)?.nome)}<h2>${esc(E.pessoas.find(p => p.id == ent.id)?.nome)}</h2></div>${btn('pessoa', '', 'Trocar')}</div><p class="sub" style="text-align:center">Digite seu PIN</p><div class="pin" role="img" aria-label="${ent.pin.length} números digitados">${Array.from({ length: Math.max(4, ent.pin.length) }, (_, i) => `<i class="${i < ent.pin.length ? 'on' : ''}"></i>`).join('')}</div><div class="num">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => btn('tecla', n, n)).join('')}${btn('tecla', 'apaga', ic('apagar', 24), '', 'aria-label="Apagar"')}${btn('tecla', 0, 0)}${btn('entrar', '', 'Entrar', 'go', 'style="font-size:18px"')}</div></div>`),
  caixa: () => `<div class="lugar" style="height:100%"><form id="f-abrir" class="g cx" style="padding:26px"><div><h2>Abrir o caixa</h2><p class="sub" style="margin-top:6px">Conte o dinheiro que já está na gaveta para dar troco.</p></div><label>Troco inicial<input id="a-fundo" inputmode="decimal" placeholder="0,00" autofocus></label><b class="bad" id="fi" role="alert"></b>${go('Abrir caixa')}</form></div>`,
};

/* ---------- telas ---------- */
function grade() {
  const o = conta(), b = ui.bu.toLowerCase(), L = achados();
  return L.map(p => { const q = sum(o.itens.filter(x => x.prod === p.id), x => x.q), d = disp(p), min = p.x ? 2 : p.min; return btn('add', p.id, `<span class="fig">${fig(p)}</span><b>${esc(p.nome)}</b><span class="pr"><span class="n">${R(p.preco)}</span>${d !== Infinity && d > min ? `<small>${d} un.</small>` : ''}</span>${q ? `<span class="qt">${q}</span>` : ''}${d <= 0 ? selo('Sem estoque', 'b') : d <= min ? selo('Restam ' + d, 'w') : ''}`, 'p' + (q ? ' tem' : '') + (d <= 0 ? ' zero' : '')); }).join('')
    || `<p class="sub" style="grid-column:1/-1">${b ? 'Nenhum produto com esse nome.' : dono() ? 'Nenhum produto aqui. Cadastre em Gestão, Produtos.' : 'Nenhum produto aqui. Peça para o dono cadastrar.'}</p>`;
}
const achados = () => { const b = ui.bu.toLowerCase(); return E.prods.filter(p => p.ativo && (b ? p.nome.toLowerCase().includes(b) : p.cat === ui.cat)); };
const tempo = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t.replace(' ', 'T'))) / 6e4)); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const qtd = n => n + (n === 1 ? ' item' : ' itens');
const mapa = a => `<div class="mesas">${E.mesas.map(m => { const o = E.contas.find(c => c.mesa === m.id); return btn(a, m.id, `<strong>${m.numero}${o ? '' : ic('mesa', 20)}</strong><span>${o ? `<b class="n">${R(o.falta)}</b><br>${qtd(sum(o.itens, x => x.q))}, ${tempo(o.desde)}` : 'Livre'}</span>`, o ? 'oc' : '', `aria-label="Mesa ${m.numero}, ${o ? 'ocupada' : 'livre'}"`); }).join('')}</div>`;
const lista = (ls, f, vazio) => ls.length ? ls.map(f).join('') : `<p class="sub">${vazio}</p>`;
const barra = (n, v, w, y = '') => `<div class="br ${y}"><div class="row sp nw"><span>${n}</span><b class="n">${v}</b></div><div class="tr"><i style="width:${Math.max(0, w)}%"></i></div></div>`;
const campoBusca = (id, v, dica) => `<div class="bus">${ic('busca', 18)}<input id="${id}" type="search" placeholder="${dica}" aria-label="${dica}" value="${esc(v)}"></div>`;
const telas = {
  vender() {
    const o = conta(), b = !ui.mesa, cs = E.cats.filter(c => E.prods.some(p => p.ativo && p.cat === c.id)), n = sum(o.itens, x => x.q); if (!cs.some(c => c.id === ui.cat)) ui.cat = cs[0]?.id ?? null;
    return `<div class="venda"><section class="cat"><div class="filtro"><div class="tabs">${cs.map(c => btn('cat', c.id, `<span class="fig">${fig(E.prods.find(p => p.ativo && p.cat === c.id))}</span>${esc(c.nome)}`, '', `aria-pressed="${!ui.bu && ui.cat === c.id}"`)).join('')}</div>${campoBusca('busca', ui.bu, 'Buscar')}</div><div class="grade" id="grade">${grade()}</div></section>
<aside class="conta ${ui.ab ? 'ab' : ''}" aria-label="Conta"><div class="cab row sp nw"><div><h2>${lug(ui.mesa)}</h2><span class="sub">${o.id ? `${qtd(n)}, ${tempo(o.desde)}` : 'Conta nova'}</span></div><span class="row nw">${b ? (o.id && !o.pago ? btn('limpar', o.id, ic('lixo', 24), '', 'aria-label="Limpar conta" title="Limpar conta"') : '') : btn('ir', '', 'Balcão')}${btn('fechaconta', '', 'Voltar', 'fecha')}</span></div>
<div class="itens">${o.itens.length ? o.itens.map((x, i) => `<div class="it"><b>${esc(x.nome)}</b><b class="n">${R(x.preco * x.q)}</b><span class="sub n">${R(x.preco)} cada</span><span class="q">${btn('menos', i, ic('menos', 24), '', `aria-label="Tirar um ${esc(x.nome)}"`)}<b>${x.q}</b>${btn('add', x.prod, ic('mais', 24), '', `aria-label="Mais um ${esc(x.nome)}"`)}</span></div>`).join('') : `<div class="vazio">${ic('vender', 36)}<span>Toque em um produto<br>para começar a venda</span></div>`}</div>
<div class="pe">${o.servico ? `<div class="row sp"><span class="sub">Serviço</span><b class="n">${R(o.servico)}</b></div>` : ''}${o.pago ? `<div class="row sp"><span class="sub">Já pago</span><b class="n">${R(o.pago)}</b></div>` : ''}<div class="row sp nw"><span>${o.pago ? 'Falta' : 'Total'}</span><span class="tot n">${R(o.falta)}</span></div>${btn('cobrar', '', 'Cobrar <kbd>F9</kbd>', 'go cobrar', o.id ? '' : 'disabled')}${b && E.mesas.length ? btn('guardar', '', ic('mesas', 24) + 'Colocar em uma mesa', '', o.id && !o.pago ? '' : 'disabled') : ''}</div></aside>
${btn('verconta', '', `<span>${lug(ui.mesa)}: ${qtd(n)}</span><span class="n">${R(o.falta)}</span>`, 'go ver')}</div>`;
  },
  mesas() { const oc = E.contas.filter(c => c.mesa); return `<div class="pag"><div class="row"><h2 style="margin-right:8px">Mesas</h2>${selo(oc.length + (oc.length === 1 ? ' ocupada' : ' ocupadas'), oc.length ? 'w' : '')}${selo(E.mesas.length - oc.length + ' livres', 'o')}<span class="sub">${oc.length ? R(sum(oc, c => c.falta)) + ' a receber' : 'Toque em uma mesa para abrir a conta'}</span></div>${mapa('ir')}</div>`; },
  estoque() {
    const T = E.prods.filter(p => p.saldo != null && p.ativo), z = T.filter(p => p.saldo <= 0).length, f = T.filter(p => p.saldo > 0 && p.saldo <= p.min).length;
    return `<div class="pag"><h2>Estoque</h2><div class="kp"><div>Produtos controlados<b>${T.length}</b></div><div>Precisam de reposição<b>${f}</b></div><div>Sem estoque<b class="${z ? 'bad' : ''}">${z}</b></div></div><section class="cx"><div class="row sp" style="margin-bottom:16px"><p class="sub">Combos baixam o que vai dentro deles.</p>${campoBusca('bestoque', ui.be || '', 'Buscar no estoque')}</div><div id="lestoque">${tabEstoque()}</div></section></div>`;
  },
  dono: () => `<div class="subs">${[['resumo', 'Resumo'], ['vendas', 'Vendas'], ['produtos', 'Produtos'], ['equipe', 'Equipe'], ['ajustes', 'Ajustes']].map(([v, n]) => btn('sub', v, ic(v, 18) + n, '', `aria-pressed="${ui.sub === v}"`)).join('')}</div><div class="pag">${gestao[ui.sub]()}</div>`,
};
function tabEstoque() {
  const b = (ui.be || '').toLowerCase(), L = E.prods.filter(p => p.saldo != null && p.ativo && p.nome.toLowerCase().includes(b)).sort((a, c) => (a.saldo - a.min) - (c.saldo - c.min));
  return L.length ? `<table><thead><tr><th>Produto</th><th class="d">Tem</th><th class="d esc">Mínimo</th><th class="esc">Nível</th><th>Situação</th><th></th></tr></thead><tbody>${L.map(p => { const w = p.saldo <= p.min; return `<tr><td><div class="pd"><span class="fig">${fig(p)}</span><b>${esc(p.nome)}</b></div></td><td class="d"><b>${p.saldo}</b></td><td class="d esc">${p.min}</td><td class="esc"><div class="nv ${w ? 'w' : ''}"><i style="width:${Math.max(0, Math.min(100, p.saldo / Math.max(1, p.min * 4) * 100))}%"></i></div></td><td>${p.saldo <= 0 ? selo('Sem estoque', 'b') : w ? selo('Repor', 'w') : selo('Em dia', 'o')}</td><td>${btn('mov', p.id, 'Lançar', '', `aria-label="Lançar ${esc(p.nome)}"`)}</td></tr>`; }).join('')}</tbody></table>` : '<p class="sub">Nenhum produto encontrado.</p>';
}
function tabProdutos() {
  const b = (ui.bp || '').toLowerCase(), L = E.prods.filter(p => p.nome.toLowerCase().includes(b));
  return L.length ? `<table><thead><tr><th>Produto</th><th class="esc">Categoria</th><th class="d">Preço</th><th class="d esc">Custo</th><th class="d">Margem</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td><div class="pd"><span class="fig">${fig(x)}</span><span><b>${esc(x.nome)}</b>${x.x ? ' ' + selo('Combo') : ''}${x.ativo ? '' : ' ' + selo('Desativado', 'b')}</span></div></td><td class="esc sub">${esc(E.cats.find(c => c.id === x.cat)?.nome)}</td><td class="d"><b>${R(x.preco)}</b></td><td class="d esc">${R(x.custo)}</td><td class="d">${x.custo ? Math.round((x.preco - x.custo) / x.preco * 100) + '%' : '—'}</td><td>${btn('edita', x.id, 'Editar', '', `aria-label="Editar ${esc(x.nome)}"`)}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum produto encontrado.</p>';
}
const noites = () => P.dias.length ? `<label class="row nw" style="width:min(340px,100%)">Noite<select id="nt" style="margin:0">${P.dias.map(x => `<option value="${x}" ${x === P.dia ? 'selected' : ''}>${diaBr(x)}</option>`).join('')}</select></label>` : '';
const semCaixa = '<section class="cx"><h3>Ainda não há números</h3><p class="sub">Eles aparecem depois que o caixa for aberto pela primeira vez.</p></section>';
const gestao = {
  resumo() {
    const p = P; if (!p.dias.length) return semCaixa;
    const fv = Object.values(p.formas), entrou = sum(fv, x => x), saiu = sum(p.movs.filter(m => m.tipo !== 'suprimento'), m => m.valor), pagas = p.vendas.filter(v => v.status === 'paga'), top = p.produtos.filter(x => x.q > 0).slice(0, 6), low = p.produtos.filter(x => x.ativo).slice(-6).reverse(), mx = Math.max(1, ...fv), mq = top[0]?.q || 1;
    const d = p.anterior ? Math.round((entrou - p.anterior.v) / p.anterior.v * 100) : null, hs = {}; pagas.forEach(v => { const h = new Date(v.hora.replace(' ', 'T')).getHours(); hs[h] = (hs[h] || 0) + v.total; });
    const od = h => (h + 18) % 24, ks = Object.keys(hs).map(Number).sort((a, b) => od(a) - od(b)), H = ks.length ? Array.from({ length: Math.max(1, od(ks.at(-1)) - od(ks[0]) + 1) }, (_, i) => (ks[0] + i) % 24) : [], mh = Math.max(1, ...Object.values(hs)), TM = { suprimento: 'Entrou troco', sangria: 'Retirada', despesa: 'Despesa' };
    return `<div class="row sp"><h2>Resumo da noite</h2>${noites()}</div>
<div class="kp"><div>Entrou em vendas<b class="n">${R(entrou)}</b>${d == null ? '' : `<span class="sel ${d < 0 ? 'b' : 'o'}">${ic(d < 0 ? 'desce' : 'sobe', 14)}${Math.abs(d)}% ${d < 0 ? 'menos' : 'mais'} que a noite anterior</span>`}</div><div>Lucro bruto dos produtos<b class="n">${R(sum(p.produtos, x => x.lucro))}</b></div><div>Vendas<b class="n">${pagas.length}</b>${pagas.length ? 'Média de ' + R(Math.round(sum(pagas, v => v.total) / pagas.length)) : ''}</div><div>Saiu da gaveta<b class="n">${R(saiu)}</b></div></div>
<section class="cx"><h3>Vendas por hora</h3>${H.length ? `<div class="hor" style="padding-top:22px;max-width:${H.length * 110}px">${H.map(h => `<div><div style="display:flex;align-items:flex-end"><span style="height:${(hs[h] || 0) / mh * 100}%;width:100%">${hs[h] ? `<em>${Math.round(hs[h] / 100).toLocaleString('pt-BR')}</em>` : ''}</span></div>${h}h</div>`).join('')}</div><p class="sub" style="margin-top:8px">Valores em reais.</p>` : '<p class="sub">Nenhuma venda ainda.</p>'}</section>
<div class="duas"><section class="cx"><h3>Como pagaram</h3>${Object.entries(F).map(([k, n]) => barra(n, R(p.formas[k] || 0), (p.formas[k] || 0) / mx * 100)).join('')}</section>
<section class="cx"><h3>Mais vendidos</h3>${lista(top, x => barra(esc(x.nome), x.q, x.q / mq * 100, 'y'), 'Nenhuma venda ainda.')}${p.unidades.length ? `<p class="sub" style="margin-top:14px">Unidades que saíram, contando os combos: ${p.unidades.map(x => `${esc(x.nome)} ${x.q}`).join(', ')}.</p>` : ''}</section>
<section class="cx"><h3>Menos vendidos</h3>${lista(low, x => `<div class="row sp nw br"><span>${esc(x.nome)}</span><b class="n">${x.q}</b></div>`, 'Nenhum produto.')}</section>
<section class="cx"><h3>Gaveta</h3>${p.turnos.map(c => `<div class="br g" style="gap:6px"><div class="row sp nw"><span>${esc(c.abriu)} abriu às ${hm(c.aberto)}</span><span class="n">${R(c.fundo)}</span></div><div class="row sp nw"><span>Deve ter na gaveta</span><b class="n">${R(c.esperado)}</b></div>${c.fechado ? `<div class="row sp nw"><span>${esc(c.fechou)} contou às ${hm(c.fechado)}</span><b class="n">${R(c.contado)}</b></div><div>${c.diferenca ? selo((c.diferenca < 0 ? 'Faltaram ' : 'Sobraram ') + R(Math.abs(c.diferenca)), c.diferenca < 0 ? 'b' : 'w') : selo('Bateu certinho', 'o')}</div>` : `<div>${selo('Caixa aberto', 'o')}</div>`}</div>`).join('')}${p.movs.map(m => `<div class="row sp nw br"><span>${TM[m.tipo]}: ${esc(m.motivo)}<br><span class="sub">${esc(m.quem)}</span></span><b class="n">${m.tipo === 'suprimento' ? '+' : '−'}${R(m.valor)}</b></div>`).join('')}</section></div>`;
  },
  vendas() {
    const p = P; if (!p.dias.length) return semCaixa; const L = p.vendas.slice(0, ui.todas ? 9999 : 40);
    return `<div class="row sp"><h2>Vendas da noite</h2>${noites()}</div><section class="cx">${L.length ? `<table><thead><tr><th>Hora</th><th>Onde</th><th>Itens</th><th class="d">Total</th><th></th></tr></thead><tbody>${L.map(v => `<tr class="${v.status === 'cancelada' ? 'ris' : ''}"><td>${hm(v.hora)}</td><td>${v.mesa ? 'Mesa ' + v.mesa : 'Balcão'}</td><td class="sub">${esc(v.itens)}${v.status === 'cancelada' ? '<br>Motivo: ' + esc(v.motivo) : ''}</td><td class="d"><b class="n">${R(v.total)}</b></td><td>${v.status === 'cancelada' ? selo('Cancelada', 'b') : E.turno ? btn('cancelar', v.id, 'Cancelar', 'bad') : ''}</td></tr>`).join('')}</tbody></table>${p.vendas.length > L.length ? `<div style="margin-top:14px">${btn('todas', '', `Ver todas as ${p.vendas.length}`)}</div>` : ''}` : '<p class="sub">Nenhuma venda ainda.</p>'}</section>
<section class="cx"><h3>Itens cancelados</h3>${p.cancelados.length ? `<table><thead><tr><th>Hora</th><th>Produto</th><th>Onde</th><th>Motivo</th><th>Quem</th></tr></thead><tbody>${p.cancelados.map(c => `<tr><td>${hm(c.hora)}</td><td><b>${esc(c.nome)}</b></td><td>${c.mesa ? 'Mesa ' + c.mesa : 'Balcão'}</td><td class="sub">${esc(c.motivo)}</td><td>${esc(c.quem)}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum cancelamento.</p>'}</section>`;
  },
  produtos: () => `<div class="row sp"><h2>Produtos e preços</h2>${btn('edita', 'novo', ic('mais', 18) + 'Novo produto', 'go')}</div><section class="cx"><div style="margin-bottom:16px">${campoBusca('bprod', ui.bp || '', 'Buscar produto')}</div><div id="lprod">${tabProdutos()}</div></section>`,
  equipe: () => `<div class="row sp"><h2>Quem usa o caixa</h2>${btn('pessoaed', 'novo', ic('mais', 18) + 'Nova pessoa', 'go')}</div><section class="cx"><table><thead><tr><th>Nome</th><th>Acesso</th><th></th></tr></thead><tbody>${U.map(u => `<tr><td><div class="pd">${ini(u.nome)}<b>${esc(u.nome)}</b></div></td><td>${u.ativo ? u.perfil === 'admin' ? selo('Dono') : selo('Operador', 'o') : selo('Sem acesso', 'b')}</td><td>${btn('pessoaed', u.id, 'Editar', '', `aria-label="Editar ${esc(u.nome)}"`)}</td></tr>`).join('')}</tbody></table></section>`,
  ajustes: () => `<h2>Ajustes</h2><form id="f-cara" class="cx g"><h3>Cara do bar</h3><div class="duas"><label>Nome do bar<input id="c-bar" maxlength="40" required value="${esc(E.bar)}"></label><label>Cor do bar<select id="c-cor">${[['#ffc629', 'Amarelo'], ['#ff8f5a', 'Laranja'], ['#8fd0ff', 'Azul'], ['#a9dca0', 'Verde'], ['#f5a3b5', 'Rosa'], ['#e4e1d8', 'Cinza']].map(([c, n]) => `<option value="${c}" ${E.cor === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Aparência<select id="c-tema">${[['auto', 'Igual ao Windows'], ['claro', 'Clara'], ['escuro', 'Escura, boa para a noite']].map(([c, n]) => `<option value="${c}" ${E.tema === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Produtos por linha<select id="c-col">${[[3, '3, gigantes'], [4, '4, grandes'], [5, '5, médios'], [6, '6, menores']].map(([c, n]) => `<option value="${c}" ${E.colunas === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Quantas mesas<input id="c-mesas" type="number" min="0" max="200" required value="${E.mesas.length}"></label><label>Taxa de serviço (%)<input id="c-taxa" type="number" min="0" max="30" required value="${E.taxa}"></label></div><div><button class="go">Salvar</button></div></form>
<section class="cx"><h3>Painel no celular</h3><p class="sub">${E.celular ? 'Ligado. Quem tiver o QR code e o PIN do dono vê as vendas pelo Wi-Fi do bar.' : 'Veja as vendas da noite no seu celular, pelo Wi-Fi do bar. O painel só mostra, não altera nada.'}</p><div class="row" style="margin-top:14px">${E.celular ? btn('celular', 'ver', ic('pix', 18) + 'Mostrar QR code', 'go') + btn('celular', 'desligar', 'Desligar') : btn('celular', 'ligar', ic('pix', 18) + 'Ligar painel', 'go')}</div></section>
<form id="f-lic" class="cx g"><div class="row sp"><h3>Licença</h3>${{ vitalicia: selo('Para sempre', 'o'), ativa: selo('Ativa', 'o'), teste: selo('Período de teste', 'w'), vencida: selo('Vencida', 'b'), bloqueada: selo('Vendas paradas', 'b') }[E.licenca.fase]}</div><p class="sub">${textoLic(E.licenca)}</p>
<div class="row"><span>Código deste caixa: <b style="user-select:text;font-size:18px">${esc(E.licenca.codigo)}</b></span>${btn('copiacod', '', 'Copiar código')}</div><label>Recebeu uma licença? Cole o texto aqui<input id="l-t" autocomplete="off" spellcheck="false" maxlength="2000" required></label><div class="row">${btn('cola', '', 'Colar')}<button class="go">Ativar</button>${btn('buscalic', '', 'Buscar na internet')}</div></form>
<section class="cx"><h3>Cópia de segurança</h3><p class="sub">O programa guarda uma cópia por dia e outra a cada fechamento, neste computador. Salve também em um pendrive.</p><div class="row" style="margin-top:14px">${btn('copiar', '', ic('copia', 18) + 'Salvar cópia em outro lugar', 'go')}${btn('restaurar', '', ic('volta', 18) + 'Restaurar uma cópia')}${btn('planilha', '', ic('vendas', 18) + 'Vendas em planilha')}</div></section>
<section class="cx"><h3>Atualizações</h3><p class="sub">${E.atualizacao?.tipo === 'pronta' ? `A versão ${esc(E.atualizacao.versao)} já foi baixada e entra em uso na próxima vez que o programa abrir.` : E.atualizacao?.tipo === 'instalador' ? `A versão ${esc(E.atualizacao.versao)} precisa do instalador completo.` : 'Com internet, o programa procura sozinho. Suas vendas e produtos não mudam.'} Você usa a versão ${esc(E.versao)}.</p><div class="row" style="margin-top:14px">${E.atualizacao?.tipo === 'pronta' ? btn('novidade', '', 'Ver atualização', 'go') : btn('procura', '', 'Procurar agora', 'go')}${btn('pendrive', '', 'Atualizar por um arquivo')}</div></section>
<section class="cx"><h3>Recomeçar</h3><p class="sub">Para depois dos testes. O histórico atual vai para as cópias de segurança.</p><div class="row" style="margin-top:14px">${btn('recomeca', 1, 'Zerar vendas e manter produtos')}${btn('recomeca', 0, 'Apagar também os produtos', 'bad')}</div></section>`,
};
const diaN = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR'), emDias = n => n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
function textoLic(l) {
  const o = l.teste ? 'O período de teste' : 'A licença';
  return l.fase === 'vitalicia' ? 'Licença para sempre.' : l.fase === 'bloqueada' ? `${o} venceu em ${diaN(l.ate)}. Novas vendas estão paradas.` : l.fase === 'vencida' ? `${o} venceu em ${diaN(l.ate)}. As vendas param depois de ${diaN(l.para)}.` : `${o} vence ${l.dias <= 31 ? emDias(l.dias) + ', em ' : 'em '}${diaN(l.ate)}.`;
}
const MENU = [['vender', 'Vender', 'F1'], ['mesas', 'Mesas', 'F2'], ['estoque', 'Estoque', 'F3'], ['dono', 'Gestão', 'F4']];
const menu = () => MENU.filter(m => m[0] !== 'dono' || dono());
function desenha() {
  const a = document.activeElement, f = a?.dataset?.a && !$('dlg').open && `[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v)}"]`, sc = ['.cat', '.itens'].map(q => document.querySelector(q)?.scrollTop || 0), ms = $('tela').scrollTop, raiz = document.documentElement;
  raiz.style.setProperty('--bar', E.cor); raiz.dataset.tema = E.tema; document.title = E.bar + ' - Caixa'; if (ui.v === 'dono' && !dono()) ui.v = 'vender'; if (ui.mesa && !E.mesas?.some(m => m.id === ui.mesa)) ui.mesa = null;
  const dentro = E.usuario && (E.turno || ui.v === 'dono');
  raiz.style.setProperty('--cols', E.colunas || 4);
  $('lado').innerHTML = E.usuario ? `<div class="marca" title="${esc(E.bar)}"><i>${esc([...E.bar][0]?.toUpperCase())}</i><span>${esc(E.bar)}</span></div><nav aria-label="Telas">${menu().map(([v, n, k]) => btn('tela', v, ic(v, 34) + n, '', `title="Atalho ${k}" ` + (ui.v === v ? 'aria-current="page"' : ''))).join('')}</nav><div class="quem">${dono() && E.atualizacao?.tipo === 'pronta' ? btn('novidade', '', ic('entrada', 24) + 'Atualização pronta', 'nova') : ''}${E.turno ? btn('menucaixa', '', ic('caixa', 24) + 'Caixa', '', `title="Aberto às ${hm(E.turno.aberto_em + 'Z')} por ${esc(E.turno.quem)}"`) : ''}${btn('sair', '', ic('sair', 24) + 'Sair')}<div class="eu">${esc(E.usuario.nome)}<b data-hora>${relogio()}</b></div></div>` : '';
  const velho = E.turno && E.turno.data_movimento !== E.noite, avs = [velho ? `O caixa de ${diaBr(E.turno.data_movimento)} continua aberto. Feche e abra um novo, para as vendas entrarem no dia certo.` : '', E.licenca?.avisa ? textoLic(E.licenca) + (dono() ? ' Renove em Gestão, Ajustes.' : ' Avise o dono.') : ''].filter(Boolean);
  $('aviso').hidden = !avs.length; $('aviso').textContent = avs.join(' '); $('aviso').className = !velho && E.licenca?.avisa && E.licenca.dias >= 0 ? 'leve' : '';
  $('tela').innerHTML = !E.instalado ? porta.instalar() : !E.usuario ? porta.entrar() : dentro ? telas[ui.v]() : porta.caixa();
  ['.cat', '.itens'].forEach((q, i) => { const x = document.querySelector(q); if (x) x.scrollTop = sc[i]; }); $('tela').scrollTop = ms;
  if (f) document.querySelector(f)?.focus({ preventScroll: true }); else if (!$('dlg').open) $('tela').querySelector('[autofocus]')?.focus();
}

/* ---------- pagamento ---------- */
function cobrar() {
  const o = conta(); abre(`<div class="g">${topo('Cobrar: ' + lug(ui.mesa), 'Voltar')}<div class="val"><span class="sub">Falta receber</span><div class="big n">${R(o.falta)}</div></div>
${o.pags.map(p => `<div class="row sp"><span>Recebido em ${F[p.forma]}</span><b class="n">${R(p.valor)}</b></div>`).join('')}${o.pago ? btn('estorna', o.id, 'Recebi errado, desfazer') : E.taxa ? `<label class="row nw"><input type="checkbox" id="srv" ${o.servico ? 'checked' : ''}>Incluir ${E.taxa}% de serviço</label>` : ''}
<div class="f2 formas">${Object.entries(F).map(([k, n]) => btn('forma', k, ic(k, 34) + n)).join('')}</div><label>Vai dividir? Mude o valor e toque na forma<input id="val" inputmode="decimal" value="${V(o.falta)}"></label>${erro}</div>`);
}
function dinheiro(v) { const ns = [...new Set([v, ...[500, 1000, 2000, 5000, 10000].map(n => Math.ceil(v / n) * n)])].slice(0, 6); abre(`<div class="g">${topo('Dinheiro', 'Voltar')}<div class="val"><span class="sub">Receber</span><div class="big n">${R(v)}</div></div><b>Quanto o cliente entregou?</b><div class="f2">${ns.map(n => btn('nota', v + '|' + n, n === v ? 'Valor certo' : R(n), n === v ? 'go' : '')).join('')}</div><label>Outro valor<input id="outro" inputmode="decimal" placeholder="0,00"></label>${erro}${btn('nota', v + '|o', 'Confirmar outro valor')}</div>`); }
async function recebe(f, v, g) {
  const o = conta(), r = await pede('pagar', o.id, f, v, g ?? null, o.pago); if (!r.falta) { ui.mesa = null; ui.ab = false; } await atualiza();
  if (r.falta) { cobrar(); if (r.troco) avisa('Troco: ' + R(r.troco)); return; }
  abre(`<div class="g fim">${ic('ok', 52)}<h2 id="dt">Venda concluída</h2>${r.troco ? `<div><span class="sub">Devolva de troco</span><div class="big n">${R(r.troco)}</div></div>` : `<p>${f === 'pix' ? 'Confira se o Pix caiu na conta do bar.' : 'Tudo certo, sem troco.'}</p>`}${btn('x', '', 'Próxima venda', 'go cobrar', 'autofocus')}</div>`);
}

/* ---------- painel no celular ---------- */
function mostraQr(i) {
  const L = ui.links || [], l = L[i]; if (!l) return abre(`<div class="g">${topo('Painel no celular')}<p>Este computador não está em nenhuma rede. Conecte no Wi-Fi ou no cabo do bar e tente de novo.</p></div>`);
  const q = qrcode(0, 'M'); q.addData(l.url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  abre(`<div class="g">${topo('Painel no celular')}<div style="background:#fff;border-radius:14px;padding:6px;justify-self:center;border:1px solid var(--line)"><svg id="qr" viewBox="0 0 ${n + 8} ${n + 8}" width="300" height="300" shape-rendering="crispEdges" role="img" aria-label="QR code do painel" style="display:block"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}h-${n + 8}z"/><path fill="#000" d="${d}"/></svg></div>
<ol style="margin:0;padding-left:22px;display:grid;gap:6px"><li>Ligue o celular no mesmo Wi-Fi do bar.</li><li>Abra a câmera e aponte para o código.</li><li>Digite o PIN do dono.</li></ol>
<p class="sub">Se o Windows perguntar sobre a rede, clique em Permitir. Não mostre este código para clientes.</p>${L.length > 1 ? `<div class="row"><span class="sub">Não abriu? Tente outra rede:</span>${L.map((x, j) => btn('rede', j, esc(x.nome), j === i ? 'go' : '')).join('')}</div>` : ''}${btn('celular', 'trocar', 'Perdi o celular: trocar o QR code')}</div>`);
}

/* ---------- cadastro ---------- */
function edita() {
  const p = ed, simples = E.prods.filter(y => !y.x && y.ativo && y.id !== p.id);
  abre(`<form id="f-prod">${topo(p.id ? 'Editar produto' : 'Novo produto', 'Cancelar')}<div class="row" style="flex-wrap:nowrap"><span class="fig" id="prev" style="width:120px;height:100px;background:var(--tile);border-radius:8px;overflow:hidden;flex:none">${fig(p)}</span><label>Foto do produto<input id="foto" type="file" accept="image/jpeg,image/png,image/webp"></label></div>
<label>Nome<input id="pn" required maxlength="40" value="${esc(p.nome)}"></label>${p.id ? '' : `<label>O que é<select id="pt"><option value="p">Produto</option><option value="c" ${p.x ? 'selected' : ''}>Combo, com vários produtos dentro</option></select></label>`}
<div class="f2"><label>Preço<input id="pp" inputmode="decimal" required value="${p.precoT ?? (p.preco ? V(p.preco) : '')}"></label>${p.x ? `<div><b style="font-size:15px">Custo do combo</b><p class="n" style="margin:14px 0 0">${R(sum(p.x, ([i, q]) => (prod(i)?.custo || 0) * q))}</p></div>` : `<label>Custo<input id="pk" inputmode="decimal" value="${p.custoT ?? V(p.custo || 0)}"></label>`}</div>
<label>Categoria<input id="pc" list="cats" required maxlength="24" value="${esc(p.categoria)}"><datalist id="cats">${E.cats.map(c => `<option value="${esc(c.nome)}">`).join('')}</datalist></label>
${p.x ? `<div><b style="font-size:15px">O que vai dentro</b>${p.x.map(([i, q], j) => `<div class="row sp"><span>${q} × ${esc(prod(i)?.nome)}</span>${btn('tiracomp', j, 'Tirar')}</div>`).join('')}<div class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="cq" type="number" min="1" value="1" aria-label="Quantidade" style="width:80px"><select id="ci" aria-label="Produto">${simples.map(y => `<option value="${y.id}">${esc(y.nome)}</option>`).join('')}</select>${btn('poecomp', '', 'Incluir')}</div></div>`
    : `<div class="f2">${p.id ? `<div><b style="font-size:15px">Estoque atual</b><p style="margin:14px 0 0">${p.saldo == null ? 'Não controla' : p.saldo + ' unidades'}</p></div>` : `<label>Estoque atual<input id="pe" type="number" min="0" placeholder="Vazio: não controla" value="${p.estT ?? ''}"></label>`}<label>Avisar abaixo de<input id="pm" type="number" min="0" value="${p.min || 0}"></label></div>`}
${p.id ? `<label class="row nw"><input type="checkbox" id="po" ${p.ativo ? 'checked' : ''}>Aparece na tela de venda</label>` : ''}${erro}${go('Salvar')}</form>`, true);
}
function le() { ed.nome = $('pn').value; ed.precoT = $('pp').value; ed.categoria = $('pc').value; if ($('pk')) ed.custoT = $('pk').value; if ($('pm')) ed.min = Math.trunc(+$('pm').value || 0); if ($('pe')) ed.estT = $('pe').value; if ($('po')) ed.ativo = $('po').checked; }
const motivos = ['Lançado errado', 'Cliente desistiu', 'Produto com problema'];
const falha = (m, i = 'fe') => { $(i).textContent = m; };
const confirma = (t, m, a, v, b) => abre(`<div class="g">${topo(t, 'Voltar')}<p style="margin:0">${m}</p>${erro}${btn(a, v, b, 'go cobrar')}</div>`);

/* ---------- ações dos botões ---------- */
const act = {
  x: fecha, async tela(v) { ui.v = v; ui.ab = false; await atualiza(); $('tela').scrollTop = 0; },
  cat(v) { ui.cat = +v; ui.bu = ''; desenha(); }, verconta() { ui.ab = true; desenha(); }, fechaconta() { ui.ab = false; desenha(); }, todas() { ui.todas = true; desenha(); }, sub(v) { ui.sub = v; desenha(); $('tela').scrollTop = 0; },
  pessoa(v) { ent = { id: v || null, pin: '' }; desenha(); }, tecla(v) { ent.pin = v === 'apaga' ? ent.pin.slice(0, -1) : (ent.pin + v).slice(0, 6); desenha(); },
  async entrar() { const pin = ent.pin; ent.pin = ''; try { await pede('entrar', +ent.id, pin); ent.id = null; ui = { v: 'vender', cat: null, bu: '', mesa: null, ab: false, dia: null, sub: 'resumo' }; await atualiza(); } catch (e) { desenha(); throw e; } },
  async sair() { await pede('sair'); ent = { id: null, pin: '' }; ui.v = 'vender'; await atualiza(); },
  esqueci() { abre(`<form id="f-rec">${topo('Novo PIN do dono', 'Cancelar')}<p style="margin:0">Use o código de recuperação que apareceu quando o programa foi configurado.</p><label>Código<input id="r-cod" required maxlength="20" autocomplete="off"></label><label>Novo PIN<input id="r-pin" type="password" inputmode="numeric" required maxlength="6" autocomplete="off"></label>${erro}${go('Trocar PIN')}</form>`); },
  async add(v) { await pede('adicionar', conta().id, ui.mesa, +v); await atualiza(); },
  async menos(i) { const o = conta(), x = o.itens[i]; if (!x) return; if (!ui.mesa) { await pede('tirar', o.id, x.prod, x.preco); return atualiza(); } ui.tira = x; abre(`<div class="g">${topo('Tirar 1 ' + esc(x.nome), 'Voltar')}<b>Qual foi o motivo?</b>${motivos.map((m, j) => btn('motivo', j, m)).join('')}<p class="sub" style="margin:0">O dono vê os cancelamentos no painel.</p>${erro}</div>`); },
  async motivo(j) { await pede('tirar', conta().id, ui.tira.prod, ui.tira.preco, motivos[j]); fecha(); await atualiza(); },
  async limpar(v) { confirma('Limpar o balcão?', 'Todos os itens desta conta serão tirados.', 'limpa', v, 'Limpar'); }, async limpa(v) { await pede('limpar', +v); fecha(); await atualiza(); },
  async ir(v) { ui.mesa = v ? +v : null; ui.v = 'vender'; ui.ab = !!conta().id && !!v; await atualiza(); },
  guardar() { abre(`<div class="g">${topo('Qual mesa?')}${mapa('mesa')}${erro}</div>`, true); }, async mesa(v) { await pede('colocarNaMesa', conta().id, +v); ui.mesa = null; ui.ab = false; fecha(); await atualiza(); avisa('Conta na ' + lug(+v) + '.'); },
  cobrar, async estorna(v) { await pede('estornar', +v); await atualiza(); cobrar(); },
  async forma(f) { const v = C($('val').value), m = conta().falta; if (!(v >= (m ? 1 : 0) && v <= m)) return falha(`Digite um valor entre R$ 0,01 e ${R(m)}.`); if (f === 'dinheiro' && v) dinheiro(v); else await recebe(f, v); },
  async nota(s) { let [v, g] = s.split('|'); v = +v; g = g === 'o' ? C($('outro').value) : +g; if (!(g >= v)) return falha(`Digite um valor de pelo menos ${R(v)}.`); await recebe('dinheiro', v, g); },
  menucaixa() { abre(`<div class="g">${topo('Caixa')}<p style="margin:0">Aberto por ${esc(E.turno.quem)} às ${hm(E.turno.aberto_em + 'Z')}.</p>${btn('movcaixa', '', 'Entrou ou saiu dinheiro da gaveta')}${btn('fecharcaixa', '', 'Fechar o caixa', 'go')}</div>`); },
  movcaixa() { abre(`<form id="f-mov">${topo('Dinheiro da gaveta', 'Cancelar')}<label>O que aconteceu?<select id="g-t"><option value="despesa">Paguei uma despesa</option><option value="sangria">Retirei dinheiro</option><option value="suprimento">Coloquei mais troco</option></select></label><label>Valor<input id="g-v" inputmode="decimal" required placeholder="0,00"></label><label>Para quê?<input id="g-m" required maxlength="60" placeholder="Gelo"></label>${erro}${go('Salvar')}</form>`); },
  fecharcaixa() { const n = E.contas.length; abre(`<form id="f-fechar">${topo('Fechar o caixa', 'Cancelar')}${n ? `<b class="bad">Ainda há ${n} ${n > 1 ? 'contas abertas' : 'conta aberta'}. Dá para fechar assim mesmo, e elas continuam abertas para o próximo caixa.</b>` : ''}<label>Conte o dinheiro da gaveta<input id="z-v" inputmode="decimal" required placeholder="0,00"></label><p class="sub" style="margin:0">Depois de fechado, não dá para alterar.</p>${erro}${go('Fechar caixa')}</form>`); },
  mov(i) { const p = prod(i); abre(`<form id="f-est" data-i="${p.id}">${topo(esc(p.nome), 'Cancelar')}<p style="margin:0">Hoje tem <b>${p.saldo}</b> unidades.</p>${dono() ? '<label>O que aconteceu?<select id="e-t"><option value="compra">Chegou mercadoria</option><option value="perda">Quebrou ou venceu</option><option value="contagem">Contei e o certo é</option></select></label>' : '<b>Chegou mercadoria</b>'}<label>Quantidade<input id="e-q" type="number" min="0" step="1" required></label>${dono() ? '<label id="e-cl">Custo de cada unidade, se mudou<input id="e-c" inputmode="decimal" placeholder="Opcional"></label>' : ''}${erro}${go('Salvar')}</form>`); },
  cancelar(v) { const x = P.vendas.find(y => y.id == v); abre(`<form id="f-canc" data-i="${x.id}">${topo('Cancelar venda', 'Voltar')}<p style="margin:0">${esc(x.itens)}, total ${R(x.total)}. Os produtos voltam ao estoque e o valor sai do caixa aberto. Se foi Pix ou cartão, devolva também pela maquininha ou pelo banco.</p><label>Motivo<input id="v-m" required maxlength="60"></label>${erro}${go('Cancelar venda')}</form>`); },
  edita(v) { const p = v === 'novo' ? null : prod(v); ed = p ? { ...structuredClone(p), categoria: E.cats.find(c => c.id === p.cat)?.nome } : { nome: '', categoria: E.cats[0]?.nome || '', img: 'desenho:outro', custo: 0, min: 0, x: null }; edita(); },
  tiracomp(j) { le(); ed.x.splice(j, 1); edita(); }, poecomp() { le(); const i = +$('ci').value, q = Math.max(1, Math.trunc(+$('cq').value || 1)), y = ed.x.find(z => z[0] === i); if (!i) return; if (y) y[1] += q; else ed.x.push([i, q]); edita(); },
  pessoaed(v) { const u = v === 'novo' ? { nome: '', perfil: 'operador', ativo: 1 } : U.find(x => x.id == v), eu = u.id === E.usuario.id; abre(`<form id="f-pessoa" data-i="${u.id || ''}">${topo(u.id ? 'Editar pessoa' : 'Nova pessoa', 'Cancelar')}<label>Nome<input id="u-n" required maxlength="30" value="${esc(u.nome)}"></label><label>Acesso<select id="u-p" ${eu ? 'disabled' : ''}><option value="operador">Operador: vende e fecha o caixa</option><option value="admin" ${u.perfil === 'admin' ? 'selected' : ''}>Dono: vê e muda tudo</option></select></label><label>${u.id ? 'Novo PIN, se quiser trocar' : 'PIN de 4 a 6 números'}<input id="u-k" type="password" inputmode="numeric" maxlength="6" autocomplete="off" ${u.id ? '' : 'required'}></label>${u.id && !eu ? `<label class="row nw"><input type="checkbox" id="u-a" ${u.ativo ? 'checked' : ''}>Pode entrar no caixa</label>` : ''}${erro}${go('Salvar')}</form>`); },
  async celular(v) {
    const s = await pede('celular', v); await atualiza(); if (v === 'desligar') return avisa('Painel desligado.'); if (v === 'trocar') avisa('QR code trocado. O antigo parou de funcionar.'); ui.links = s.links; mostraQr(0);
  },
  rede(i) { mostraQr(+i); },
  async copiacod() { await pede('copiarCodigo'); avisa('Código copiado.'); }, async cola() { $('l-t').value = (await pede('colar')).trim(); $('l-t').focus(); },
  async buscalic() { const a = E.licenca, l = await pede('buscarLicenca'); await atualiza(); avisa(l.fase === a.fase && l.ate === a.ate ? 'Não há licença nova para este caixa.' : 'Licença atualizada. ' + textoLic(l)); },
  async planilha() { const p = await pede('planilha'); if (p) avisa('Planilha salva em ' + p); },
  async procura() { const r = await pede('procurarAtualizacao'); await atualiza(); if (r.tipo === 'nada') avisa('Você já usa a versão mais nova.'); else if (r.tipo === 'pronta') act.novidade(); },
  async pendrive() { if (await pede('atualizarPorArquivo')) { await atualiza(); act.novidade(); } },
  novidade() { const a = E.atualizacao; abre(`<div class="g">${topo('Versão ' + esc(a.versao), 'Depois')}<p style="white-space:pre-line">${esc(a.notas || 'Melhorias no programa.')}</p><p class="sub">O programa fecha e abre de novo em alguns segundos. As contas abertas continuam como estão.</p>${erro}${btn('reinicia', '', 'Atualizar agora', 'go cobrar')}</div>`); },
  async reinicia() { await pede('reiniciar'); },
  async copiar() { const d = await pede('copiarPara'); if (d) avisa('Cópia salva em ' + d); },
  restaurar() { confirma('Restaurar uma cópia?', 'Os dados de agora serão trocados pelos da cópia. Antes disso, o programa guarda uma cópia dos dados de agora.', 'restaura', '', 'Escolher a cópia'); },
  async restaura() { if (await pede('restaurar')) { fecha(); ui.v = 'vender'; await atualiza(); avisa('Cópia restaurada. Entre de novo.'); } },
  recomeca(v) { confirma(v === '1' ? 'Zerar as vendas?' : 'Apagar vendas e produtos?', v === '1' ? 'Produtos, fotos, estoque atual e pessoas continuam. O histórico de vendas começa do zero.' : 'Vendas, produtos e estoque começam do zero. As pessoas e o nome do bar continuam.', 'recomecaja', v, 'Recomeçar'); },
  async recomecaja(v) { await pede('recomecar', v === '1'); fecha(); ui.dia = null; await atualiza(); avisa('Pronto, tudo zerado.'); },
};
/* ---------- formulários ---------- */
const forms = {
  async 'f-instalar'() { if ($('i-pin').value !== $('i-pin2').value) return falha('Os dois PINs não são iguais.', 'fi'); const r = await pede('instalar', { bar: $('i-bar').value, nome: $('i-nome').value, pin: $('i-pin').value, exemplos: $('i-ex').checked }); await atualiza(); abre(`<div class="g"><h2 id="dt">Anote este código</h2><p style="margin:0">Ele é o único jeito de criar outro PIN se você esquecer o seu. Tire uma foto ou escreva em um papel. Ele não aparece de novo.</p><div class="cod">${esc(r.codigo)}</div>${btn('x', '', 'Já anotei', 'go cobrar')}</div>`); },
  async 'f-rec'() { await pede('recuperarPin', $('r-cod').value, $('r-pin').value); fecha(); avisa('PIN trocado. Agora entre com ele.'); },
  async 'f-abrir'() { const t = $('a-fundo').value.trim(), v = t ? C(t) : 0; if (isNaN(v)) return falha('Digite um valor, como 100,00.', 'fi'); await pede('abrirCaixa', v); await atualiza(); },
  async 'f-mov'() { const v = C($('g-v').value); if (!(v > 0)) return falha('Digite um valor, como 15,00.'); await pede('movimentoCaixa', $('g-t').value, v, $('g-m').value); fecha(); await atualiza(); avisa('Anotado.'); },
  async 'f-fechar'() { const v = C($('z-v').value); if (isNaN(v)) return falha('Digite o valor contado, como 350,00.'); const r = await pede('fecharCaixa', v), d = r.diferenca; ui.v = 'vender'; await atualiza(); abre(`<div class="g fim">${ic(d ? 'alerta' : 'ok', 52).replace('"ic"', d < 0 ? '"ic r"' : '"ic"')}<h2 id="dt">Caixa fechado</h2><div>${d ? (d < 0 ? 'Faltaram' : 'Sobraram') + `<div class="big n ${d < 0 ? 'bad' : ''}">${R(Math.abs(d))}</div>` : 'Bateu certinho.'}</div>${r.backup ? '' : '<b class="bad">A cópia de segurança falhou. Avise o dono.</b>'}${btn('x', '', 'Ok', 'go cobrar')}</div>`); },
  async 'f-est'(f) { const q = +$('e-q').value, t = $('e-t')?.value || 'compra', i = +f.dataset.i; if (t === 'compra') { const c = $('e-c')?.value.trim() ? C($('e-c').value) : null; if (Number.isNaN(c)) return falha('Custo inválido.'); await pede('entradaEstoque', i, q, c); } else await pede('ajustarEstoque', i, t, q); fecha(); await atualiza(); avisa('Estoque atualizado.'); },
  async 'f-canc'(f) { await pede('cancelarVenda', +f.dataset.i, $('v-m').value); fecha(); await atualiza(); avisa('Venda cancelada.'); },
  async 'f-prod'() { le(); const preco = C(ed.precoT), custo = ed.x ? 0 : C(ed.custoT || '0'); if (!(preco > 0)) return falha('Digite o preço, como 11,00.'); if (isNaN(custo)) return falha('Custo inválido.'); await pede('salvarProduto', { id: ed.id, nome: ed.nome, categoria: ed.categoria, preco, custo, min: ed.min, estoque: ed.estT ? Math.trunc(+ed.estT) : ed.estT === '0' ? 0 : null, ativo: !!ed.ativo, foto: ed.nova, x: ed.x }); fecha(); await atualiza(); avisa('Produto salvo.'); },
  async 'f-pessoa'(f) { await pede('salvarUsuario', { id: +f.dataset.i || null, nome: $('u-n').value, perfil: $('u-p').value, pin: $('u-k').value, ativo: $('u-a') ? $('u-a').checked : true }); fecha(); await atualiza(); avisa('Salvo.'); },
  async 'f-lic'() { const l = await pede('ativarLicenca', $('l-t').value); await atualiza(); avisa('Licença ativada. ' + textoLic(l)); },
  async 'f-cara'() { await pede('salvarAparencia', { bar: $('c-bar').value, cor: $('c-cor').value, tema: $('c-tema').value, colunas: +$('c-col').value, taxa: Math.trunc(+$('c-taxa').value), mesas: Math.trunc(+$('c-mesas').value) }); await atualiza(); avisa('Salvo.'); },
};
// Uma ação por vez, na ordem dos toques.
const enfileira = f => { fila = fila.then(f).catch(e => { if (!(e instanceof Recusado)) { console.error(e); avisa('Algo deu errado. Tente de novo.', true); } }); };
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { const { a, v } = b.dataset; enfileira(() => act[a](v)); } });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; enfileira(() => f.isConnected ? forms[f.id](f) : null); });
document.addEventListener('input', e => {
  if (e.target.id === 'bestoque') { ui.be = e.target.value; $('lestoque').innerHTML = tabEstoque(); } if (e.target.id === 'bprod') { ui.bp = e.target.value; $('lprod').innerHTML = tabProdutos(); }
   if (e.target.id === 'busca') { ui.bu = e.target.value; $('grade').innerHTML = grade(); document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', !ui.bu && ui.cat == b.dataset.v)); } });
// Atalhos: F1 a F4 trocam de tela, F6 busca, F9 cobra. Enter na busca lança o produto, se só houver um.
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'busca') { const L = achados(); if (ui.bu && L.length === 1) { ui.bu = ''; enfileira(() => act.add(L[0].id)); } return; }
  if (!E?.usuario || $('dlg').open || e.repeat) return; const m = menu().find(x => x[2] === e.key);
  if (m) { e.preventDefault(); enfileira(() => act.tela(m[0])); } else if (e.key === 'F6' && $('busca')) { e.preventDefault(); $('busca').focus(); $('busca').select(); } else if (e.key === 'F9' && ui.v === 'vender' && E.turno) { e.preventDefault(); enfileira(() => { if (conta().id && !$('dlg').open) cobrar(); }); }
});
document.addEventListener('keydown', e => { if (!E || E.usuario || ent.id == null || $('dlg').open) return; if (/^\d$/.test(e.key)) enfileira(() => act.tecla(e.key)); else if (e.key === 'Backspace') enfileira(() => act.tecla('apaga')); else if (e.key === 'Enter') { e.preventDefault(); enfileira(act.entrar); } });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'srv') enfileira(async () => { await pede('servico', conta().id, t.checked); await atualiza(); cobrar(); });
  if (t.id === 'nt') enfileira(async () => { ui.dia = t.value; ui.todas = false; await atualiza(); });
  if (t.id === 'pt') { le(); ed.x = t.value === 'c' ? [] : null; ed.img = ed.x ? 'desenho:balde' : 'desenho:outro'; edita(); }
  if (t.id === 'e-t') $('e-cl').hidden = t.value !== 'compra';
  if (t.id === 'foto' && t.files[0]) {
    const u = URL.createObjectURL(t.files[0]), im = new Image(), alvo = ed;
    im.onload = () => { const c = document.createElement('canvas'), z = Math.min(1, 480 / Math.max(im.width, im.height)); c.width = Math.max(1, im.width * z); c.height = Math.max(1, im.height * z); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); alvo.nova = c.toDataURL('image/jpeg', .85); if ($('prev')) $('prev').innerHTML = fig(alvo); URL.revokeObjectURL(u); };
    im.onerror = () => { if ($('fe')) falha('Não consegui abrir essa imagem. Tente JPG ou PNG.'); }; im.src = u;
  }
});
setInterval(() => { if (E?.usuario && E.turno && !$('dlg').open && ui.v !== 'dono' && document.activeElement?.tagName !== 'INPUT') enfileira(atualiza); }, 60000);
enfileira(atualiza);
setInterval(() => document.querySelectorAll('[data-hora]').forEach(x => { x.textContent = relogio(); }), 5000);
