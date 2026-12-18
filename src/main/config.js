// Configurações que ficam salvas: impressora escolhida, qualidade e se mostra a janela da impressora.
const fs = require('fs');
const path = require('path');

const PADRAO = { impressora: '', qualidade: 'alta', mostrarJanela: false, margem: 3, impressoraQualidade: { normal: '', alta: '', maxima: '' }, impressoras: {}, conhecidas: null };
const CORES = ['a', 'l', 'v', 'r', 'c', 'm'];
// Margem que a impressora não consegue imprimir, em mm (0 = impressão sem bordas).
const MARGENS = [0, 3, 5];
const QUALIDADES = ['normal', 'alta', 'maxima'];

function limparImpressoras(o) {
  const r = {};
  if (!o || typeof o !== 'object') return r;
  Object.keys(o).slice(0, 200).forEach((nome) => {
    const x = o[nome] || {};
    r[nome] = {
      apelido: typeof x.apelido === 'string' ? x.apelido.trim().slice(0, 30) : '',
      cor: CORES.includes(x.cor) ? x.cor : '',
      usar: x.usar === true || x.usar === false ? x.usar : null
    };
  });
  return r;
}

class Config {
  constructor(dir) {
    this.arquivo = path.join(dir, 'config.json');
    fs.mkdirSync(dir, { recursive: true });
    let lido = {};
    try { lido = JSON.parse(fs.readFileSync(this.arquivo, 'utf8')) || {}; } catch (e) { lido = {}; }
    this.valores = this._limpar(Object.assign({}, PADRAO, lido));
  }

  _limpar(v) {
    return {
      impressora: typeof v.impressora === 'string' ? v.impressora : '',
      qualidade: QUALIDADES.includes(v.qualidade) ? v.qualidade : 'alta',
      mostrarJanela: v.mostrarJanela === true,
      margem: MARGENS.includes(Number(v.margem)) ? Number(v.margem) : 3,
      // Impressora do Windows usada para cada qualidade ('' = a impressora principal).
      impressoraQualidade: QUALIDADES.reduce((o, q) => {
        const x = v.impressoraQualidade && v.impressoraQualidade[q];
        o[q] = typeof x === 'string' ? x : '';
        return o;
      }, {}),
      // Como cada impressora aparece no app: apelido, cor e se é usada (null = o app decide).
      impressoras: limparImpressoras(v.impressoras),
      // Impressoras que o app já viu (para avisar quando aparece uma nova). null = ainda não olhou.
      conhecidas: Array.isArray(v.conhecidas) ? v.conhecidas.filter((x) => typeof x === 'string').slice(0, 200) : null
    };
  }

  obter() {
    return Object.assign({}, this.valores);
  }

  salvar(parcial) {
    const junto = Object.assign({}, this.valores, parcial || {});
    if (parcial && parcial.impressoraQualidade) junto.impressoraQualidade = Object.assign({}, this.valores.impressoraQualidade, parcial.impressoraQualidade);
    this.valores = this._limpar(junto);
    const tmp = this.arquivo + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.valores, null, 2));
    fs.renameSync(tmp, this.arquivo);
    return this.obter();
  }
}

// Escolhe a impressora: a salva, se ainda existir; senão uma Epson L1250; senão a padrão do Windows.
function escolherImpressora(salva, lista) {
  const nomes = (lista || []).map((p) => p.name);
  if (salva && nomes.includes(salva)) return salva;
  const epson = (lista || []).find((p) => /l1250/i.test(p.name) || /l1250/i.test(p.displayName || ''));
  if (epson) return epson.name;
  const padrao = (lista || []).find((p) => p.isDefault);
  if (padrao) return padrao.name;
  return nomes[0] || '';
}

module.exports = { Config, escolherImpressora, QUALIDADES, MARGENS, CORES };
