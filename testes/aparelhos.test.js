// Abre o painel em muitos tamanhos de tela, com nomes e valores exagerados,
// e acusa qualquer coisa que passe da borda ou force rolagem para o lado.
'use strict';
const pw = require('playwright-core'), A = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.PDV_TESTE_REDE = '127.'; const { Banco } = require('../src/banco.js'), { Celular } = require('../src/celular.js');
const TELAS = [['dobravel fechado', 280, 653], ['iPhone SE antigo', 320, 568], ['Android pequeno', 360, 640], ['iPhone SE', 375, 667], ['iPhone 12 mini', 375, 812], ['iPhone 14', 390, 844], ['iPhone 16', 393, 852], ['iPhone 16 Pro', 402, 874], ['Android grande', 412, 915], ['iPhone Pro Max', 440, 956], ['tablet 7', 600, 960], ['iPad mini', 744, 1133], ['iPad', 820, 1180], ['iPad Pro', 1024, 1366], ['dobravel aberto', 673, 841], ['SE deitado', 568, 320], ['iPhone deitado', 844, 390], ['Android deitado', 915, 412], ['iPad deitado', 1180, 820]];
(async () => {
  const b = new Banco(fs.mkdtempSync(path.join(os.tmpdir(), 'pdvap-'))), C = (n, ...a) => b.chamar(n, a), sai = process.env.FOTOS;
  C('instalar', { bar: 'Bar e Petiscaria do Seu Gabriel da Esquina', nome: 'Gabriel', pin: '1234', exemplos: true }); C('salvarProduto', { nome: 'Supercalifragilisticoespialidosooooooooo', categoria: 'Combos', preco: 1234567, custo: 1, estoque: 900, min: 2 });
  const P = C('estado').prods, longo = P.find(p => p.nome.startsWith('Super')).id; C('abrirCaixa', 15000);
  const conta = (mesa, ids) => { let v = null; for (const i of ids) v = C('adicionar', v, mesa, i); return v; }, paga = (v, f) => C('pagar', v, f, b.conta(v).falta, null, 0);
  paga(conta(null, [1]), 'pix'); paga(conta(7, P.slice(0, 20).map(p => p.id)), 'credito'); paga(conta(2, [longo, longo, 5, 5]), 'dinheiro'); const x = conta(3, [20, 23]); C('tirar', x, 23, 7400, 'Cliente desistiu porque demorou demais e foi embora brigando!'); paga(x, 'debito');
  const y = conta(null, [1, 2]); paga(y, 'pix'); C('cancelarVenda', y, 'Cobrado duas vezes sem querer, o cliente reclamou no balcão'); conta(5, P.slice(3, 12).map(p => p.id)); conta(12, [longo]); C('movimentoCaixa', 'despesa', 1234500, 'Gelo');
  const c = new Celular(b, e => { throw e; }); await c.ligar(); const url = `http://127.0.0.1:${c.porta}/#${b.cfg('celular_chave')}`, erros = [];
  for (const motor of (process.env.MOTORES || 'chromium').split(',')) {
    const nav = await pw[motor].launch({ executablePath: process.env[motor.toUpperCase()] || undefined, args: motor === 'chromium' ? ['--no-sandbox'] : [] });
    for (const [nome, width, height] of TELAS) for (const zoom of [1, 1.3]) {
      const g = await nav.newPage({ viewport: { width, height } }); g.on('pageerror', e => erros.push(nome + ': ' + e)); await g.goto(url); await g.waitForSelector('.pin'); if (zoom > 1) await g.addStyleTag({ content: `html{font-size:130%}` });
      const olha = async t => { const r = await g.evaluate(() => { const w = innerWidth, m = document.getElementById('tela'), ruins = []; for (const e of document.querySelectorAll('body *')) { const b = e.getBoundingClientRect(); if (b.width && (b.right > w + 1 || b.left < -1)) ruins.push(e.tagName + '.' + e.className + ' "' + e.textContent.slice(0, 30) + '" ' + Math.round(b.right)); if (e.children.length === 0 && e.textContent && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1 && !['OPTION', 'SELECT', 'TITLE', 'SCRIPT'].includes(e.tagName)) ruins.push('texto cortado: ' + e.textContent.slice(0, 30)); } return { sobra: Math.max(m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - w), baixo: document.documentElement.scrollHeight - innerHeight, ruins: ruins.slice(0, 3) }; }); if (r.sobra > 0 || r.baixo > 0 || r.ruins.length) erros.push(`${motor} ${nome} ${width}x${height} letra ${zoom} ${t}: sobra ${r.sobra}, ${r.ruins.join(' | ')}`); if (sai && zoom === 1) await g.screenshot({ path: path.join(sai, `${motor}-${width}x${height}-${t}.png`) }); };
      await olha('pin'); for (const n of '1234') await g.locator(`[data-a=n][data-v="${n}"]`).click(); await g.locator('[data-a=ok]').click(); await g.waitForSelector('#nav button');
      for (const t of ['hoje', 'mesas', 'vendas', 'estoque']) { await g.locator(`#nav [data-v=${t}]`).click(); await olha(t); } await g.close();
    }
    await nav.close();
  }
  await c.descer(); b.fechar(); if (erros.length) { console.log(erros.length + ' problemas'); console.log(erros.slice(0, +process.env.MAX || 25).join('\n')); process.exit(1); }
  console.log(`Painel conferido em ${TELAS.length} tamanhos de tela, nos dois tamanhos de letra: nada passa da borda`);
})().catch(e => { console.error(e); process.exit(1); });
