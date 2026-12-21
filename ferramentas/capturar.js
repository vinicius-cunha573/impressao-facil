// Roteiro de teste (só desenvolvimento): abre o app com dados de exemplo,
// percorre as telas e salva capturas em PNG.
// Uso: xvfb-run -a npx electron ferramentas/capturar.js <pasta-saida> [roteiro.json]
// O roteiro é uma lista de passos: {"js": "código no app"}, {"esperar": ms}, {"foto": "nome"}.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');

const args = process.argv.slice(process.argv.findIndex((a) => /capturar\.js$/.test(a)) + 1);
const saida = path.resolve(args[0] || 'capturas');
const roteiroArq = args[1];
process.on('uncaughtException', (e) => { console.error('ERRO:', e); process.exit(1); });
fs.mkdirSync(saida, { recursive: true });

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'impressao-facil-'));
process.env.IMPRESSAO_FACIL_DADOS = process.env.IMPRESSAO_FACIL_DADOS || path.join(base, 'biblioteca');
process.env.IMPRESSAO_FACIL_IMPRESSORA_FALSA = process.env.IMPRESSAO_FACIL_IMPRESSORA_FALSA || 'EPSON L1250 Series';
process.env.IMPRESSAO_FACIL_PDF_DIR = process.env.IMPRESSAO_FACIL_PDF_DIR || path.join(saida, 'pdf');
process.env.IMPRESSAO_FACIL_ESTADO_FALSO = path.join(base, 'estado.json');
process.env.IMPRESSAO_FACIL_TESTE = '1';
fs.writeFileSync(process.env.IMPRESSAO_FACIL_ESTADO_FALSO, JSON.stringify({ auto: true }));

// Fotos de exemplo: PNGs A4 (proporção) de cores diferentes com um círculo.
function png(w, h, cor, cor2) {
  const linhas = [];
  const cx = w / 2, cy = h / 2, r = w * 0.38;
  for (let y = 0; y < h; y++) {
    const l = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) {
      const dentro = (x - cx) ** 2 + (y - cy) ** 2 < r * r;
      const c = dentro ? cor2 : cor;
      l[1 + x * 3] = c[0]; l[2 + x * 3] = c[1]; l[3 + x * 3] = c[2];
    }
    linhas.push(l);
  }
  const dados = zlib.deflateSync(Buffer.concat(linhas));
  const crcTab = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTab[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTab[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const bloco = (tipo, d) => { const t = Buffer.from(tipo); const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, d]))); return Buffer.concat([len, t, d, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', dados), bloco('IEND', Buffer.alloc(0))]);
}
const exemplos = path.join(base, 'exemplos');
fs.mkdirSync(exemplos);
[['Papai Noel', [246, 210, 207], [200, 40, 40]], ['Árvore de Natal', [211, 236, 214], [30, 120, 60]], ['Presépio', [239, 227, 201], [150, 110, 40]], ['Boneco de neve', [214, 230, 246], [60, 110, 180]]]
  .forEach(([nome, c1, c2]) => fs.writeFileSync(path.join(exemplos, nome + '.png'), png(210, 297, c1, c2)));
fs.writeFileSync(path.join(exemplos, 'leia-me.txt'), 'não é foto');
process.env.IMPRESSAO_FACIL_EXEMPLOS = exemplos;

const PADRAO = [
  { esperar: 1200 },
  { foto: '01-inicio-vazio' },
  { js: "document.querySelector('[data-acao=novaPasta]').click()" },
  { esperar: 200 },
  { js: "const c=document.getElementById('nomePasta'); c.value='Fotos natalinas redondas'; c.dispatchEvent(new Event('input',{bubbles:true})); c.form.requestSubmit()" },
  { esperar: 600 },
  { js: "window.api.importar(window.__estado.pasta, [process_exemplos]).then(()=>{})" },
  { esperar: 300 },
  { js: "document.querySelector('[data-acao=novaPasta]').click()" },
  { esperar: 200 },
  { js: "const c=document.getElementById('nomePasta'); c.value='Aniversários'; c.dispatchEvent(new Event('input',{bubbles:true})); c.form.requestSubmit()" },
  { esperar: 600 },
  { js: "document.querySelector('.pasta').click()" },
  { esperar: 800 },
  { foto: '02-fotos' },
  { js: "document.querySelectorAll('.foto')[0].click(); document.querySelectorAll('.foto')[2].click(); document.querySelectorAll('.foto')[1].click();" },
  { esperar: 300 },
  { foto: '03-fotos-escolhidas' },
  { js: "document.querySelector('[data-acao=irPedido]').click()" },
  { esperar: 500 },
  { js: "const c=document.querySelectorAll('.qtd-campo')[1]; c.focus(); c.value='3'; c.dispatchEvent(new Event('input',{bubbles:true})); c.blur(); document.querySelectorAll('[data-acao=mais]')[0].click();" },
  { esperar: 300 },
  { foto: '04-pedido' },
  { js: "document.querySelector('[data-acao=irPrev]').click()" },
  { esperar: 800 },
  { js: "const f=window.__estado.bib.fotos.find(x=>x.id===window.__estado.foco); f.ajuste={s:0.8,x:6,y:-10,r:12}; window.api.salvarAjuste(f.id,f.ajuste); document.querySelector('[data-acao=focar]').click();" },
  { esperar: 600 },
  { foto: '05-como-vai-sair' },
  { js: "document.querySelector('[data-acao=irImp]').click()" },
  { esperar: 600 },
  { foto: '06-fila' },
  { js: "document.querySelector('[data-acao=imprimir]').click()" },
  { esperar: 2500 },
  { foto: '07-imprimindo' },
  { estado: { estado: 'sem-papel', temTrabalho: true, trabalhoComErro: true, mensagem: 'A impressora está sem papel.' } },
  { esperar: 9000 },
  { foto: '08-sem-papel' },
  // Papel reposto, mas o Windows ainda mostra o aviso antigo por alguns segundos:
  // o app deve tirar a folha parada da fila, mandar de novo e seguir sem perguntar nada.
  { js: "document.querySelector('[data-acao=imprimir]').click()" },
  { esperar: 3000 },
  { foto: '09-continuando' },
  { estado: { auto: true } },
  { esperar: 15000 },
  { foto: '10-fim' }
];

app.on('browser-window-created', (_e, w) => {
  if (global.__janelaPrincipal) return;
  global.__janelaPrincipal = w;
  w.webContents.once('did-finish-load', async () => {
    const passos = roteiroArq ? JSON.parse(fs.readFileSync(roteiroArq, 'utf8')) : PADRAO;
    const log = [];
    w.webContents.on('console-message', (ev) => log.push(String((ev && ev.message) || '')));
    try {
      for (const p of passos) {
        if (p.esperar) await new Promise((r) => setTimeout(r, p.esperar));
        if (p.estado) fs.writeFileSync(process.env.IMPRESSAO_FACIL_ESTADO_FALSO, JSON.stringify(p.estado));
        if (p.js) {
          const codigo = p.js.replace('process_exemplos', JSON.stringify(exemplos));
          await w.webContents.executeJavaScript('(async()=>{' + codigo + '})()');
        }
        if (p.foto) {
          const img = await w.webContents.capturePage();
          fs.writeFileSync(path.join(saida, p.foto + '.png'), img.toPNG());
        }
      }
    } catch (e) {
      log.push('ERRO NO ROTEIRO: ' + e.message);
    }
    fs.writeFileSync(path.join(saida, 'console.txt'), log.join('\n'));
    app.exit(0);
  });
});

require('../src/main/main.js');
app.whenReady().then(() => {
  const w = global.__janelaPrincipal;
  if (w) w.setSize(1366, 860);
});
