const { app, BrowserWindow, ipcMain, protocol, net, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { Biblioteca, ErroUsuario } = require('./biblioteca');
const { Config, escolherImpressora } = require('./config');
const estadoImpressora = require('./estado-impressora');
const conversor = require('./conversor');
const atualizacao = require('./atualizacao');
const { imprimirImagem } = require('./imprimir-windows');
const os = require('os');
const Layout = require('../shared/layout');
const Edicao = require('../shared/edicao');

// Resoluções enviadas ao driver para cada qualidade.
// Qualidades que o app conhece. A resolução NÃO é mandada ao driver: com a Epson isso fazia a folha
// sair encolhida. Para mudar a qualidade, cada qualidade pode usar uma impressora do Windows diferente
// (a mesma Epson instalada mais de uma vez, cada uma com sua qualidade nas Preferências de impressão).
const QUALIDADES = ['normal', 'alta', 'maxima'];

// Modo de teste (só para desenvolvimento): impressora falsa que salva cada folha como PDF
// e lê o estado da impressora de um arquivo JSON.
const TESTE = {
  impressora: process.env.IMPRESSAO_FACIL_IMPRESSORA_FALSA || '',
  pdfDir: process.env.IMPRESSAO_FACIL_PDF_DIR || '',
  estadoArquivo: process.env.IMPRESSAO_FACIL_ESTADO_FALSO || ''
};
let contadorFolhas = 0;

protocol.registerSchemesAsPrivileged([
  { scheme: 'foto', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
  { scheme: 'entrada', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);

const primeiraInstancia = app.requestSingleInstanceLock();
if (!primeiraInstancia) {
  app.quit();
  process.exit(0);
}

let janela = null;
let bib = null;
let cfg = null;
let janelaImpressao = null;
let podeFechar = false;

// Arquivos JSON pequenos (pedido em andamento e pedidos anteriores), gravados com segurança.
function caminhoExtra(nome) {
  return path.join(path.dirname(dadosDir()), nome);
}
function lerJson(nome, padrao) {
  try { return JSON.parse(fs.readFileSync(caminhoExtra(nome), 'utf8')); } catch (e) { return padrao; }
}
function gravarJson(nome, valor) {
  const arq = caminhoExtra(nome);
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(valor));
  try { fs.renameSync(tmp, arq); } catch (e) { fs.writeFileSync(arq, fs.readFileSync(tmp)); try { fs.unlinkSync(tmp); } catch (x) { /* ok */ } }
}

function dadosDir() {
  return process.env.IMPRESSAO_FACIL_DADOS || path.join(app.getPath('userData'), 'biblioteca');
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    title: 'Impressão Fácil',
    backgroundColor: '#f4f5f7',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Continua vigiando a impressora com o app minimizado ou atrás de outra janela.
      backgroundThrottling: false
    }
  });
  janela.setMenuBarVisibility(false);
  // Ao fechar, a tela confere se há impressão em andamento antes.
  janela.on('close', (e) => {
    if (podeFechar || janela.webContents.isDestroyed()) return;
    e.preventDefault();
    janela.webContents.send('pedido-fechar');
  });
  janela.once('ready-to-show', () => {
    if (process.env.IMPRESSAO_FACIL_TESTE !== '1') janela.maximize();
    janela.show();
    atualizacao.inicioOk();
  });
  // Nada de abrir sites ou trocar de página dentro do app.
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  janela.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

// Responde à tela no formato { ok, valor } ou { ok:false, erro }, com mensagens em português.
function tratar(nome, fn) {
  ipcMain.handle(nome, async (_e, ...args) => {
    try {
      return { ok: true, valor: await fn(...args) };
    } catch (e) {
      const msg = e instanceof ErroUsuario ? e.message : 'Algo deu errado: ' + (e && e.message ? e.message : String(e));
      if (!(e instanceof ErroUsuario)) console.error(nome, e);
      return { ok: false, erro: msg };
    }
  });
}

async function listarImpressoras() {
  const alvo = janela && !janela.isDestroyed() ? janela.webContents : null;
  if (!alvo) return [];
  if (TESTE.impressora) return TESTE.impressora.split(',').map((n, i) => ({ name: n.trim(), displayName: n.trim(), isDefault: i === 0 }));
  const lista = await alvo.getPrintersAsync();
  return lista.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
}

async function impressoraAtual() {
  const lista = await listarImpressoras();
  const escolhida = escolherImpressora(cfg.obter().impressora, lista);
  return { nome: escolhida, lista };
}

// Durante a fila, usa sempre a mesma impressora; se ela sumiu, para em vez de mandar para outra.
async function confirmarImpressora(nome) {
  if (!nome) return (await impressoraAtual()).nome;
  const lista = await listarImpressoras();
  if (!lista.some((p) => p.name === nome)) {
    throw new ErroUsuario('A impressora "' + nome + '" não aparece mais no Windows. Confira se ela está ligada e conectada.');
  }
  return nome;
}

// Abre uma janela escondida com a folha A4 da foto e espera a foto carregar.
// Com "dpi", a folha é desenhada fora da tela nessa resolução, para virar imagem.
function prepararFolha(fotoId, dpi) {
  const foto = bib.foto(fotoId);
  if (!foto) throw new ErroUsuario('Essa foto não existe mais na biblioteca.');
  const aj = Layout.normalizar(foto.ajuste);
  if (janelaImpressao && !janelaImpressao.isDestroyed()) janelaImpressao.destroy();
  const zoom = dpi ? dpi / 96 : 1;
  janelaImpressao = new BrowserWindow({
    show: false,
    width: Math.round(210 / 25.4 * 96 * zoom),
    height: Math.round(297 / 25.4 * 96 * zoom),
    useContentSize: true,
    enableLargerThanScreen: true,
    // Sem zoomFactor: o Chromium limita o zoom e a folha saía menor que a imagem (ou fora do lugar).
    // A própria folha se amplia por CSS para ocupar a janela inteira (veja folha.js, "r=1").
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: !!dpi, backgroundThrottling: false }
  });
  const w = janelaImpressao;
  if (dpi) w.setContentSize(Math.round(210 / 25.4 * 96 * zoom), Math.round(297 / 25.4 * 96 * zoom));
  return new Promise((resolve, reject) => {
    let terminou = false;
    const acabar = (erro) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(limite);
      if (erro) { if (!w.isDestroyed()) w.destroy(); reject(erro); } else resolve(w);
    };
    const limite = setTimeout(() => acabar(new ErroUsuario('A foto demorou demais para abrir.')), 30000);
    w.on('page-title-updated', (_e, titulo) => {
      if (titulo === 'pronto') acabar(null);
      if (titulo === 'erro') acabar(new ErroUsuario('Não deu para abrir o arquivo da foto. Ele pode estar estragado.'));
    });
    w.loadFile(path.join(__dirname, '..', 'renderer', 'folha.html'), {
      query: { id: fotoId, aj: JSON.stringify(aj), fm: JSON.stringify(Layout.normalizarForma(foto.forma)), ed: JSON.stringify(Edicao.normalizar(foto.edicao)), r: dpi ? '1' : '' }
    }).catch((e) => acabar(e));
  });
}

// Resolução da imagem da folha para cada qualidade (pontos por polegada).
const DPI_IMAGEM = { normal: 300, alta: 360, maxima: 450 };

// Tira a "foto" da folha desenhada fora da tela e salva como PNG numa pasta temporária.
async function folhaEmImagem(w) {
  // Espera a folha assentar no novo tamanho e pega o quadro desenhado mais recente.
  const imagem = await new Promise((resolve, reject) => {
    // Pega o último quadro só quando a folha parou de mudar (o Chromium pinta a folha grande aos pedaços,
    // e um quadro pego cedo demais sai com partes em branco).
    let ultimo = null;
    let ultimoEm = 0;
    const inicio = Date.now();
    const aoPintar = (_e, _sujo, img) => { ultimo = img; ultimoEm = Date.now(); };
    w.webContents.on('paint', aoPintar);
    w.webContents.setFrameRate(15);
    w.webContents.invalidate();
    const conferir = () => {
      if (w.isDestroyed()) { reject(new ErroUsuario('A folha fechou antes de ficar pronta.')); return; }
      const agora = Date.now();
      if (ultimo && agora - inicio > 1200 && agora - ultimoEm > 700) {
        w.webContents.removeListener('paint', aoPintar);
        resolve(ultimo);
        return;
      }
      if (agora - inicio > 25000) { reject(new ErroUsuario('A folha demorou demais para ficar pronta.')); return; }
      if (!ultimo && agora - inicio > 1000) w.webContents.invalidate();
      setTimeout(conferir, 150);
    };
    setTimeout(conferir, 150);
  });
  if (imagem.isEmpty()) throw new ErroUsuario('Não deu para preparar a folha.');
  // A imagem tem que ter a proporção do A4; se não tiver (janela cortada pelo Windows, por exemplo),
  // não manda: o app usa o outro jeito de imprimir, que sempre respeita o A4.
  const tam = imagem.getSize();
  if (Math.abs(tam.height / tam.width - 297 / 210) > 0.01) {
    throw new Error('imagem da folha com tamanho errado (' + tam.width + 'x' + tam.height + ')');
  }
  const arquivo = path.join(os.tmpdir(), 'impressao-facil-folha-' + Date.now() + '.png');
  await fs.promises.writeFile(arquivo, imagem.toPNG());
  return { arquivo, largura: imagem.getSize().width, altura: imagem.getSize().height };
}

// Anota o que aconteceu em cada folha (ajuda a descobrir problemas com a impressora).
const ultimaLeitura = {};
const limpezasFalsas = [];
function anotar(texto) {
  try {
    const arq = caminhoExtra('impressao-registro.txt');
    fs.appendFileSync(arq, new Date().toISOString() + ' ' + texto + '\n');
    const st = fs.statSync(arq);
    if (st.size > 200000) fs.writeFileSync(arq, fs.readFileSync(arq, 'utf8').slice(-100000));
  } catch (e) { /* ok */ }
}

async function imprimirFalso(w, impressora) {
  ultimaFolhaFalsa[impressora || ''] = Date.now();
  if (TESTE.pdfDir) {
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
    fs.mkdirSync(TESTE.pdfDir, { recursive: true });
    const n = fs.readdirSync(TESTE.pdfDir).filter((x) => x.endsWith('.pdf')).length + 1;
    const qual = TESTE.impressora.includes(',') ? '-' + String(impressora || '').replace(/[^a-z0-9]+/gi, '_') : '';
    fs.writeFileSync(path.join(TESTE.pdfDir, 'folha-' + String(n).padStart(3, '0') + qual + '.pdf'), pdf);
  }
  return { sucesso: true };
}

const ultimaFolhaFalsa = {};
function estadoFalso(impressora) {
  let st;
  try { st = JSON.parse(fs.readFileSync(TESTE.estadoArquivo, 'utf8')); } catch (e) { st = { estado: 'livre', temTrabalho: false, mensagem: '' }; }
  // Estado diferente para cada impressora: { "porImpressora": { "nome": {...} } }.
  if (st.porImpressora) st = st.porImpressora[impressora] || { auto: true };
  // "auto": a folha fica na fila do Windows por 1,5 s depois de enviada.
  if (st.auto) {
    const ocupada = Date.now() - (ultimaFolhaFalsa[impressora || ''] || 0) < 1500;
    st = { estado: ocupada ? 'imprimindo' : 'livre', temTrabalho: ocupada, mensagem: '' };
  }
  return st;
}

function imprimirJanela(w, impressora, mostrarJanela) {
  if (TESTE.impressora) return imprimirFalso(w, impressora);
  return new Promise((resolve) => {
    w.webContents.print({
      silent: !mostrarJanela,
      deviceName: impressora,
      printBackground: true,
      color: true,
      landscape: false,
      margins: { marginType: 'none' },
      pageSize: 'A4',
      copies: 1,
      scaleFactor: 100
    }, (sucesso, motivo) => resolve({ sucesso, motivo }));
  });
}

function registrarIpc() {
  tratar('biblioteca:listar', () => bib.listar());
  tratar('biblioteca:criarPasta', (nome) => bib.criarPasta(nome));
  tratar('biblioteca:renomearPasta', (id, nome) => bib.renomearPasta(id, nome));
  tratar('biblioteca:excluirPasta', (id) => bib.excluirPasta(id));
  tratar('biblioteca:importar', (pastaId, caminhos) => bib.importar(pastaId, caminhos));
  tratar('biblioteca:removerFotos', (ids) => bib.removerFotos(ids));
  tratar('biblioteca:moverFotos', (ids, pastaId) => bib.moverFotos(ids, pastaId));
  tratar('pedido:ler', () => lerJson('pedido-atual.json', null));
  tratar('pedido:salvar', (pedido) => { gravarJson('pedido-atual.json', pedido || null); return true; });
  tratar('historico:listar', () => lerJson('pedidos-anteriores.json', []));
  tratar('historico:adicionar', (pedido) => {
    const lista = lerJson('pedidos-anteriores.json', []);
    lista.unshift(pedido);
    gravarJson('pedidos-anteriores.json', lista.slice(0, 60));
    return true;
  });
  tratar('janela:fechar', () => { podeFechar = true; setTimeout(() => app.quit(), 0); return true; });
  tratar('biblioteca:salvarAjuste', (id, aj) => bib.salvarAjuste(id, aj));
  tratar('biblioteca:salvarForma', (id, forma, aj) => bib.salvarForma(id, forma, aj));
  tratar('biblioteca:salvarEdicao', (id, ed) => bib.salvarEdicao(id, ed));
  tratar('biblioteca:escolherArquivos', async () => {
    const r = await dialog.showOpenDialog(janela, {
      title: 'Escolha as fotos',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Fotos e arquivos do Corel, PDF, TIFF, Photoshop', extensions: conversor.TODOS.map((e) => e.slice(1)) },
        { name: 'Todos os arquivos', extensions: ['*'] }
      ]
    });
    return r.canceled ? [] : r.filePaths;
  });
  tratar('biblioteca:abrirPastaDados', () => shell.openPath(dadosDir()));

  tratar('config:obter', () => cfg.obter());
  tratar('config:salvar', (parcial) => cfg.salvar(parcial));

  tratar('impressora:listar', () => impressoraAtual());
  tratar('impressora:estado', async (impressora, documento) => {
    const nome = impressora || (await impressoraAtual()).nome;
    const st = TESTE.estadoArquivo ? Object.assign({ suportado: true }, estadoFalso(nome)) : await estadoImpressora.consultar(nome, documento);
    // Anota no registro toda leitura com problema (só quando muda), para entender paradas.
    const linha = st.estado === 'livre' || st.estado === 'imprimindo' ? '' : st.estado + ' ' + (st.detalhe || st.mensagem || '');
    if (linha && ultimaLeitura[nome] !== linha) anotar('estado impressora="' + nome + '"' + (documento ? ' folha ' + documento : '') + ': ' + linha);
    ultimaLeitura[nome] = linha;
    return Object.assign({ impressora: nome }, st);
  });
  tratar('impressora:limparFilaApp', async (motivo, impressora) => {
    const r = TESTE.estadoArquivo ? { tirou: 0, resta: 0 } : await estadoImpressora.limparDoApp(impressora);
    anotar('limpar fila do app (' + String(motivo || '') + '): tirou=' + r.tirou + ' resta=' + r.resta + (r.falhou ? ' falhou' : ''));
    if (TESTE.estadoArquivo) limpezasFalsas.push(String(motivo || ''));
    return r;
  });
  tratar('teste:limpezas', () => limpezasFalsas.slice());
  tratar('registro:anotar', (texto) => { anotar(String(texto || '').slice(0, 500)); return true; });
  tratar('atualizacao:versao', () => atualizacao.VERSAO);
  tratar('atualizacao:procurar', () => atualizacao.procurar());
  tratar('atualizacao:instalar', () => atualizacao.instalar());
  tratar('atualizacao:reiniciar', () => { podeFechar = true; setTimeout(() => atualizacao.reiniciar(), 100); return true; });
  tratar('impressora:cancelarFolha', async (impressora, documento) => {
    if (TESTE.estadoArquivo) return true;
    return estadoImpressora.cancelar(impressora, documento);
  });
  if (process.env.IMPRESSAO_FACIL_TESTE === '1') {
    // Só para os testes automáticos: gera a imagem da folha como ela iria para a impressora.
    tratar('teste:folhaEmImagem', async (fotoId, qualidade) => {
      const w = await prepararFolha(fotoId, DPI_IMAGEM[qualidade] || DPI_IMAGEM.alta);
      try { return await folhaEmImagem(w); } finally { if (!w.isDestroyed()) w.destroy(); }
    });
  }
  // Com duas impressoras, as folhas são preparadas uma de cada vez (a janela escondida é uma só).
  let vezDaFolha = Promise.resolve();
  tratar('impressora:imprimirFolha', (fotoId, qualidade, impressora) => {
    const p = vezDaFolha.then(() => imprimirFolha(fotoId, qualidade, impressora));
    vezDaFolha = p.catch(() => {});
    return p;
  });
  async function imprimirFolha(fotoId, qualidade, impressora) {
    const c = cfg.obter();
    const daQualidade = QUALIDADES.includes(qualidade) ? c.impressoraQualidade[qualidade] : '';
    // A impressora escolhida para a foto vale mais que a de Configurações.
    const nome = await confirmarImpressora(impressora || daQualidade);
    if (!nome) throw new ErroUsuario('Nenhuma impressora encontrada. Ligue a impressora e confira em Configurações.');
    let w = null;
    contadorFolhas += 1;
    // O Windows mostra este nome na fila de impressão: um nome único por folha
    // deixa o app acompanhar só a própria folha.
    const documento = 'ImpressaoFacil-' + Date.now().toString(36) + '-' + contadorFolhas;
    // No Windows, sem a janela da impressora: a folha vira imagem e vai com a qualidade escolhida.
    if (process.platform === 'win32' && !TESTE.impressora && !c.mostrarJanela) {
      let img = null;
      try {
        w = await prepararFolha(fotoId, DPI_IMAGEM[qualidade] || DPI_IMAGEM.alta);
        img = await folhaEmImagem(w);
        if (!w.isDestroyed()) w.destroy();
        const r = await imprimirImagem(img.arquivo, nome, qualidade, documento);
        anotar('folha ' + documento + ' impressora="' + nome + '" qualidade=' + qualidade + ' imagem=' + img.largura + 'x' + img.altura +
          (r.sucesso ? ' ok driver=' + r.qualidadeDriver + ' opcoes=' + r.disponiveis : ' ERRO ' + r.motivo));
        if (r.sucesso) return { impressora: nome, documento, qualidadeDriver: r.qualidadeDriver };
        if (/IMPRESSORA-NAO-ENCONTRADA/.test(r.motivo)) throw new ErroUsuario('A impressora "' + nome + '" não foi encontrada no Windows.');
        // Se esse jeito falhar, tenta o jeito simples logo abaixo.
      } catch (e) {
        if (e instanceof ErroUsuario && /não foi encontrada/.test(e.message)) throw e;
        anotar('folha ' + documento + ' falhou pelo jeito novo: ' + (e && e.message));
      } finally {
        if (w && !w.isDestroyed()) w.destroy();
        if (img) fs.promises.unlink(img.arquivo).catch(() => {});
      }
    }
    try {
      w = await prepararFolha(fotoId);
      await w.webContents.executeJavaScript('document.title = ' + JSON.stringify(documento));
      const r = await imprimirJanela(w, nome, c.mostrarJanela);
      if (!r.sucesso) {
        if (r.motivo === 'cancelled') throw new ErroUsuario('A impressão foi cancelada.');
        throw new ErroUsuario('A impressora não aceitou a folha (' + (r.motivo || 'motivo desconhecido') + ').');
      }
      return { impressora: nome, documento };
    } finally {
      if (w && !w.isDestroyed()) w.destroy();
    }
  }
}

app.on('second-instance', () => {
  if (janela) {
    if (janela.isMinimized()) janela.restore();
    janela.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  bib = new Biblioteca(dadosDir(), { converter: conversor.converter, convertiveis: Object.keys(conversor.CONVERTER) });
  conversor.registrarProtocolo();
  cfg = new Config(path.dirname(dadosDir()));
  protocol.handle('foto', async (req) => {
    const id = new URL(req.url).hostname;
    const caminho = bib.caminhoFoto(id);
    if (!caminho) return new Response('não encontrada', { status: 404 });
    // Liberado para <canvas> (recorte e apagar fundo leem os pixels da foto).
    const r = await net.fetch(pathToFileURL(caminho).toString());
    const cab = { 'access-control-allow-origin': '*' };
    const tipo = r.headers.get('content-type');
    if (tipo) cab['content-type'] = tipo;
    return new Response(r.body, { status: r.status, headers: cab });
  });
  registrarIpc();
  criarJanela();
});

app.on('window-all-closed', () => app.quit());
