// Processo principal: cria a janela, guarda o banco e atende os pedidos da tela.
'use strict';
const { app, BrowserWindow, ipcMain, protocol, dialog, Menu, session, clipboard } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const { Banco, Aviso } = require('./banco.js'), atualizar = require('./atualizar.js'), { Celular } = require('./celular.js');

app.commandLine.appendSwitch('disable-component-update'); // a única coisa buscada na internet é a atualização do programa
const ORIGEM = 'caixa://app', UI = path.join(__dirname, 'ui');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; base-uri 'none'; form-action 'none'";
protocol.registerSchemesAsPrivileged([{ scheme: 'caixa', privileges: { standard: true, secure: true } }]);
let janela, banco, celular, vivo = false; // vivo: a tela abriu e conversou com o banco
const registra = e => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'erros.log'), new Date().toISOString() + ' ' + (e?.stack || e) + '\n'); } catch { /* disco cheio */ } };
process.on('uncaughtException', registra); process.on('unhandledRejection', registra);

app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
app.whenReady().then(inicia);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { celular?.descer(); try { banco?.fechar(); } catch { /* já fechado */ } });

function inicia() {
  Menu.setApplicationMenu(null);
  try { banco = new Banco(path.join(app.getPath('userData'), 'dados')); banco.novaVersao(global.PDV.versao); banco.backupDoDia(); }
  catch (e) {
    registra(e); if (!banco) { dialog.showErrorBox('Caixa do Bar', 'Não consegui abrir os dados.\n\n' + e.message + '\n\nOs arquivos estão em:\n' + path.join(app.getPath('userData'), 'dados')); return app.quit(); }
  }
  celular = new Celular(banco, registra); if (celular.ativo()) celular.subir().catch(registra);
  protocol.handle('caixa', async req => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const arq = /^\/foto\/[0-9a-f]{16}\.jpg$/.test(p) ? path.join(banco.imagens, path.basename(p)) : path.join(UI, path.normalize(p));
    if (!arq.startsWith(UI + path.sep) && !arq.startsWith(banco.imagens + path.sep)) return new Response('', { status: 403 });
    try { return new Response(await fs.promises.readFile(arq), { headers: { 'content-type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } }); }
    catch { return new Response('', { status: 404 }); }
  });
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  janela = new BrowserWindow({ width: 1280, height: 800, minWidth: 720, minHeight: 560, show: false, backgroundColor: '#ffffff', title: 'Caixa do Bar', icon: path.join(__dirname, 'icone.png'),
    webPreferences: { preload: path.join(__dirname, 'ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged, spellcheck: false } });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', e => e.preventDefault());
  janela.webContents.on('before-input-event', (_e, t) => { if (t.type === 'keyDown' && t.key === 'F11') janela.setFullScreen(!janela.isFullScreen()); });
  janela.once('ready-to-show', () => { janela.maximize(); janela.show(); });
  janela.loadURL(ORIGEM + '/index.html');
  const olha = () => atualizar.procurar().catch(() => { /* sem internet: tenta mais tarde */ }); const tudo = () => { olha(); renova().catch(() => {}); }; setTimeout(tudo, 8000); setInterval(tudo, 4 * 36e5);
}

const renova = async () => banco.licencaDaLista(await atualizar.licencas(t => banco.acertaRelogio(t))); // licença renovada pela internet
const especiais = {
  async buscarLicenca() { banco.chamar('usuarios'); try { await renova(); } catch (e) { registra(e); throw new Aviso('Não achei uma licença na internet. Cole o texto que você recebeu.'); } return banco.licenca(); },
  async copiarCodigo() { banco.chamar('usuarios'); clipboard.writeText(banco.licenca().codigo); return true; },
  async colar() { banco.chamar('usuarios'); return clipboard.readText().slice(0, 2000); },
  async planilha() {
    const txt = banco.chamar('planilha'), r = await dialog.showSaveDialog(janela, { title: 'Salvar vendas em planilha', defaultPath: 'vendas.csv', filters: [{ name: 'Planilha', extensions: ['csv'] }] });
    if (r.canceled) return null; fs.writeFileSync(r.filePath, txt); return r.filePath;
  },
  async celular(acao) { // ver, ligar, desligar ou trocar o QR code
    banco.chamar('usuarios'); if (acao === 'ligar') await celular.ligar(); if (acao === 'desligar') await celular.desligar(); if (acao === 'trocar') celular.trocarChave();
    const s = celular.situacao(); if (acao === 'ligar' && !s.ligado) { registra('celular: ' + s.erro); throw new Aviso('Não consegui ligar o painel. Reinicie o computador e tente de novo.'); } return s;
  },
  async procurarAtualizacao() { banco.chamar('usuarios'); try { return await atualizar.procurar(); } catch (e) { registra(e); throw new Aviso('Não consegui procurar agora. Confira a internet e tente mais tarde.'); } },
  async atualizarPorArquivo() {
    banco.chamar('usuarios');
    const r = await dialog.showOpenDialog(janela, { title: 'Escolha o arquivo de atualização', filters: [{ name: 'Atualização do caixa', extensions: ['caixa'] }], properties: ['openFile'] }); if (r.canceled) return null;
    let a; try { a = atualizar.porArquivo(r.filePaths[0]); } catch (e) { registra(e); throw new Aviso('Este arquivo de atualização não é válido.'); }
    if (a === 'velha') throw new Aviso('Este arquivo não é mais novo que a versão instalada.'); if (a === 'instalador') throw new Aviso('Esta versão precisa do instalador completo.'); return atualizar.situacao();
  },
  async reiniciar() { banco.chamar('usuarios'); app.relaunch(); setTimeout(() => app.quit(), 200); return true; },
  async copiarPara() {
    banco.chamar('usuarios'); // só o dono passa daqui
    const r = await dialog.showOpenDialog(janela, { title: 'Onde salvar a cópia?', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : banco.chamar('copiarPara', [r.filePaths[0]]);
  },
  async restaurar() {
    banco.chamar('usuarios');
    const r = await dialog.showOpenDialog(janela, { title: 'Escolha o arquivo pdv.db da cópia', defaultPath: banco.backups, filters: [{ name: 'Banco do caixa', extensions: ['db'] }], properties: ['openFile'] });
    if (r.canceled) return null; banco.chamar('restaurar', [r.filePaths[0]]); return true;
  },
};
ipcMain.handle('caixa', async (ev, nome, args) => {
  if (!ev.senderFrame || !ev.senderFrame.url.startsWith(ORIGEM + '/')) return { erro: 'Pedido recusado.' };
  try { if (nome === 'estado') { const r = { ...banco.chamar('estado'), versao: global.PDV.versao, atualizacao: atualizar.situacao(), celular: !!celular.srv }; if (!vivo) { vivo = true; global.PDV.funcionou(); } return { ok: r }; } return { ok: await (Object.hasOwn(especiais, nome) ? especiais[nome](...(Array.isArray(args) ? args : [])) : banco.chamar(nome, Array.isArray(args) ? args : [])) }; }
  catch (e) { if (e instanceof Aviso) return { erro: e.message }; registra(e); return { erro: 'Algo deu errado e nada foi gravado. Tente de novo.' }; }
});
