// Monta o programa para Windows usando o electron.exe original, SEM modificar o .exe.
// Assim o .exe tem sempre a mesma "impressão digital" do Electron oficial, que o Windows
// já conhece, em vez de um .exe novo a cada versão (que o Controle inteligente de aplicativos pode bloquear).
// O código do app vai solto em resources/app.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const raiz = path.join(__dirname, '..');
const versao = require(path.join(raiz, 'node_modules', 'electron', 'package.json')).version;
const cache = path.join(require('os').homedir(), '.cache', 'electron');
const zip = (function procurar(dir) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) { const r = procurar(p); if (r) return r; }
    else if (n === 'electron-v' + versao + '-win32-x64.zip') return p;
  }
  return null;
})(cache);
if (!zip) throw new Error('Baixe o Electron para Windows antes (npm run pacote-windows uma vez).');
const saida = path.join(raiz, 'dist', 'ImpressaoFacil');
fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(saida, { recursive: true });
execFileSync('unzip', ['-q', zip, '-d', saida]);
fs.rmSync(path.join(saida, 'resources', 'default_app.asar'), { force: true });
fs.renameSync(path.join(saida, 'electron.exe'), path.join(saida, 'ImpressaoFacil.exe'));
// Só português e inglês: deixa o arquivo bem menor para baixar.
for (const l of fs.readdirSync(path.join(saida, 'locales'))) {
  if (!['pt-BR.pak', 'en-US.pak'].includes(l)) fs.unlinkSync(path.join(saida, 'locales', l));
}
const app = path.join(saida, 'resources', 'app');
fs.mkdirSync(app, { recursive: true });
fs.cpSync(path.join(raiz, 'src'), path.join(app, 'src'), { recursive: true });
const pkg = require(path.join(raiz, 'package.json'));
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: pkg.main, atualizacao: pkg.atualizacao }, null, 2));
const destinoZip = path.join(raiz, 'dist', 'ImpressaoFacil-Windows.zip');
fs.rmSync(destinoZip, { force: true });
execFileSync('zip', ['-qr9', destinoZip, 'ImpressaoFacil'], { cwd: path.join(raiz, 'dist') });
console.log('pronto:', destinoZip);
