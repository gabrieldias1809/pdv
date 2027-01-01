// Tudo que lê ou grava no banco passa por aqui. A tela nunca fala com o
// banco direto: ela pede uma ação pelo nome, e esta classe confere quem
// está usando, aplica a regra e grava.
'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const L = require('./licenca.js');

// Erro que pode ser mostrado para quem está no caixa.
class Aviso extends Error {}
const exige = (ok, msg) => { if (!ok) throw new Aviso(msg); };
const inteiro = (v, min, max, nome) => { exige(Number.isSafeInteger(v) && v >= min && v <= max, nome + ' inválido.'); return v; };
const texto = (v, max, nome) => { v = String(v ?? '').trim().slice(0, max); exige(v, 'Preencha: ' + nome + '.'); return v; };
const MAX = 100_000_00; // R$ 100 mil, trava contra erro de digitação

const hash = s => { const sal = crypto.randomBytes(16); return sal.toString('hex') + ':' + crypto.scryptSync(s, sal, 32).toString('hex'); };
const confere = (s, h) => {
  const [sal, k] = String(h).split(':'); if (!k) return false;
  return crypto.timingSafeEqual(Buffer.from(k, 'hex'), crypto.scryptSync(String(s), Buffer.from(sal, 'hex'), 32));
};
const validaPin = p => { exige(/^\d{4,6}$/.test(String(p)), 'O PIN precisa ter de 4 a 6 números.'); return String(p); };

const diaLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
// A noite vai até as 6h: venda de 1h da manhã pertence ao dia anterior.
const noite = (t = Date.now()) => diaLocal(new Date(t - 6 * 36e5));
const carimbo = () => { const d = new Date(); return diaLocal(d) + '_' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('') + '_' + crypto.randomBytes(2).toString('hex'); };

const MUDANCAS = ['001_inicial.sql'], VERSAO = MUDANCAS.length;
const ADMIN = new Set(['painel', 'salvarProduto', 'salvarUsuario', 'salvarAparencia', 'cancelarVenda', 'recomecar', 'usuarios', 'ajustarEstoque', 'copiarPara', 'restaurar', 'ativarLicenca', 'planilha']);
const SEM_LOGIN = new Set(['estado', 'instalar', 'entrar', 'recuperarPin']);
const PUBLICOS = new Set([...ADMIN, ...SEM_LOGIN, 'sair', 'abrirCaixa', 'fecharCaixa', 'movimentoCaixa', 'adicionar', 'tirar', 'limpar',
  'colocarNaMesa', 'servico', 'pagar', 'estornar', 'entradaEstoque']);

class Banco {
  constructor(pasta) {
    this.pasta = pasta; this.arquivo = path.join(pasta, 'pdv.db');
    this.imagens = path.join(pasta, 'imagens'); this.backups = path.join(pasta, 'backups');
    for (const p of [pasta, this.imagens, this.backups]) fs.mkdirSync(p, { recursive: true });
    this.usuario = null; this.erros = {}; this.chaveLicenca = require('./chave-publica.js'); this.abrir(); this.preparaLicenca();
  }
  abrir(arq = this.arquivo) {
    this.db = new DatabaseSync(arq); this.cache = new Map();
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
    const v = this.um('PRAGMA user_version').user_version;
    exige(v <= VERSAO, 'Este banco é de uma versão mais nova do programa. Atualize o programa.');
    // Mudou a estrutura numa versão nova? Crie o arquivo em sql/, acrescente o nome em
    // MUDANCAS e termine o arquivo com PRAGMA user_version. Antes de mudar, guarda uma cópia.
    if (v >= 1 && v < VERSAO) this.backup();
    for (const f of MUDANCAS.slice(v)) this.db.exec(fs.readFileSync(path.join(__dirname, 'sql', f), 'utf8'));
  }
  fechar() { this.db.close(); }
  prep(s) { let p = this.cache.get(s); if (!p) this.cache.set(s, p = this.db.prepare(s)); return p; }
  um(s, ...a) { return this.prep(s).get(...a); }
  todos(s, ...a) { return this.prep(s).all(...a).map(x => ({ ...x })); }
  roda(s, ...a) { return this.prep(s).run(...a); }
  // Ou grava tudo, ou não grava nada.
  junto(f) { this.db.exec('BEGIN IMMEDIATE'); try { const r = f(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }

  // Porta única de entrada para a tela.
  chamar(nome, args = []) {
    exige(PUBLICOS.has(nome), 'Ação desconhecida.');
    if (!SEM_LOGIN.has(nome)) exige(this.usuario, 'Entre com seu PIN.');
    if (ADMIN.has(nome)) exige(this.usuario.perfil === 'admin', 'Só o dono pode fazer isso.');
    try { return this[nome](...args); }
    catch (e) { if (e.errcode === 1811) throw new Aviso(e.message); throw e; } // regra recusada pelo próprio banco
  }

  // ---------- instalação e acesso ----------
  cfg(k, padrao = null) { return this.um('SELECT valor FROM configuracoes WHERE chave=?', k)?.valor ?? padrao; }
  poeCfg(k, v) { this.roda('INSERT INTO configuracoes VALUES(?,?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor', k, String(v)); }
  instalado() { return !!this.um("SELECT 1 x FROM usuarios WHERE perfil='admin'"); }
  instalar({ bar, nome, pin, exemplos }) {
    exige(!this.instalado(), 'O programa já foi configurado.');
    bar = texto(bar, 40, 'nome do bar'); nome = texto(nome, 30, 'seu nome'); pin = validaPin(pin);
    const cod = Array.from({ length: 12 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('').replace(/(.{4})(?=.)/g, '$1-');
    this.junto(() => {
      const u = Number(this.roda("INSERT INTO usuarios(nome,perfil,pin_hash) VALUES(?,'admin',?)", nome, hash(pin)).lastInsertRowid);
      this.poeCfg('nome_bar', bar); this.poeCfg('cor_topo', '#ffc629'); this.poeCfg('taxa_servico_pct', 10); this.poeCfg('recuperacao_hash', hash(cod));
      for (let i = 1; i <= 12; i++) this.roda('INSERT INTO mesas(numero) VALUES(?)', i);
      if (exemplos) this.exemplos(u);
      this.usuario = { id: u, nome, perfil: 'admin' };
    });
    this.preparaLicenca(); return { codigo: cod };
  }
  exemplos(u) {
    const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'exemplos.json'), 'utf8'));
    d.cats.forEach((c, i) => this.roda('INSERT INTO categorias(id,nome,ordem) VALUES(?,?,?)', i + 1, c, i + 1));
    d.prods.forEach((p, i) => this.roda('INSERT INTO produtos(id,categoria_id,nome,imagem,preco_centavos,custo_centavos,controla_estoque,estoque_minimo,ordem) VALUES(?,?,?,?,?,?,?,?,?)',
      p.id, p.c + 1, p.n, 'desenho:' + p.a, p.p, p.k ?? 0, p.e != null ? 1 : 0, p.m ?? 0, i));
    for (const p of d.prods) {
      for (const [c, q] of p.x ?? []) this.roda('INSERT INTO combo_itens VALUES(?,?,?)', p.id, c, q);
      if (p.e) this.roda("INSERT INTO estoque_movimentos(produto_id,tipo,quantidade,custo_unit_centavos,motivo,usuario_id) VALUES(?,'compra',?,?,'Estoque de exemplo',?)", p.id, p.e, p.k, u);
    }
  }
  // Depois de 5 erros seguidos, espera 30 segundos.
  trava(k) { const e = this.erros[k]; exige(!e || e.n < 5 || Date.now() > e.ate, 'Muitas tentativas. Espere 30 segundos.'); if (e && e.n >= 5) delete this.erros[k]; }
  errou(k) { const e = this.erros[k] ??= { n: 0, ate: 0 }; e.n++; e.ate = Date.now() + 30000; }
  entrar(id, pin) {
    this.trava(id);
    const u = this.um('SELECT * FROM usuarios WHERE id=? AND ativo=1', inteiro(id, 1, 1e9, 'Usuário'));
    if (!u || !confere(pin, u.pin_hash)) { this.errou(id); throw new Aviso('PIN errado. Tente de novo.'); }
    delete this.erros[id]; this.usuario = { id: u.id, nome: u.nome, perfil: u.perfil };
  }
  recuperarPin(codigo, pin) {
    this.trava('rec'); pin = validaPin(pin);
    const c = String(codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
    if (!confere(c, this.cfg('recuperacao_hash', ''))) { this.errou('rec'); throw new Aviso('Código de recuperação errado.'); }
    const u = this.um("SELECT id FROM usuarios WHERE perfil='admin' ORDER BY ativo DESC, id LIMIT 1");
    this.roda('UPDATE usuarios SET pin_hash=?, ativo=1 WHERE id=?', hash(pin), u.id);
  }
  sair() { this.usuario = null; }
  usuarios() { return this.todos('SELECT id,nome,perfil,ativo FROM usuarios ORDER BY ativo DESC, nome'); }
  salvarUsuario({ id, nome, perfil, pin, ativo }) {
    nome = texto(nome, 30, 'nome'); exige(['admin', 'operador'].includes(perfil), 'Escolha o tipo de acesso.');
    if (!id) { this.roda('INSERT INTO usuarios(nome,perfil,pin_hash) VALUES(?,?,?)', nome, perfil, hash(validaPin(pin))); return; }
    if (id === this.usuario.id) exige(ativo && perfil === 'admin', 'Você não pode tirar o seu próprio acesso.');
    this.junto(() => {
      this.roda('UPDATE usuarios SET nome=?, perfil=?, ativo=? WHERE id=?', nome, perfil, ativo ? 1 : 0, id);
      if (pin) this.roda('UPDATE usuarios SET pin_hash=? WHERE id=?', hash(validaPin(pin)), id);
    });
    if (id === this.usuario.id) this.usuario.nome = nome;
  }
  salvarAparencia({ bar, cor, taxa, mesas, tema = 'auto', colunas = 4 }) {
    inteiro(colunas, 3, 6, 'Produtos por linha');
    exige(['auto', 'claro', 'escuro'].includes(tema), 'Aparência inválida.');
    bar = texto(bar, 40, 'nome do bar'); exige(/^#[0-9a-f]{6}$/i.test(cor), 'Cor inválida.');
    inteiro(taxa, 0, 30, 'Serviço'); inteiro(mesas, 0, 200, 'Número de mesas');
    this.junto(() => {
      this.poeCfg('nome_bar', bar); this.poeCfg('cor_topo', cor); this.poeCfg('tema', tema); this.poeCfg('colunas', colunas); this.poeCfg('taxa_servico_pct', taxa);
      exige(!this.um("SELECT 1 x FROM vendas v JOIN mesas m ON m.id=v.mesa_id WHERE v.status='aberta' AND m.numero>?", mesas), 'Há conta aberta em uma mesa que seria removida.');
      for (let i = 1; i <= mesas; i++) this.roda('INSERT INTO mesas(numero) VALUES(?) ON CONFLICT(numero) DO UPDATE SET ativa=1', i);
      this.roda('UPDATE mesas SET ativa=0 WHERE numero>?', mesas);
    });
  }

  // ---------- tudo que a tela precisa para desenhar ----------
  turno() { const t = this.um('SELECT t.*, u.nome AS quem FROM turnos t JOIN usuarios u ON u.id=t.aberto_por WHERE fechado_em IS NULL'); return t ? { ...t } : null; }
  estado() {
    const base = { instalado: this.instalado(), bar: this.cfg('nome_bar', 'Meu bar'), cor: this.cfg('cor_topo', '#ffc629'), tema: this.cfg('tema', 'auto'), colunas: +this.cfg('colunas', 4), usuario: this.usuario, noite: noite() };
    if (!this.usuario) return { ...base, pessoas: this.todos('SELECT id,nome,perfil FROM usuarios WHERE ativo=1 ORDER BY perfil DESC, nome') };
    const comps = this.todos('SELECT * FROM combo_itens'), saldo = new Map(this.todos('SELECT produto_id,saldo FROM vw_estoque').map(x => [x.produto_id, x.saldo]));
    const prods = this.todos('SELECT p.*, c.custo_centavos AS custo FROM produtos p JOIN vw_produto_custo c ON c.produto_id=p.id ORDER BY p.ordem, p.id').map(p => {
      const x = comps.filter(c => c.combo_id === p.id).map(c => [c.produto_id, c.quantidade]);
      return { id: p.id, cat: p.categoria_id, nome: p.nome, img: p.imagem, preco: p.preco_centavos, ...(this.usuario.perfil === 'admin' && { custo: p.custo }), saldo: saldo.has(p.id) ? saldo.get(p.id) : null, min: p.estoque_minimo, ativo: p.ativo, x: x.length ? x : null };
    });
    return {
      ...base, turno: this.turno(), licenca: this.licenca(), taxa: +this.cfg('taxa_servico_pct', 10),
      cats: this.todos('SELECT id,nome FROM categorias ORDER BY ordem,id'), prods,
      mesas: this.todos('SELECT id,numero FROM mesas WHERE ativa=1 ORDER BY numero'),
      contas: this.todos("SELECT id FROM vendas WHERE status='aberta' ORDER BY id").map(v => this.conta(v.id)),
    };
  }
  conta(id) {
    const v = this.um('SELECT v.*, t.total_centavos total, t.pago_centavos pago, t.falta_centavos falta FROM vendas v JOIN vw_venda_totais t ON t.venda_id=v.id WHERE v.id=?', id);
    exige(v, 'Conta não encontrada.');
    return {
      id: v.id, mesa: v.mesa_id, desde: v.aberta_em + 'Z', servico: v.acrescimo_centavos, total: v.total, pago: v.pago, falta: v.falta,
      itens: this.todos('SELECT produto_id AS prod, nome_produto AS nome, preco_unit_centavos AS preco, SUM(quantidade) AS q FROM venda_itens WHERE venda_id=? AND cancelado_em IS NULL GROUP BY produto_id,nome_produto,preco_unit_centavos ORDER BY MIN(id)', id),
      pags: this.todos("SELECT forma, SUM(CASE tipo WHEN 'pagamento' THEN valor_centavos ELSE -valor_centavos END) AS valor FROM pagamentos WHERE venda_id=? GROUP BY forma HAVING valor<>0", id),
    };
  }

  // ---------- licença ----------
  agora() { return Date.now(); }
  preparaLicenca() { // o teste começa na primeira abertura desta versão
    if (!this.instalado()) return;
    if (!this.cfg('instalacao')) this.poeCfg('instalacao', L.novoCodigo()); if (!L.ehDia(this.cfg('licenca_inicio'))) this.poeCfg('licenca_inicio', L.diaDe(this.agora()));
  }
  // Se voltarem o relógio do Windows, vale a última data que o programa viu.
  relogio() {
    const a = this.agora(), m = +this.cfg('relogio', 0) || 0; if (a > m + 36e5) this.poeCfg('relogio', a); return Math.max(a, m);
  }
  acertaRelogio(t) { if (t > Date.UTC(2026, 0) && t < Date.UTC(2100, 0)) this.poeCfg('relogio', Math.round(t)); } // hora confiável, vinda da internet
  licenca() {
    const codigo = this.cfg('instalacao'), d = L.abreLicenca(this.cfg('licenca'), this.chaveLicenca);
    return { codigo, ...L.situacao({ licenca: d && d.codigo === codigo ? d : null, inicio: this.cfg('licenca_inicio'), agora: this.relogio() }) };
  }
  ativarLicenca(texto) {
    const d = L.abreLicenca(texto, this.chaveLicenca); exige(d, 'Licença inválida. Copie o texto inteiro, sem mudar nada.');
    exige(d.codigo === this.cfg('instalacao'), 'Esta licença é de outro caixa. Confira o código.');
    const at = L.abreLicenca(this.cfg('licenca'), this.chaveLicenca); exige(!at || at.codigo !== d.codigo || d.emitida >= at.emitida, 'Você já usa uma licença mais nova que esta.');
    this.junto(() => { this.poeCfg('licenca', String(texto).replace(/\s+/g, '')); this.poeCfg('relogio', Math.max(this.agora(), Date.parse(d.emitida + 'T12:00:00Z'))); }); // corrige um relógio que já esteve adiantado
    return this.licenca();
  }
  // Lista baixada da internet: { "CODIGO": "licença" }. Só troca se for válida e mais nova.
  licencaDaLista(lista) {
    if (!this.instalado()) return false; const c = this.cfg('instalacao'), txt = lista && Object.hasOwn(lista, c) ? lista[c] : null, d = L.abreLicenca(txt, this.chaveLicenca), at = L.abreLicenca(this.cfg('licenca'), this.chaveLicenca);
    if (!d || d.codigo !== c || String(txt).replace(/\s+/g, '') === this.cfg('licenca') || (at && at.codigo === c && d.emitida < at.emitida)) return false; this.poeCfg('licenca', String(txt).replace(/\s+/g, '')); return true;
  }
  // Nunca trava no meio da noite: o caixa que já estava aberto vende até fechar.
  // Bloqueado, ainda dá para receber as contas abertas, ver os números e tirar cópia dos dados.
  podeVender(t) { if (this.licenca().fase !== 'bloqueada') return; exige(this.cfg('turno_so_receber') !== String(t.id) && t.data_movimento === noite(this.agora()), 'A licença venceu. Só dá para receber as contas abertas.'); }
  planilha() { // todas as vendas, para abrir no Excel
    const q = s => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, v = c => (c / 100).toFixed(2).replace('.', ',');
    const ls = this.todos(`SELECT datetime(v.finalizada_em,'localtime') quando, v.id, m.numero mesa, v.status, i.nome_produto nome, i.quantidade q, i.preco_unit_centavos preco, i.custo_unit_centavos custo,
        (SELECT group_concat(DISTINCT g.forma) FROM pagamentos g WHERE g.venda_id=v.id) formas FROM vendas v JOIN venda_itens i ON i.venda_id=v.id AND i.cancelado_em IS NULL LEFT JOIN mesas m ON m.id=v.mesa_id
      WHERE v.status='paga' OR (v.status='cancelada' AND EXISTS(SELECT 1 FROM pagamentos g WHERE g.venda_id=v.id)) ORDER BY v.id, i.id`);
    return '\ufeff' + [['Data', 'Venda', 'Onde', 'Situação', 'Produto', 'Quantidade', 'Preço', 'Total', 'Custo', 'Pagamento'].map(q).join(';'), ...ls.map(l => [q(l.quando), l.id, q(l.mesa ? 'Mesa ' + l.mesa : 'Balcão'), q(l.status), q(l.nome), l.q, v(l.preco), v(l.preco * l.q), v(l.custo * l.q), q(l.formas)].join(';'))].join('\r\n') + '\r\n';
  }

  // ---------- caixa ----------
  comTurno() { const t = this.turno(); exige(t, 'Abra o caixa primeiro.'); return t; }
  abrirCaixa(fundo) {
    inteiro(fundo, 0, MAX, 'Troco inicial'); exige(!this.turno(), 'O caixa já está aberto.');
    const so = this.licenca().fase === 'bloqueada'; exige(!so || this.um("SELECT 1 x FROM vendas WHERE status='aberta'"), 'A licença venceu. O dono precisa renovar em Gestão, Ajustes.');
    this.roda('INSERT INTO turnos(data_movimento,aberto_por,fundo_centavos) VALUES(?,?,?)', noite(this.agora()), this.usuario.id, fundo); if (so) this.poeCfg('turno_so_receber', this.turno().id);
  }
  fecharCaixa(contado) {
    const t = this.comTurno(); inteiro(contado, 0, MAX, 'Valor contado');
    this.roda("UPDATE turnos SET fechado_em=datetime('now'), fechado_por=?, contado_centavos=? WHERE id=?", this.usuario.id, contado, t.id);
    let backup = true; try { this.backup(); } catch { backup = false; }
    return { ...this.um('SELECT esperado_centavos esperado, diferenca_centavos diferenca FROM vw_fechamento_turno WHERE turno_id=?', t.id), backup };
  }
  movimentoCaixa(tipo, valor, motivo) {
    exige(['suprimento', 'sangria', 'despesa'].includes(tipo), 'Escolha o que aconteceu.');
    this.roda('INSERT INTO caixa_movimentos(turno_id,tipo,valor_centavos,motivo,usuario_id) VALUES(?,?,?,?,?)', this.comTurno().id, tipo, inteiro(valor, 1, MAX, 'Valor'), texto(motivo, 60, 'motivo'), this.usuario.id);
  }

  // ---------- venda ----------
  aberta(id) { const v = this.conta(inteiro(id, 1, 1e12, 'Conta')); exige(this.um('SELECT status FROM vendas WHERE id=?', id).status === 'aberta', 'Esta conta já foi fechada.'); return v; }
  poe(venda, prod, q, preco) { // grava o item com nome, preço e custo da hora
    const r = this.roda(`INSERT INTO venda_itens(venda_id,produto_id,nome_produto,quantidade,preco_unit_centavos,custo_unit_centavos,usuario_id)
      SELECT ?,p.id,p.nome,?,COALESCE(?,p.preco_centavos),c.custo_centavos,? FROM produtos p JOIN vw_produto_custo c ON c.produto_id=p.id WHERE p.id=?`, venda, q, preco ?? null, this.usuario.id, prod);
    exige(r.changes, 'Produto não encontrado.');
  }
  refazServico(id) { const v = this.conta(id); if (v.servico) this.roda('UPDATE vendas SET acrescimo_centavos=? WHERE id=?', this.calcServico(v), id); }
  calcServico(v) { return Math.round((v.total - v.servico) * +this.cfg('taxa_servico_pct', 10) / 100); }
  // venda nula = começa uma conta nova (no balcão ou na mesa)
  adicionar(venda, mesa, prod) {
    this.podeVender(this.comTurno()); const p = this.um('SELECT ativo FROM produtos WHERE id=?', inteiro(prod, 1, 1e9, 'Produto')); exige(p?.ativo, 'Este produto está desativado.');
    return this.junto(() => {
      if (venda) this.aberta(venda);
      else {
        const ja = this.um("SELECT id FROM vendas WHERE status='aberta' AND mesa_id IS ?", mesa ?? null);
        venda = ja ? ja.id : Number(this.roda('INSERT INTO vendas(mesa_id,aberta_por) VALUES(?,?)', mesa ?? null, this.usuario.id).lastInsertRowid);
      }
      this.poe(venda, prod, 1); this.refazServico(venda); return venda;
    });
  }
  tirar(venda, prod, preco, motivo) {
    const v = this.aberta(venda); exige(!v.pago, 'Esta conta já tem pagamento. Desfaça o pagamento antes.');
    motivo = v.mesa ? texto(motivo, 60, 'motivo') : 'Tirado no balcão antes de cobrar';
    this.junto(() => {
      const it = this.um('SELECT id,quantidade q FROM venda_itens WHERE venda_id=? AND produto_id=? AND preco_unit_centavos=? AND cancelado_em IS NULL ORDER BY id DESC LIMIT 1', venda, prod, preco);
      exige(it, 'Item não encontrado.');
      this.roda("UPDATE venda_itens SET cancelado_em=datetime('now'), cancelado_por=?, motivo_cancelamento=? WHERE id=?", this.usuario.id, motivo, it.id);
      if (it.q > 1) this.poe(venda, prod, it.q - 1, preco);
      if (this.conta(venda).itens.length) this.refazServico(venda); else this.encerra(venda, 'Conta vazia');
    });
  }
  encerra(venda, motivo) { this.roda("UPDATE vendas SET status='cancelada', finalizada_em=datetime('now'), cancelada_por=?, motivo_cancelamento=? WHERE id=?", this.usuario.id, motivo, venda); }
  limpar(venda) { const v = this.aberta(venda); exige(!v.mesa && !v.pago, 'Esta conta não pode ser limpa.'); this.junto(() => this.encerra(venda, 'Balcão limpo antes de cobrar')); }
  colocarNaMesa(venda, mesa) {
    const v = this.aberta(venda), m = this.um('SELECT * FROM mesas WHERE id=? AND ativa=1', mesa); exige(m, 'Mesa não encontrada.'); exige(!v.pago, 'Esta conta já tem pagamento.');
    this.junto(() => {
      const o = this.um("SELECT id FROM vendas WHERE status='aberta' AND mesa_id=? AND id<>?", mesa, venda);
      if (!o) return this.roda('UPDATE vendas SET mesa_id=? WHERE id=?', mesa, venda);
      exige(!this.conta(o.id).pago, 'Essa mesa já começou a pagar. Escolha outra.');
      for (const i of v.itens) this.poe(o.id, i.prod, i.q, i.preco); // item lançado não muda de conta: relança lá e cancela aqui
      this.refazServico(o.id); this.encerra(venda, 'Transferida para a mesa ' + m.numero);
    });
  }
  servico(venda, liga) { const v = this.aberta(venda); exige(!v.pago, 'Esta conta já tem pagamento.'); this.roda('UPDATE vendas SET acrescimo_centavos=? WHERE id=?', liga ? this.calcServico(v) : 0, venda); }
  // jaPago é o que a tela estava mostrando: se não bate, foi clique repetido.
  pagar(venda, forma, valor, recebido, jaPago) {
    const t = this.comTurno(), v = this.aberta(venda);
    exige(['dinheiro', 'pix', 'debito', 'credito'].includes(forma), 'Escolha a forma de pagamento.'); inteiro(valor, 0, MAX, 'Valor');
    exige(v.itens.length, 'A conta está vazia.'); exige(jaPago === v.pago, 'A conta mudou. Confira o valor que falta.');
    exige(valor > 0 || v.falta === 0, 'Digite o valor.');
    return this.junto(() => {
      if (valor) this.roda('INSERT INTO pagamentos(venda_id,turno_id,forma,valor_centavos,recebido_centavos,usuario_id) VALUES(?,?,?,?,?,?)', venda, t.id, forma, valor, forma === 'dinheiro' ? inteiro(recebido ?? valor, valor, MAX, 'Valor entregue') : null, this.usuario.id);
      const falta = this.conta(venda).falta;
      if (falta === 0) this.roda("UPDATE vendas SET status='paga', finalizada_em=datetime('now') WHERE id=?", venda);
      return { falta, troco: forma === 'dinheiro' ? (recebido ?? valor) - valor : 0 };
    });
  }
  devolve(venda) { const t = this.comTurno(); for (const p of this.conta(venda).pags) this.roda("INSERT INTO pagamentos(venda_id,turno_id,tipo,forma,valor_centavos,usuario_id) VALUES(?,?,'estorno',?,?,?)", venda, t.id, p.forma, p.valor, this.usuario.id); }
  estornar(venda) { this.aberta(venda); this.junto(() => this.devolve(venda)); }
  cancelarVenda(venda, motivo) { // venda já paga: devolve o dinheiro e o estoque
    motivo = texto(motivo, 60, 'motivo'); exige(this.um('SELECT status FROM vendas WHERE id=?', venda)?.status === 'paga', 'Só dá para cancelar venda paga.');
    this.junto(() => { this.devolve(venda); this.encerra(venda, motivo); });
  }

  // ---------- estoque e produtos ----------
  controla(id) { const p = this.um('SELECT * FROM produtos WHERE id=?', id); exige(p?.controla_estoque, 'Este produto não controla estoque.'); return p; }
  movEst(id, tipo, q, custo, motivo) { this.roda('INSERT INTO estoque_movimentos(produto_id,tipo,quantidade,custo_unit_centavos,motivo,usuario_id) VALUES(?,?,?,?,?,?)', id, tipo, q, custo ?? null, motivo ?? null, this.usuario.id); }
  entradaEstoque(id, q, custo) {
    this.controla(id); inteiro(q, 1, 100000, 'Quantidade'); if (custo != null) inteiro(custo, 0, MAX, 'Custo');
    this.junto(() => { this.movEst(id, 'compra', q, custo); if (custo != null && this.usuario.perfil === 'admin') this.roda('UPDATE produtos SET custo_centavos=? WHERE id=?', custo, id); });
  }
  ajustarEstoque(id, tipo, q) {
    this.controla(id); inteiro(q, tipo === 'perda' ? 1 : 0, 100000, 'Quantidade');
    if (tipo === 'perda') return this.movEst(id, 'perda', -q, null, 'Quebrou ou venceu');
    exige(tipo === 'contagem', 'Escolha o que aconteceu.');
    const d = q - this.um('SELECT saldo FROM vw_estoque WHERE produto_id=?', id).saldo; if (d) this.movEst(id, 'ajuste', d, null, 'Contagem do estoque');
  }
  salvarFoto(dado) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dado); exige(m && m[1].length < 2e6, 'Não consegui usar essa foto.');
    const n = crypto.randomBytes(8).toString('hex') + '.jpg'; fs.writeFileSync(path.join(this.imagens, n), Buffer.from(m[1], 'base64')); return 'foto:' + n;
  }
  salvarProduto({ id, nome, categoria, preco, custo, min, estoque, ativo, foto, x }) {
    nome = texto(nome, 40, 'nome'); categoria = texto(categoria, 24, 'categoria'); inteiro(preco, 1, MAX, 'Preço'); inteiro(custo ?? 0, 0, MAX, 'Custo'); inteiro(min ?? 0, 0, 100000, 'Estoque mínimo');
    if (estoque != null) inteiro(estoque, 0, 100000, 'Estoque');
    if (x) { exige(x.length, 'Inclua pelo menos um produto no combo.'); x.forEach(([i, q]) => { inteiro(i, 1, 1e9, 'Produto'); inteiro(q, 1, 999, 'Quantidade'); }); }
    const img = foto ? this.salvarFoto(foto) : null;
    this.junto(() => {
      const c = this.um('SELECT id FROM categorias WHERE lower(nome)=lower(?)', categoria)?.id ?? Number(this.roda('INSERT INTO categorias(nome,ordem) SELECT ?,COALESCE(MAX(ordem),0)+1 FROM categorias', categoria).lastInsertRowid);
      if (!id) {
        id = Number(this.roda('INSERT INTO produtos(categoria_id,nome,imagem,preco_centavos,custo_centavos,controla_estoque,estoque_minimo,ordem) SELECT ?,?,?,?,?,?,?,COALESCE(MAX(ordem),0)+1 FROM produtos',
          c, nome, img ?? (x ? 'desenho:balde' : 'desenho:outro'), preco, x ? 0 : custo ?? 0, !x && estoque != null ? 1 : 0, min ?? 0).lastInsertRowid);
        if (!x && estoque) this.movEst(id, 'compra', estoque, custo ?? 0, 'Estoque inicial');
      } else {
        const r = this.roda('UPDATE produtos SET categoria_id=?,nome=?,imagem=COALESCE(?,imagem),preco_centavos=?,custo_centavos=?,estoque_minimo=?,ativo=? WHERE id=?', c, nome, img, preco, x ? 0 : custo ?? 0, min ?? 0, ativo ? 1 : 0, id);
        exige(r.changes, 'Produto não encontrado.');
      }
      if (x) { this.roda('DELETE FROM combo_itens WHERE combo_id=?', id); x.forEach(([i, q]) => this.roda('INSERT INTO combo_itens VALUES(?,?,?)', id, i, q)); }
    });
    return id;
  }

  // ---------- painel do dono ----------
  painel(dia) {
    const dias = this.todos('SELECT DISTINCT data_movimento d FROM turnos ORDER BY d DESC LIMIT 400').map(x => x.d);
    if (!dias.length) return { dias: [] };
    if (!dias.includes(dia)) dia = dias[0];
    const formas = Object.fromEntries(this.todos('SELECT forma,valor_centavos v FROM vw_entradas_por_dia WHERE data_movimento=?', dia).map(x => [x.forma, x.v]));
    const produtos = this.todos(`SELECT p.nome, COALESCE(v.quantidade,0) q, COALESCE(v.vendido_centavos,0) v, COALESCE(v.lucro_bruto_centavos,0) lucro, p.ativo
      FROM produtos p LEFT JOIN vw_produtos_vendidos v ON v.produto_id=p.id AND v.data_movimento=? WHERE p.ativo=1 OR v.quantidade>0 ORDER BY q DESC, v DESC, p.nome`, dia);
    return {
      dias, dia, formas, produtos, anterior: this.um('SELECT data_movimento d, SUM(valor_centavos) v FROM vw_entradas_por_dia WHERE data_movimento=(SELECT MAX(data_movimento) FROM vw_entradas_por_dia WHERE data_movimento<?) GROUP BY 1 HAVING v>0', dia) ?? null, unidades: this.todos('SELECT nome,unidades q FROM vw_unidades_vendidas WHERE data_movimento=? ORDER BY q DESC LIMIT 6', dia),
      turnos: this.todos(`SELECT t.id, u.nome abriu, t.aberto_em||'Z' aberto, t.fechado_em||'Z' fechado, f.nome fechou, t.fundo_centavos fundo, t.contado_centavos contado, v.esperado_centavos esperado, v.diferenca_centavos diferenca
        FROM turnos t JOIN usuarios u ON u.id=t.aberto_por LEFT JOIN usuarios f ON f.id=t.fechado_por JOIN vw_fechamento_turno v ON v.turno_id=t.id WHERE t.data_movimento=? ORDER BY t.id`, dia),
      movs: this.todos('SELECT c.tipo,c.valor_centavos valor,c.motivo,u.nome quem FROM caixa_movimentos c JOIN turnos t ON t.id=c.turno_id JOIN usuarios u ON u.id=c.usuario_id WHERE t.data_movimento=? ORDER BY c.id', dia),
      vendas: this.todos(`SELECT v.id, v.finalizada_em||'Z' hora, m.numero mesa, t.total_centavos total, v.status, v.motivo_cancelamento motivo,
          (SELECT group_concat(q||'× '||n, ', ') FROM (SELECT SUM(i.quantidade) q, i.nome_produto n FROM venda_itens i WHERE i.venda_id=v.id AND i.cancelado_em IS NULL GROUP BY i.nome_produto)) itens
        FROM vendas v JOIN vw_venda_totais t ON t.venda_id=v.id LEFT JOIN mesas m ON m.id=v.mesa_id
        WHERE v.id IN (SELECT g.venda_id FROM pagamentos g JOIN turnos x ON x.id=g.turno_id WHERE x.data_movimento=?) AND v.status<>'aberta' ORDER BY v.finalizada_em DESC, v.id DESC`, dia),
      cancelados: this.todos(`SELECT i.nome_produto nome, i.cancelado_em||'Z' hora, i.motivo_cancelamento motivo, u.nome quem, m.numero mesa
        FROM venda_itens i JOIN vendas v ON v.id=i.venda_id JOIN usuarios u ON u.id=i.cancelado_por LEFT JOIN mesas m ON m.id=v.mesa_id
        WHERE date(i.cancelado_em,'localtime','-6 hours')=? ORDER BY i.cancelado_em DESC`, dia),
    };
  }

  // ---------- celular (chamado só por celular.js, nunca pela tela) ----------
  donoPorPin(pin) {
    this.trava('cel'); const u = this.todos("SELECT id,pin_hash FROM usuarios WHERE ativo=1 AND perfil='admin'").find(x => confere(String(pin ?? '').slice(0, 6), x.pin_hash));
    if (!u) { this.errou('cel'); throw new Aviso('PIN errado. Tente de novo.'); } delete this.erros.cel; return u;
  }
  resumoCelular(dia) {
    const ms = new Map(this.todos('SELECT id,numero FROM mesas').map(m => [m.id, m.numero]));
    return {
      bar: this.cfg('nome_bar'), cor: this.cfg('cor_topo'), aberto: !!this.turno(), painel: this.painel(dia),
      contas: this.todos("SELECT id FROM vendas WHERE status='aberta' ORDER BY id").map(v => { const c = this.conta(v.id); return { mesa: c.mesa ? ms.get(c.mesa) : null, desde: c.desde, falta: c.falta, pago: c.pago, itens: c.itens }; }),
      estoque: this.todos('SELECT e.nome,e.saldo,e.estoque_minimo AS min FROM vw_estoque e JOIN produtos p ON p.id=e.produto_id WHERE p.ativo=1 ORDER BY e.saldo-e.estoque_minimo, e.nome'),
    };
  }

  // ---------- backup ----------
  backup() {
    const n = path.join(this.backups, 'pdv_' + carimbo() + '.db'); this.db.prepare('VACUUM INTO ?').run(n);
    fs.readdirSync(this.backups).filter(f => /^pdv_.*\.db$/.test(f)).sort().reverse().slice(40).forEach(f => fs.rmSync(path.join(this.backups, f))); return n;
  }
  // Primeira abertura depois de atualizar o programa: guarda uma cópia dos dados.
  novaVersao(v) { if (!this.instalado() || this.cfg('versao_app') === v) return false; this.backup(); this.poeCfg('versao_app', v); return true; }
  backupDoDia() { if (this.instalado() && !fs.readdirSync(this.backups).some(f => f.startsWith('pdv_' + diaLocal(new Date())))) this.backup(); }
  copiarPara(pasta) {
    const d = path.join(pasta, 'Backup do caixa ' + carimbo()); fs.mkdirSync(d); this.db.prepare('VACUUM INTO ?').run(path.join(d, 'pdv.db'));
    fs.cpSync(this.imagens, path.join(d, 'imagens'), { recursive: true }); return d;
  }
  restaurar(arq) {
    let ok = false;
    try { const t = new DatabaseSync(arq, { readOnly: true }); const v = t.prepare('PRAGMA user_version').get().user_version;
      ok = v >= 1 && v <= VERSAO && t.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' && !!t.prepare("SELECT 1 x FROM usuarios WHERE perfil='admin'").get(); t.close(); } catch { /* não é um banco nosso */ }
    exige(ok, 'Este arquivo não é um backup válido do programa.');
    const lic = () => ['instalacao', 'licenca', 'licenca_inicio'].map(k => this.cfg(k)), de = this.instalado() ? lic() : null;
    this.backup(); const novo = this.arquivo + '.novo'; fs.rmSync(novo, { force: true }); fs.copyFileSync(arq, novo); this.troca(novo);
    // A cópia pode trazer uma licença mais velha, ou a de outro computador: fica a que dura mais.
    const ate = ([c, l, i]) => { const d = L.abreLicenca(l, this.chaveLicenca); return d && d.codigo === c ? '1' + (d.validade ?? '9999') : '0' + (c && i ? '9' + i.replace(/\d/g, n => 9 - n) : ''); }, da = lic();
    if (de && ate(de) > ate(da)) this.junto(() => { ['instalacao', 'licenca', 'licenca_inicio'].forEach((k, n) => { if (de[n] == null) this.roda('DELETE FROM configuracoes WHERE chave=?', k); else this.poeCfg(k, de[n]); }); }); this.preparaLicenca();
    const im = path.join(path.dirname(arq), 'imagens'); if (fs.existsSync(im) && path.resolve(im) !== path.resolve(this.imagens)) fs.cpSync(im, this.imagens, { recursive: true });
    this.usuario = null;
  }
  troca(novo) { this.fechar(); for (const s of ['', '-wal', '-shm']) fs.rmSync(this.arquivo + s, { force: true }); fs.renameSync(novo, this.arquivo); this.abrir(); }
  // O histórico não pode ser apagado, então recomeçar cria outro banco e guarda o antigo nos backups.
  recomecar(manter) {
    exige(!this.turno(), 'Feche o caixa antes.'); exige(!this.um("SELECT 1 x FROM vendas WHERE status='aberta'"), 'Ainda há conta aberta. Feche todas antes.');
    this.backup(); const novo = this.arquivo + '.novo', eu = this.usuario; for (const s of ['', '-wal', '-shm']) fs.rmSync(novo + s, { force: true });
    const velho = this.db, cv = this.cache, lido = {}, saldos = this.todos('SELECT produto_id id, saldo FROM vw_estoque');
    for (const t of ['configuracoes', 'usuarios', 'mesas', ...(manter ? ['categorias', 'produtos', 'combo_itens'] : [])]) lido[t] = this.todos('SELECT * FROM ' + t);
    this.abrir(novo);
    try {
      this.junto(() => {
        for (const [t, ls] of Object.entries(lido)) for (const l of ls) { const k = Object.keys(l); this.db.prepare(`INSERT INTO ${t}(${k}) VALUES(${k.map(() => '?')})`).run(...Object.values(l)); }
        if (manter) for (const s of saldos) if (s.saldo) this.movEst(s.id, 'ajuste', s.saldo, null, 'Saldo inicial');
      });
      this.fechar(); // junta o WAL no arquivo principal
    } finally { try { this.db.close(); } catch { /* já fechado */ } this.db = velho; this.cache = cv; }
    this.troca(novo); this.usuario = eu;
  }
}
module.exports = { Banco, Aviso, noite };
