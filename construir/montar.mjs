// Monta o programa de Windows. Uso: node construir/montar.mjs <electron-win32-x64.zip> <pasta do NSIS>
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync as roda } from 'node:child_process';
import { createPackage } from '@electron/asar'; import * as R from 'resedit';
const [zip, nsis] = process.argv.slice(2).map(x => path.resolve(x)), raiz = path.resolve(import.meta.dirname, '..'), sai = path.join(raiz, 'saida'), win = path.join(sai, 'win'), tmp = path.join(sai, 'src');
const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json')));
fs.rmSync(sai, { recursive: true, force: true }); fs.mkdirSync(win, { recursive: true }); roda('unzip', ['-q', zip, '-d', win]);
fs.cpSync(path.join(raiz, 'src'), path.join(tmp, 'src'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'caixa-do-bar', productName: 'Caixa do Bar', version, main: 'src/inicio.js' }));
fs.rmSync(path.join(win, 'resources/default_app.asar'), { force: true }); await createPackage(tmp, path.join(win, 'resources/app.asar'));
for (const f of fs.readdirSync(path.join(win, 'locales'))) if (!['pt-BR.pak', 'en-US.pak'].includes(f)) fs.rmSync(path.join(win, 'locales', f));
const exe = R.NtExecutable.from(fs.readFileSync(path.join(win, 'electron.exe')), { ignoreCert: true }), res = R.NtExecutableResource.from(exe), ico = R.Data.IconFile.from(fs.readFileSync(path.join(raiz, 'construir/icone.ico')));
const g = R.Resource.IconGroupEntry.fromEntries(res.entries)[0]; R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i => i.data));
const v = R.Resource.VersionInfo.fromEntries(res.entries)[0], l = v.getAllLanguagesForStringValues()[0], n = version.split('.').map(Number);
v.setFileVersion(...n, 0, l.lang); v.setProductVersion(...n, 0, l.lang); v.setStringValues(l, { ProductName: 'Caixa do Bar', FileDescription: 'Caixa do Bar', InternalName: 'Caixa do Bar', OriginalFilename: 'Caixa do Bar.exe', CompanyName: '', LegalCopyright: '' }); v.outputToResourceEntries(res.entries);
res.outputResource(exe); fs.writeFileSync(path.join(win, 'Caixa do Bar.exe'), Buffer.from(exe.generate())); fs.rmSync(path.join(win, 'electron.exe'));
const alvo = path.join(sai, 'Instalar Caixa do Bar.exe');
roda(path.join(nsis, 'Bin/makensis'), ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSAO=${version}`, `-DSAIDA=${alvo}`, `-DPASTA=${win}`, `-DICONE=${path.join(raiz, 'construir/icone.ico')}`, path.join(raiz, 'construir/instalador.nsi')], { env: { ...process.env, NSISDIR: nsis }, stdio: 'inherit' });
console.log(alvo, (fs.statSync(alvo).size / 1e6).toFixed(1) + ' MB');
