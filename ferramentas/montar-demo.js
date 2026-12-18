// Monta a versão de teste no navegador em demo/ (o próprio app, com impressora simulada).
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const saida = path.join(raiz, 'demo');
fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(path.join(saida, 'fonts'), { recursive: true });
const r = (p) => path.join(raiz, 'src', p);
for (const f of ['app.css', 'app.js']) fs.copyFileSync(r('renderer/' + f), path.join(saida, f));
fs.copyFileSync(r('shared/layout.js'), path.join(saida, 'layout.js'));
fs.copyFileSync(r('shared/desenho.js'), path.join(saida, 'desenho.js'));
fs.copyFileSync(r('shared/edicao.js'), path.join(saida, 'edicao.js'));
for (const f of fs.readdirSync(r('renderer/fonts'))) fs.copyFileSync(r('renderer/fonts/' + f), path.join(saida, 'fonts', f));
for (const f of ['demo-api.js', 'demo.css']) fs.copyFileSync(path.join(__dirname, 'demo', f), path.join(saida, f));
let html = fs.readFileSync(r('renderer/index.html'), 'utf8');
html = html.replace(/<!doctype html>/i, '<!DOCTYPE html>')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '')
  .replace('<title>Impressão Fácil</title>', '<title>Impressão Fácil — teste no navegador</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="claude:search" content="app de impressão de fotos Epson L1250, teste com impressora simulada">')
  .replace('<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="demo.css">')
  .replace('<div id="app">', '<div class="demo-barra" id="demoBarra"></div>\n<div id="app">')
  .replace('<script src="../shared/layout.js"></script>', '<script src="layout.js"></script>\n<script src="demo-api.js"></script>')
  .replace('<script src="../shared/edicao.js"></script>', '<script src="edicao.js"></script>')
  .replace('<script src="../shared/desenho.js"></script>', '<script src="desenho.js"></script>');
if (!html.includes('demo-api.js') || !html.includes('demoBarra')) throw new Error('index.html mudou: confira montar-demo.js');
fs.writeFileSync(path.join(saida, 'index.html'), html);
console.log('demo pronta em', saida);
