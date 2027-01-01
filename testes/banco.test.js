'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Banco, Aviso } = require('../src/banco.js');
const novo = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-')); const b = new Banco(d); b.r = b.chamar('instalar', [{ bar: 'Teste', nome: 'Dono', pin: '1234', exemplos: true }]); return b; };
const C = (b, n, ...a) => b.chamar(n, a), barra = (f, re) => A.throws(f, e => e instanceof Aviso && re.test(e.message));
const P = (b, n) => C(b, 'estado').prods.find(p => p.nome === n), conta = b => C(b, 'estado').contas[0];
const op = b => { C(b, 'salvarUsuario', { nome: 'Ana', perfil: 'operador', pin: '1111' }); C(b, 'sair'); C(b, 'entrar', 2, '1111'); };

test('acesso: PIN, permissão, bloqueio e recuperação', () => {
  const b = novo(); op(b);
  for (const n of ['painel', 'salvarProduto', 'cancelarVenda', 'recomecar', 'restaurar', 'ajustarEstoque', 'salvarUsuario']) barra(() => C(b, n, {}), /Só o dono/);
  barra(() => C(b, 'junto'), /desconhecida/); barra(() => C(b, 'constructor'), /desconhecida/);
  C(b, 'sair'); barra(() => C(b, 'abrirCaixa', 0), /PIN/); A.equal(C(b, 'estado').prods, undefined);
  for (let i = 0; i < 5; i++) barra(() => C(b, 'entrar', 1, '0000'), /errado/);
  barra(() => C(b, 'entrar', 1, '1234'), /30 segundos/);
  barra(() => C(b, 'recuperarPin', 'AAAA', '9999'), /errado/);
  C(b, 'recuperarPin', b.r.codigo.toLowerCase().replaceAll('-', ' '), '9999'); b.erros = {}; C(b, 'entrar', 1, '9999');
  A.ok(!JSON.stringify(b.todos('SELECT * FROM usuarios')).includes('9999')); barra(() => C(b, 'instalar', {}), /já foi/);
});
test('venda no balcão, misto, troco e clique repetido', () => {
  const b = novo(); barra(() => C(b, 'adicionar', null, null, 1), /Abra o caixa/); C(b, 'abrirCaixa', 10000); barra(() => C(b, 'abrirCaixa', 0), /já está/);
  const v = C(b, 'adicionar', null, null, 1); C(b, 'adicionar', v, null, 1); C(b, 'adicionar', null, null, 40); A.equal(conta(b).total, 5000); A.equal(P(b, 'Skol 600 ml').saldo, 46);
  C(b, 'tirar', v, 1, 1100); A.equal(P(b, 'Skol 600 ml').saldo, 47); A.equal(conta(b).total, 3900);
  A.deepEqual(C(b, 'pagar', v, 'pix', 2000, null, 0), { falta: 1900, troco: 0 }); barra(() => C(b, 'pagar', v, 'pix', 1900, null, 0), /mudou/);
  barra(() => C(b, 'tirar', v, 1, 1100), /pagamento/); barra(() => C(b, 'pagar', v, 'pix', 5000, null, 2000), /maior/);
  A.deepEqual(C(b, 'pagar', v, 'dinheiro', 1900, 5000, 2000), { falta: 0, troco: 3100 }); barra(() => C(b, 'pagar', v, 'pix', 100, null, 3900), /já foi fechada/);
  A.equal(C(b, 'estado').contas.length, 0);
});
test('mesa: juntar contas, serviço, cancelar item com motivo, estorno', () => {
  const b = novo(); C(b, 'abrirCaixa', 0);
  let v = C(b, 'adicionar', null, null, 21); C(b, 'colocarNaMesa', v, 7); A.equal(P(b, 'Corona long neck').saldo, 35); C(b, 'servico', v, true); A.equal(conta(b).total, 5940);
  const w = C(b, 'adicionar', null, null, 21); C(b, 'colocarNaMesa', w, 7); A.equal(C(b, 'estado').contas.length, 1); A.equal(P(b, 'Corona long neck').saldo, 30); A.equal(conta(b).total, 11880);
  barra(() => C(b, 'tirar', v, 21, 5400), /motivo/); C(b, 'tirar', v, 21, 5400, 'Cliente desistiu'); A.equal(conta(b).total, 5940); A.equal(P(b, 'Corona long neck').saldo, 35);
  C(b, 'pagar', v, 'credito', 1000, null, 0); C(b, 'estornar', v); A.equal(conta(b).pago, 0); C(b, 'pagar', v, 'debito', 5940, null, 0);
  let p = C(b, 'painel'); A.equal(p.formas.debito, 5940); A.equal(p.formas.credito, 0); A.equal(p.cancelados.length, 1); A.equal(p.unidades[0].q, 5);
  C(b, 'cancelarVenda', v, 'Erro'); A.equal(P(b, 'Corona long neck').saldo, 40); p = C(b, 'painel'); A.equal(p.formas.debito, 0); A.equal(p.produtos[0].q, 0); A.equal(p.vendas[0].status, 'cancelada');
  const z = C(b, 'adicionar', null, 3, 1); C(b, 'tirar', z, 1, 1100, 'Lançado errado'); A.equal(C(b, 'estado').contas.length, 0);
});
test('fechamento de caixa e backup', () => {
  const b = novo(); C(b, 'abrirCaixa', 10000); const v = C(b, 'adicionar', null, null, 1); C(b, 'pagar', v, 'dinheiro', 1100, 2000, 0);
  C(b, 'movimentoCaixa', 'despesa', 500, 'Gelo'); C(b, 'movimentoCaixa', 'suprimento', 200, 'Moedas');
  A.deepEqual({ ...C(b, 'fecharCaixa', 10700) }, { esperado: 10800, diferenca: -100, backup: true }); A.equal(fs.readdirSync(b.backups).length, 1);
  const d = C(b, 'copiarPara', b.pasta); C(b, 'abrirCaixa', 0); C(b, 'adicionar', null, null, 1); C(b, 'restaurar', path.join(d, 'pdv.db'));
  A.equal(b.usuario, null); C(b, 'entrar', 1, '1234'); A.equal(C(b, 'estado').turno, null); A.equal(C(b, 'painel').vendas.length, 1);
  fs.writeFileSync(path.join(b.pasta, 'x.db'), 'lixo'); barra(() => C(b, 'restaurar', path.join(b.pasta, 'x.db')), /válido/); A.equal(C(b, 'painel').vendas.length, 1);
});
test('produtos, estoque e recomeçar', () => {
  const b = novo(), j = 'data:image/jpeg;base64,' + Buffer.from('foto').toString('base64');
  const id = C(b, 'salvarProduto', { nome: 'Gin', categoria: 'Drinks', preco: 2000, custo: 700, estoque: 10, min: 2, foto: j }); let p = P(b, 'Gin'); A.equal(p.saldo, 10); A.ok(fs.existsSync(path.join(b.imagens, p.img.slice(5))));
  barra(() => C(b, 'salvarProduto', { nome: 'X', categoria: 'Y', preco: 1, foto: 'data:text/html;base64,AA' }), /foto/);
  C(b, 'salvarProduto', { nome: 'Kit', categoria: 'combos', preco: 5000, x: [[id, 3]] }); A.equal(P(b, 'Kit').custo, 2100); A.equal(C(b, 'estado').cats.length, 5);
  C(b, 'entradaEstoque', id, 5, 800); C(b, 'ajustarEstoque', id, 'perda', 1); C(b, 'ajustarEstoque', id, 'contagem', 20); A.equal(P(b, 'Gin').saldo, 20); A.equal(P(b, 'Gin').custo, 800);
  C(b, 'salvarProduto', { id, nome: 'Gin', categoria: 'Drinks', preco: 2500, custo: 800, ativo: false }); C(b, 'abrirCaixa', 0); barra(() => C(b, 'adicionar', null, null, id), /desativado/);
  barra(() => C(b, 'recomecar', true), /Feche/); const v = C(b, 'adicionar', null, null, 1); C(b, 'pagar', v, 'pix', 1100, null, 0); C(b, 'fecharCaixa', 0);
  C(b, 'recomecar', true); A.deepEqual(C(b, 'painel').dias, []); A.equal(P(b, 'Skol 600 ml').saldo, 47); A.equal(P(b, 'Kit').x[0][1], 3);
  C(b, 'recomecar', false); A.equal(C(b, 'estado').prods.length, 0); C(b, 'sair'); C(b, 'entrar', 1, '1234');
  C(b, 'salvarAparencia', { bar: 'Novo', cor: '#8fd0ff', taxa: 0, mesas: 20 }); A.equal(C(b, 'estado').mesas.length, 20); C(b, 'abrirCaixa', 0);
  A.equal(b.um('PRAGMA foreign_key_check'), undefined); b.fechar(); const b2 = new Banco(b.pasta); A.equal(C(b2, 'estado').bar, 'Novo');
});
test('atualização do programa guarda cópia e mantém os dados', () => {
  const b = novo(); C(b, 'abrirCaixa', 0); C(b, 'pagar', C(b, 'adicionar', null, null, 1), 'pix', 1100, null, 0); b.fechar();
  const d = new Banco(b.pasta); A.equal(d.novaVersao('0.2.0'), true); A.equal(d.novaVersao('0.2.0'), false); A.equal(fs.readdirSync(d.backups).length, 1);
  C(d, 'entrar', 1, '1234'); A.equal(C(d, 'painel').vendas.length, 1); A.equal(C(d, 'estado').tema, 'auto');
});
test('licença: teste, ativação, aviso, tolerância e bloqueio', () => {
  const X = require('node:crypto'), L = require('../src/licenca.js'), K = X.generateKeyPairSync('ed25519'), K2 = X.generateKeyPairSync('ed25519'), b = novo(), DIA = 864e5; b.chaveLicenca = K.publicKey;
  let t = new Date(new Date().getFullYear() + 1, 2, 10, 20).getTime(); b.agora = () => t; b.poeCfg('licenca_inicio', L.diaDe(t)); const hoje = L.diaDe(t), lic = () => C(b, 'estado').licenca, cod = lic().codigo, faz = (validade, emitida = L.diaDe(t), codigo = cod, k = K) => L.fazLicenca({ codigo, validade, emitida }, k.privateKey);
  A.match(cod, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/); A.equal(lic().fase, 'teste'); A.equal(lic().dias, 30); A.equal(lic().avisa, false);
  t += 23 * DIA; A.equal(lic().avisa, true); t += 7 * DIA; A.equal(lic().dias, 0); A.equal(lic().fase, 'teste'); t += DIA; A.equal(lic().fase, 'vencida'); C(b, 'abrirCaixa', 0);
  const v = C(b, 'adicionar', null, 4, 1); t += 6 * DIA; A.equal(lic().fase, 'vencida'); C(b, 'fecharCaixa', 0); C(b, 'abrirCaixa', 0); C(b, 'adicionar', v, 4, 1);
  t += 3 * 36e5; /* virou 23h */ b.poeCfg('licenca_inicio', L.soma(L.diaDe(t), -38)); A.equal(lic().fase, 'bloqueada'); C(b, 'adicionar', v, 4, 1); // não trava no meio da noite
  t += 24 * 36e5; barra(() => C(b, 'adicionar', v, 4, 1), /venceu/); C(b, 'fecharCaixa', 0); C(b, 'abrirCaixa', 0); barra(() => C(b, 'adicionar', null, 5, 1), /venceu/); C(b, 'pagar', v, 'pix', 3300, null, 0); C(b, 'fecharCaixa', 0); barra(() => C(b, 'abrirCaixa', 0), /venceu/); // só recebe
  A.equal(C(b, 'painel').vendas.length, 1); C(b, 'copiarPara', b.pasta); const csv = C(b, 'planilha'); A.match(csv, /Skol 600 ml";1;11,00;11,00/); // dono continua com os dados
  for (const [x, re] of [['lixo', /inválida/], [faz('2099-01-01', undefined, cod, K2), /inválida/], [faz('2099-01-01', undefined, 'AAAA-BBBB'), /outro caixa/], [faz('2099-01-01').replace(/^./, 'f'), /inválida/]]) barra(() => C(b, 'ativarLicenca', x), re);
  const mes = faz(L.soma(L.diaDe(t), 30)); A.equal(C(b, 'ativarLicenca', mes.slice(0, 40) + '\n ' + mes.slice(40)).fase, 'ativa'); C(b, 'abrirCaixa', 0); C(b, 'adicionar', null, null, 1);
  t += 60 * DIA; A.equal(lic().fase, 'bloqueada'); t -= 50 * DIA; A.equal(lic().fase, 'bloqueada'); b.acertaRelogio(t); A.equal(lic().fase, 'ativa'); // voltar o relógio não adianta; a hora da internet corrige
  A.equal(b.licencaDaLista({ [cod]: 'lixo' }), false); A.equal(b.licencaDaLista(null), false); const ano = faz(L.soma(L.diaDe(t), 365)); A.equal(b.licencaDaLista({ [cod]: ano }), true); A.equal(b.licencaDaLista({ [cod]: ano }), false); A.equal(lic().dias, 365); barra(() => C(b, 'ativarLicenca', mes), /mais nova/);
  const d = C(b, 'copiarPara', b.pasta); C(b, 'ativarLicenca', faz(null)); A.equal(lic().fase, 'vitalicia'); C(b, 'restaurar', path.join(d, 'pdv.db')); C(b, 'entrar', 1, '1234'); A.equal(lic().fase, 'vitalicia'); A.equal(lic().codigo, cod); // cópia antiga não derruba a licença
  const n = novo(); n.chaveLicenca = K.publicKey; C(b, 'limpar', C(b, 'estado').contas[0].id); C(b, 'fecharCaixa', 0); C(b, 'recomecar', false); A.equal(lic().fase, 'vitalicia'); const e = C(b, 'copiarPara', b.pasta); C(n, 'restaurar', path.join(e, 'pdv.db')); C(n, 'entrar', 1, '1234'); A.equal(C(n, 'estado').licenca.fase, 'vitalicia'); // computador novo leva a licença
  op(b); barra(() => C(b, 'ativarLicenca', mes), /Só o dono/); barra(() => C(b, 'planilha'), /Só o dono/); barra(() => C(b, 'acertaRelogio', 1), /desconhecida/); barra(() => C(b, 'licencaDaLista', {}), /desconhecida/);
});
