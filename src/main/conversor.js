// Transforma arquivos que não são fotos comuns (PDF, TIFF, Photoshop, HEIC, SVG e arquivos do Corel)
// em imagens que o app consegue mostrar e imprimir.
// - PDF, TIFF, PSD, HEIC e SVG: abertos numa janela escondida do próprio app (sem internet, sem Node).
// - CDR, CMX, EPS e AI antigos: o CorelDRAW instalado no computador salva uma cópia em PDF,
//   e o app abre esse PDF.
const { BrowserWindow, protocol } = require('electron');
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ErroUsuario } = require('./biblioteca');

// Formatos que o app mostra direto.
const NATIVOS = ['.jpg', '.jpeg', '.jfif', '.png', '.bmp', '.gif', '.webp', '.avif'];
// Formatos que precisam ser transformados, e como.
const CONVERTER = {
  '.pdf': 'pdf', '.ai': 'pdf',
  '.tif': 'tiff', '.tiff': 'tiff',
  '.psd': 'psd',
  '.heic': 'heic', '.heif': 'heic',
  '.svg': 'svg',
  '.cdr': 'corel', '.cdt': 'corel', '.cmx': 'corel', '.eps': 'corel'
};
const TODOS = NATIVOS.concat(Object.keys(CONVERTER));

const arquivosEntrada = new Map();
let janela = null;
let fechar = null;
let fila = Promise.resolve();

function registrarProtocolo() {
  protocol.handle('entrada', async (req) => {
    const token = new URL(req.url).host;
    const caminho = arquivosEntrada.get(token);
    if (!caminho) return new Response('', { status: 404 });
    const dados = await fs.promises.readFile(caminho);
    return new Response(dados, { headers: { 'content-type': 'application/octet-stream', 'access-control-allow-origin': '*' } });
  });
}

function abrirJanela() {
  clearTimeout(fechar);
  if (janela && !janela.isDestroyed()) return Promise.resolve(janela);
  janela = new BrowserWindow({
    show: false, width: 400, height: 400,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  janela.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.error('conversor:', e.message); });
  const w = janela;
  return w.loadFile(path.join(__dirname, '..', 'renderer', 'conversor', 'conversor.html')).then(() => w);
}

function fecharDepois() {
  clearTimeout(fechar);
  fechar = setTimeout(() => { if (janela && !janela.isDestroyed()) janela.destroy(); janela = null; }, 60000);
}

async function naJanela(tipo, caminho) {
  const token = crypto.randomUUID().replace(/-/g, '');
  arquivosEntrada.set(token, caminho);
  try {
    const w = await abrirJanela();
    const espera = new Promise((_r, rej) => setTimeout(() => rej(new ErroUsuario('demorou demais para abrir')), 180000));
    const r = await Promise.race([
      w.webContents.executeJavaScript('converter(' + JSON.stringify(tipo) + ', ' + JSON.stringify('entrada://' + token + '/') + ')'),
      espera
    ]);
    if (!r || r.erro) throw new ErroUsuario(r && r.erro ? r.erro : 'não deu para abrir');
    return r.paginas.map((p) => ({ buffer: Buffer.from(p.slice(p.indexOf(',') + 1), 'base64'), ext: p.startsWith('data:image/jpeg') ? '.jpg' : '.png' }));
  } finally {
    arquivosEntrada.delete(token);
    fecharDepois();
  }
}

// Pede ao CorelDRAW (se estiver instalado) uma cópia do arquivo em PDF.
const SCRIPT_COREL = [
  "$ErrorActionPreference = 'Stop'",
  '$entrada = $env:IF_ENTRADA',
  '$saida = $env:IF_SAIDA',
  '$jaAberto = @(Get-Process -Name CorelDRW -ErrorAction SilentlyContinue).Count -gt 0',
  'try { $corel = New-Object -ComObject CorelDRAW.Application } catch { Write-Output "SEM-COREL"; exit 3 }',
  'try {',
  '  $doc = $null',
  '  try { $doc = $corel.OpenDocument($entrada) } catch {',
  '    $doc = $corel.CreateDocument()',
  '    $doc.ActiveLayer.Import($entrada)',
  '  }',
  '  try { $doc.PublishToPDF($saida) } finally { try { $doc.Close() } catch {} }',
  '} finally {',
  '  if (-not $jaAberto) { try { $corel.Quit() } catch {} }',
  '}',
  'Write-Output "OK"'
].join('\n');

function viaCorel(caminho) {
  if (process.platform !== 'win32') {
    return Promise.reject(new ErroUsuario('é um arquivo do Corel e só dá para abrir no Windows com o CorelDRAW instalado'));
  }
  const saida = path.join(os.tmpdir(), 'impressao-facil-' + crypto.randomUUID() + '.pdf');
  const script = Buffer.from(SCRIPT_COREL, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', script], {
      windowsHide: true, timeout: 240000,
      env: Object.assign({}, process.env, { IF_ENTRADA: caminho, IF_SAIDA: saida })
    }, (erro, stdout) => {
      const txt = String(stdout || '');
      if (txt.includes('SEM-COREL')) { reject(new ErroUsuario('é um arquivo do Corel, e o CorelDRAW não foi encontrado neste computador. Abra no Corel e salve como JPG ou PDF')); return; }
      if (erro || !fs.existsSync(saida)) { reject(new ErroUsuario('o CorelDRAW não conseguiu abrir este arquivo. Abra no Corel e salve como JPG ou PDF')); return; }
      resolve(saida);
    });
  });
}

// Uma conversão por vez (o Corel e a janela escondida não gostam de várias juntas).
function converter(caminho, ext) {
  const tipo = CONVERTER[ext];
  const tarefa = fila.then(async () => {
    if (!tipo) throw new ErroUsuario('não é um tipo de arquivo que o app aceita');
    if (tipo !== 'corel') {
      try {
        return await naJanela(tipo, caminho);
      } catch (e) {
        // Arquivos .ai antigos não são PDF por dentro: tenta pelo Corel.
        if (ext !== '.ai' || process.platform !== 'win32') throw e;
      }
    }
    const pdf = await viaCorel(caminho);
    try { return await naJanela('pdf', pdf); } finally { fs.promises.unlink(pdf).catch(() => {}); }
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

module.exports = { NATIVOS, CONVERTER, TODOS, converter, registrarProtocolo, SCRIPT_COREL };
