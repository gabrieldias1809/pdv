// Publica versões de mentira num servidor local e confere se o programa se atualiza,
// recusa pacote falso e volta atrás quando a versão nova não abre.
'use strict';
const { _electron } = require('playwright-core'), A = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto'), { spawnSync } = require('node:child_process');
const raiz = path.join(__dirname, '..'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'pdva-')), pasta = path.join(d, 'dados'), web = path.join(d, 'web'), prog = path.join(d, 'programa');
// Cópia do programa com uma chave de teste no lugar da verdadeira.
fs.cpSync(path.join(raiz, 'src'), path.join(prog, 'src'), { recursive: true }); fs.copyFileSync(path.join(raiz, 'package.json'), path.join(prog, 'package.json')); fs.cpSync(path.join(raiz, 'construir'), path.join(prog, 'construir'), { recursive: true }); fs.symlinkSync(path.join(raiz, 'node_modules'), path.join(prog, 'node_modules'));
const par = () => crypto.generateKeyPairSync('ed25519'), K = par(), chave = path.join(d, 'k.pem'); fs.writeFileSync(chave, K.privateKey.export({ type: 'pkcs8', format: 'pem' })); fs.writeFileSync(path.join(prog, 'src/chave-publica.js'), 'module.exports = `' + K.publicKey.export({ type: 'spki', format: 'pem' }) + '`;');
const publica = (v, muda) => { const f = path.join(d, 'f' + v); fs.cpSync(path.join(prog, 'src'), f, { recursive: true }); muda(f); const r = spawnSync(process.execPath, [path.join(prog, 'construir/publicar.mjs'), chave, 'Novidade ' + v], { env: { ...process.env, FONTE: f, VERSAO: v, SAIDA: web }, encoding: 'utf8' }); A.equal(r.status, 0, r.stderr); };
const srv = http.createServer((q, r) => { try { r.end(fs.readFileSync(path.join(web, path.basename(q.url)))); } catch { r.statusCode = 404; r.end(); } });
srv.listen(0, '127.0.0.1', async () => {
  try {
    const env = { ...process.env, PDV_PASTA: pasta, PDV_ATUALIZACAO: `http://127.0.0.1:${srv.address().port}/` }, limpa = () => { for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) fs.rmSync(path.join(pasta, f), { force: true }); };
    const liga = async () => { limpa(); const a = await _electron.launch({ args: ['--no-sandbox', prog], env }), g = await a.firstWindow(); g.setDefaultTimeout(8000); return [a, g]; }, pede = (g, n, ...x) => g.evaluate(([n, x]) => window.caixa.pedir(n, ...x), [n, x]), troca = (f, a, b) => { const s = fs.readFileSync(f, 'utf8'); A.ok(s.includes(a)); fs.writeFileSync(f, s.replace(a, b)); };
    let [a, g] = await liga(); await g.waitForSelector('#f-instalar'); await pede(g, 'instalar', { bar: 'Bar', nome: 'Zé', pin: '1234', exemplos: true });
    A.match((await pede(g, 'procurarAtualizacao')).erro, /internet/);
    publica('0.9.0', f => troca(path.join(f, 'ui/telas.js'), "['vender', 'Vender'", "['vender', 'Venda nova'"));
    const p = path.join(web, 'atualizacao-0.9.0.caixa'), bom = fs.readFileSync(p), ruim = Buffer.from(bom); ruim[ruim.length - 9] ^= 1; fs.writeFileSync(p, ruim); A.ok((await pede(g, 'procurarAtualizacao')).erro); // corrompido
    const fj = path.join(web, 'atualizacao.json'), ficha = JSON.parse(fs.readFileSync(fj)); fs.writeFileSync(fj, JSON.stringify({ ...ficha, assinatura: crypto.sign(null, Buffer.from(ficha.dados), par().privateKey).toString('base64') })); A.ok((await pede(g, 'procurarAtualizacao')).erro); // assinado por outro
    A.ok(!fs.existsSync(path.join(pasta, 'versoes/atual.json'))); fs.writeFileSync(p, bom); fs.writeFileSync(fj, JSON.stringify(ficha));
    A.equal((await pede(g, 'procurarAtualizacao')).ok.tipo, 'pronta'); await g.reload(); await g.waitForSelector('text=Atualização pronta'); await a.close();
    const entra = async g => { await g.locator('.pessoas button').first().click(); await g.keyboard.type('1234'); await g.keyboard.press('Enter'); await g.waitForSelector('#lado nav'); return (await pede(g, 'estado')).ok; };
    [a, g] = await liga(); let e = await entra(g); A.equal(e.versao, '0.9.0'); A.equal(e.prods.length, 25); await g.waitForSelector('text=Venda nova'); A.ok(!fs.existsSync(path.join(pasta, 'versoes/tentando.json')));
    publica('0.9.1', f => fs.writeFileSync(path.join(f, 'principal.js'), 'process.exit(7)')); A.equal((await pede(g, 'procurarAtualizacao')).ok.versao, '0.9.1'); await a.close();
    for (let i = 0; i < 2; i++) { limpa(); A.equal(spawnSync(require('electron'), ['--no-sandbox', prog], { env, timeout: 15000 }).status, 7); }
    [a, g] = await liga(); e = await entra(g); A.equal(e.versao, '0.9.0'); A.equal((await pede(g, 'procurarAtualizacao')).ok.tipo, 'nada'); await a.close();
    console.log('Atualização testada: instala, recusa pacote falso e volta atrás se falhar'); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
