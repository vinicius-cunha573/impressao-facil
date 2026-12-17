// Ponto de partida do app. Se já foi baixada uma versão mais nova (pelo botão "Procurar atualização"),
// abre ela; senão abre a versão que veio junto com o programa.
// Se uma versão nova não conseguir abrir, na próxima vez o app volta sozinho para a anterior.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const embutida = path.join(__dirname, 'main', 'main.js');
let alvo = embutida;

function comparar(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

try {
  const versaoEmbutida = require(path.join(__dirname, '..', 'package.json')).version;
  const dir = path.join(app.getPath('userData'), 'atualizacoes');
  const atualArq = path.join(dir, 'atual.json');
  const marcaArq = path.join(dir, 'iniciando.json');
  const ruinsArq = path.join(dir, 'ruins.json');
  const ler = (arq, padrao) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return padrao; } };
  const atual = ler(atualArq, null);
  let ruins = ler(ruinsArq, []);
  const marca = ler(marcaArq, null);
  // A última tentativa de abrir esta versão não chegou ao fim: não usa mais ela.
  if (marca && atual && marca.versao === atual.versao) {
    ruins = ruins.concat([atual.versao]);
    fs.writeFileSync(ruinsArq, JSON.stringify(ruins));
    try { fs.unlinkSync(marcaArq); } catch (e) { /* ok */ }
  }
  if (atual && atual.pasta && !ruins.includes(atual.versao) && comparar(atual.versao, versaoEmbutida) > 0) {
    const candidato = path.join(atual.pasta, 'src', 'main', 'main.js');
    if (fs.existsSync(candidato)) {
      fs.writeFileSync(marcaArq, JSON.stringify({ versao: atual.versao, quando: Date.now() }));
      alvo = candidato;
    }
  }
} catch (e) {
  alvo = embutida;
}

try {
  require(alvo);
} catch (e) {
  if (alvo === embutida) throw e;
  // A versão nova quebrou ao abrir: anota e abre a que veio com o programa.
  try {
    const dir = path.join(app.getPath('userData'), 'atualizacoes');
    const atual = JSON.parse(fs.readFileSync(path.join(dir, 'atual.json'), 'utf8'));
    let ruins = [];
    try { ruins = JSON.parse(fs.readFileSync(path.join(dir, 'ruins.json'), 'utf8')); } catch (x) { /* ok */ }
    fs.writeFileSync(path.join(dir, 'ruins.json'), JSON.stringify(ruins.concat([atual.versao])));
    fs.unlinkSync(path.join(dir, 'iniciando.json'));
  } catch (x) { /* ok */ }
  require(embutida);
}
