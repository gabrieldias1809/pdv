// Abre o programa de verdade e usa como uma pessoa usaria.
'use strict';
const { _electron } = require('playwright-core'), A = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pdvt-')), sai = process.env.FOTOS || pasta;
  const liga = async () => { const a = await _electron.launch({ args: ['--no-sandbox', process.env.APP || '.'], cwd: path.join(__dirname, '..'), env: { ...process.env, PDV_PASTA: pasta, PDV_ATUALIZACAO: 'http://127.0.0.1:9/' } }); const g = await a.firstWindow(); g.setDefaultTimeout(8000); g.erros = []; g.on('pageerror', e => g.erros.push(String(e))); g.on('console', m => { if (m.type() === 'error') g.erros.push(m.text()); }); return [a, g]; };
  let [a, g] = await liga(); const foto = n => g.screenshot({ path: path.join(sai, n + '.png') }), t = s => g.locator(s).first().innerText(), clica = s => g.locator(s).first().click();
  await g.fill('#i-bar', 'Bar do <b>Zé'); await g.fill('#i-nome', 'Zé'); await g.fill('#i-pin', '1234'); await g.fill('#i-pin2', '1235'); await clica('.cobrar'); A.match(await t('#fi'), /iguais/);
  await g.fill('#i-pin2', '1234'); await foto('1-instalar'); await clica('.cobrar'); A.match(await t('.cod'), /^\w{4}-\w{4}-\w{4}$/); await clica('dialog .cobrar');
  await g.fill('#a-fundo', '100,00'); await clica('.cobrar');
  for (let i = 0; i < 3; i++) await clica('.p:has-text("Skol 600")'); await g.waitForFunction(() => document.querySelector('.tot').innerText.includes('33,00')); await foto('2-vender');
  await g.keyboard.press('F9'); await foto('2b-cobrar'); A.equal(await g.evaluate(() => getComputedStyle(document.querySelector('.grade')).gridTemplateColumns.split(' ').length), 4); await g.fill('#val', '13'); await clica('[data-v=pix]'); await g.waitForFunction(() => document.querySelector('dialog .big')?.innerText.includes('20,00'));
  await clica('dialog [data-v=dinheiro]'); await clica('dialog button:has-text("50,00")'); await g.waitForSelector('text=Venda concluída'); A.match(await t('dialog .big'), /30,00/); await foto('3-troco'); await clica('dialog .cobrar');
  await clica('.tabs button:has-text("Combos")'); await clica('.p:has-text("Balde 5")'); await clica('button:has-text("Colocar em")'); await clica('dialog .mesas button:nth-child(5)'); await clica('nav button:has-text("Mesas")'); await foto('4-mesas');
  await clica('.mesas .oc'); await clica('.it button'); await clica('dialog button:has-text("desistiu")'); await g.waitForFunction(() => document.querySelector('.tot')?.innerText.includes('0,00'));
  await clica('nav button:has-text("Gestão")'); await g.waitForSelector('.kp'); A.match(await t('.kp'), /33,00/); await foto('5-dono');
  await clica('[data-v=vendas]'); await g.waitForSelector('td:has-text("desistiu")'); await foto('5b-vendas'); await clica('[data-v=produtos]'); await foto('5c-produtos'); await clica('[data-v=novo][data-a=edita]'); await g.fill('#pn', 'Água de coco'); await g.fill('#pp', '8'); await g.fill('#pk', '3,5'); await g.fill('#pc', 'Sucos'); await g.fill('#pe', '10'); await g.setInputFiles('#foto', path.join(__dirname, '../src/icone.png')); await g.waitForSelector('#prev img'); await clica('#f-prod .cobrar'); await g.waitForSelector('text=Produto salvo');
  await clica('[data-v=ajustes]'); await g.waitForSelector('text=Você usa a versão 0.3.1'); await foto('5d-ajustes'); await clica('[data-v=equipe]'); await clica('[data-v=novo][data-a=pessoaed]'); await g.fill('#u-n', 'Ana'); await g.fill('#u-k', '1111'); await clica('#f-pessoa .cobrar'); await g.waitForSelector('.pag >> text=Ana');
  await clica('.quem button:has-text("Sair")'); await clica('button:has-text("Ana")'); await g.keyboard.type('1111'); await foto('6-pin'); await g.keyboard.press('Enter'); await g.waitForSelector('.venda'); A.equal(await g.locator('nav button:has-text("Gestão")').count(), 0);
  await clica('.tabs button:has-text("Sucos")'); A.ok(await g.locator('.p img').first().evaluate(async i => { await i.decode(); return i.naturalWidth > 0; }));
  A.match((await g.evaluate(() => window.caixa.pedir('painel'))).erro, /Só o dono/); A.match((await g.evaluate(() => window.caixa.pedir('copiarPara'))).erro, /Só o dono/); A.equal(await g.evaluate(() => typeof require + typeof process), 'undefinedundefined');
  await clica('.p'); await g.waitForSelector('.it'); await clica('nav button:has-text("Estoque")'); await foto('8-estoque'); await g.evaluate(() => { document.documentElement.dataset.tema = 'escuro'; }); await foto('9-escuro'); A.deepEqual(g.erros, []);
  a.process().kill('SIGKILL'); await new Promise(r => setTimeout(r, 800)); fs.rmSync(path.join(pasta, 'SingletonLock'), { force: true }); // simula queda de energia
  [a, g] = await liga(); await clica('button:has-text("Ana")'); await g.keyboard.type('1111'); await g.keyboard.press('Enter'); await g.waitForSelector('.it'); A.match(await t('.tot'), /8,00/); // a conta continua lá
  await clica('.pe .cobrar'); await clica('dialog [data-v=dinheiro]'); await clica('dialog button:has-text("Valor certo")'); await clica('dialog button:has-text("Próxima")');
  await clica('.quem button:has-text("Caixa")'); await clica('dialog button:has-text("Fechar o caixa")'); await g.fill('#z-v', '127'); await clica('#f-fechar .cobrar'); await g.waitForSelector('text=Caixa fechado'); A.match(await t('dialog .big'), /1,00/); await foto('7-fechado'); await clica('dialog .cobrar'); await g.waitForSelector('#f-abrir');
  A.deepEqual(g.erros, []); A.ok(fs.readdirSync(path.join(pasta, 'dados/backups')).length >= 1); A.ok(!fs.existsSync(path.join(pasta, 'erros.log')));
  await a.close(); console.log('Programa testado do começo ao fim: tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
