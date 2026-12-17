// Atualização pelo GitHub: procura a versão mais nova publicada, baixa e deixa pronta para a
// próxima vez que o app abrir. Só o código do app é trocado; o ImpressaoFacil.exe continua o mesmo.
const { app, net } = require('electron');
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ErroUsuario } = require('./biblioteca');

const pacote = require(path.join(__dirname, '..', '..', 'package.json'));
const VERSAO = pacote.version;
const REPO = (pacote.atualizacao && pacote.atualizacao.repo) || '';
const URL_ULTIMA = process.env.IMPRESSAO_FACIL_ATUALIZACAO_URL || ('https://api.github.com/repos/' + REPO + '/releases/latest');
const NOME_PACOTE = /^impressao-facil-app-([0-9.]+)\.zip$/;

function pasta() {
  return path.join(app.getPath('userData'), 'atualizacoes');
}

function comparar(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

async function baixar(url, comoTexto) {
  const r = await net.fetch(url, { headers: { 'User-Agent': 'ImpressaoFacil/' + VERSAO, Accept: comoTexto === 'json' ? 'application/vnd.github+json' : '*/*' } });
  if (r.status === 404) throw new ErroUsuario('Ainda não há nenhuma versão publicada.');
  if (!r.ok) throw new ErroUsuario('O GitHub não respondeu (erro ' + r.status + '). Tente de novo mais tarde.');
  if (comoTexto === 'json') return r.json();
  if (comoTexto) return r.text();
  return Buffer.from(await r.arrayBuffer());
}

let ultima = null;

// Procura a versão mais nova. Responde { atual, nova, temNova, notas }.
async function procurar() {
  if (!REPO && !process.env.IMPRESSAO_FACIL_ATUALIZACAO_URL) throw new ErroUsuario('O endereço das atualizações não está configurado.');
  let info;
  try {
    info = await baixar(URL_ULTIMA, 'json');
  } catch (e) {
    if (e instanceof ErroUsuario) throw e;
    throw new ErroUsuario('Sem internet ou o GitHub não respondeu. Confira a internet e tente de novo.');
  }
  const pacoteZip = (info.assets || []).find((a) => NOME_PACOTE.test(a.name));
  const soma = (info.assets || []).find((a) => pacoteZip && a.name === pacoteZip.name + '.sha256');
  if (!pacoteZip) throw new ErroUsuario('A versão publicada não tem o arquivo do app.');
  const nova = pacoteZip.name.match(NOME_PACOTE)[1];
  ultima = { nova, url: pacoteZip.browser_download_url, urlSoma: soma ? soma.browser_download_url : '' };
  return { atual: VERSAO, nova, temNova: comparar(nova, VERSAO) > 0, notas: String(info.body || '').slice(0, 1500) };
}

function extrair(zip, destino) {
  return new Promise((resolve, reject) => {
    const [cmd, args] = process.platform === 'win32'
      ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', destino]]
      : ['unzip', ['-q', '-o', zip, '-d', destino]];
    execFile(cmd, args, { windowsHide: true, timeout: 120000 }, (erro) => (erro ? reject(erro) : resolve()));
  });
}

// Baixa e prepara a versão nova. Ela passa a valer quando o app abrir de novo.
async function instalar() {
  if (!ultima) await procurar();
  const { nova, url, urlSoma } = ultima;
  if (comparar(nova, VERSAO) <= 0) throw new ErroUsuario('Você já está com a versão mais nova.');
  const dir = pasta();
  fs.mkdirSync(dir, { recursive: true });
  const dados = await baixar(url);
  if (urlSoma) {
    const esperado = String(await baixar(urlSoma, true)).trim().split(/\s+/)[0].toLowerCase();
    const obtido = crypto.createHash('sha256').update(dados).digest('hex');
    if (esperado !== obtido) throw new ErroUsuario('O arquivo baixado veio com defeito. Tente de novo.');
  }
  const zip = path.join(dir, 'baixando-' + nova + '.zip');
  const destino = path.join(dir, 'versao-' + nova);
  const temp = destino + '-tmp';
  fs.rmSync(temp, { recursive: true, force: true });
  fs.mkdirSync(temp, { recursive: true });
  await fs.promises.writeFile(zip, dados);
  try {
    await extrair(zip, temp);
  } catch (e) {
    throw new ErroUsuario('Não deu para abrir o arquivo da atualização.');
  } finally {
    fs.promises.unlink(zip).catch(() => {});
  }
  let versaoNoPacote = '';
  try { versaoNoPacote = JSON.parse(fs.readFileSync(path.join(temp, 'package.json'), 'utf8')).version; } catch (e) { /* abaixo */ }
  if (versaoNoPacote !== nova || !fs.existsSync(path.join(temp, 'src', 'main', 'main.js'))) {
    fs.rmSync(temp, { recursive: true, force: true });
    throw new ErroUsuario('A atualização baixada está incompleta. Tente de novo.');
  }
  fs.rmSync(destino, { recursive: true, force: true });
  fs.renameSync(temp, destino);
  // Se esta versão já tinha falhado antes e foi publicada de novo, dá outra chance.
  const ruinsArq = path.join(dir, 'ruins.json');
  try { fs.writeFileSync(ruinsArq, JSON.stringify(JSON.parse(fs.readFileSync(ruinsArq, 'utf8')).filter((v) => v !== nova))); } catch (e) { /* ok */ }
  fs.writeFileSync(path.join(dir, 'atual.json'), JSON.stringify({ versao: nova, pasta: destino, quando: Date.now() }));
  // Guarda só a versão nova e a que está aberta agora; apaga as mais velhas.
  for (const n of fs.readdirSync(dir)) {
    const m = n.match(/^versao-([0-9.]+)$/);
    if (m && m[1] !== nova && m[1] !== VERSAO) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
  }
  return { nova };
}

// Chamado quando a janela abriu direitinho: a versão atual funciona.
function inicioOk() {
  try { fs.unlinkSync(path.join(pasta(), 'iniciando.json')); } catch (e) { /* ok */ }
}

function reiniciar() {
  app.relaunch();
  app.exit(0);
}

module.exports = { VERSAO, procurar, instalar, inicioOk, reiniciar, comparar };
