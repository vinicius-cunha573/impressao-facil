// Biblioteca de fotos: pastas com nome e cópias das fotos guardadas na pasta do app.
// Os dados ficam em dados.json; as fotos em fotos/<id>.<extensão>.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Layout = require('../shared/layout');
const Edicao = require('../shared/edicao');

const EXTENSOES = ['.jpg', '.jpeg', '.png', '.bmp', '.gif', '.webp'];

class ErroUsuario extends Error {}

function novoId() {
  return crypto.randomUUID();
}

function limparNome(n) {
  return String(n == null ? '' : n).normalize('NFC').trim().replace(/\s+/g, ' ');
}

function mesmoNome(a, b) {
  return limparNome(a).toLocaleLowerCase('pt-BR') === limparNome(b).toLocaleLowerCase('pt-BR');
}

class Biblioteca {
  // opcoes.converter(caminho, ext) devolve [{ buffer, ext }] para arquivos que não são fotos comuns
  // (PDF, Corel, TIFF...); opcoes.convertiveis lista essas extensões.
  constructor(dir, opcoes) {
    this.dir = dir;
    this.converter = (opcoes && opcoes.converter) || null;
    this.convertiveis = (opcoes && opcoes.convertiveis) || [];
    this.fotosDir = path.join(dir, 'fotos');
    this.arquivo = path.join(dir, 'dados.json');
    fs.mkdirSync(this.fotosDir, { recursive: true });
    this.dados = this._ler();
  }

  _ler() {
    const lerArq = (arq) => {
      try {
        const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
        if (d && Array.isArray(d.pastas) && Array.isArray(d.fotos)) return d;
      } catch (e) { /* inválido */ }
      return null;
    };
    if (fs.existsSync(this.arquivo)) {
      const d = lerArq(this.arquivo);
      if (d) return d;
      // Arquivo estragado: guarda uma cópia para não perder nada e começa de novo.
      const copia = path.join(this.dir, 'dados-estragado-' + Date.now() + '.json');
      try { fs.copyFileSync(this.arquivo, copia); } catch (e) { /* ignora */ }
      const bak = lerArq(this.arquivo + '.bak');
      if (bak) return bak;
    }
    return { versao: 1, pastas: [], fotos: [] };
  }

  _salvar() {
    const tmp = this.arquivo + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.dados, null, 2));
    // Guarda a última versão boa antes de trocar.
    try { if (fs.existsSync(this.arquivo)) fs.copyFileSync(this.arquivo, this.arquivo + '.bak'); } catch (e) { /* segue */ }
    // No Windows o antivírus pode segurar o arquivo por um instante: tenta de novo.
    let ultimoErro = null;
    for (let i = 0; i < 5; i++) {
      try { fs.renameSync(tmp, this.arquivo); return; } catch (e) {
        ultimoErro = e;
        const fim = Date.now() + 80 * (i + 1);
        while (Date.now() < fim) { /* espera curta */ }
      }
    }
    try { fs.writeFileSync(this.arquivo, fs.readFileSync(tmp)); fs.unlinkSync(tmp); return; } catch (e) { /* cai abaixo */ }
    throw ultimoErro;
  }

  listar() {
    const fotos = this.dados.fotos.map((f) => ({
      id: f.id, pastaId: f.pastaId, nome: f.nome, adicionada: f.adicionada,
      ajuste: Layout.normalizar(f.ajuste), forma: Layout.normalizarForma(f.forma), edicao: Edicao.normalizar(f.edicao), original: f.original || ''
    }));
    const pastas = this.dados.pastas.map((p) => ({
      id: p.id, nome: p.nome, criada: p.criada,
      total: fotos.filter((f) => f.pastaId === p.id).length
    }));
    return { pastas, fotos };
  }

  _pasta(id) {
    const p = this.dados.pastas.find((x) => x.id === id);
    if (!p) throw new ErroUsuario('Essa pasta não existe mais.');
    return p;
  }

  _validarNome(nome, ignorarId) {
    const n = limparNome(nome);
    if (!n) throw new ErroUsuario('Digite um nome para a pasta.');
    if (n.length > 60) throw new ErroUsuario('O nome da pasta pode ter no máximo 60 letras.');
    if (this.dados.pastas.some((p) => p.id !== ignorarId && mesmoNome(p.nome, n))) {
      throw new ErroUsuario('Já existe uma pasta com esse nome.');
    }
    return n;
  }

  criarPasta(nome) {
    const pasta = { id: novoId(), nome: this._validarNome(nome), criada: Date.now() };
    this.dados.pastas.push(pasta);
    this._salvar();
    return pasta;
  }

  renomearPasta(id, nome) {
    const p = this._pasta(id);
    p.nome = this._validarNome(nome, id);
    this._salvar();
    return p;
  }

  excluirPasta(id) {
    this._pasta(id);
    const ids = this.dados.fotos.filter((f) => f.pastaId === id).map((f) => f.id);
    this.removerFotos(ids, false);
    this.dados.pastas = this.dados.pastas.filter((p) => p.id !== id);
    this._salvar();
  }

  async _juntarArquivos(caminhos) {
    const arquivos = [];
    const visitar = async (c, fundo) => {
      let st;
      try { st = await fs.promises.stat(c); } catch (e) { arquivos.push({ caminho: c, erro: 'não foi encontrado' }); return; }
      if (st.isDirectory()) {
        if (fundo > 8) { arquivos.push({ caminho: c, erro: 'está dentro de pastas demais' }); return; }
        let itens = [];
        try { itens = (await fs.promises.readdir(c)).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })); } catch (e) { return; }
        for (const i of itens) await visitar(path.join(c, i), fundo + 1);
      } else if (st.isFile()) {
        arquivos.push({ caminho: c, tamanho: st.size });
      }
    };
    for (const c of caminhos || []) await visitar(String(c), 0);
    return arquivos;
  }

  async importar(pastaId, caminhos) {
    this._pasta(pastaId);
    const adicionadas = [];
    const ignoradas = [];
    const repetidas = [];
    const agora = Date.now();
    const arquivos = await this._juntarArquivos(caminhos);
    for (let i = 0; i < arquivos.length; i++) {
      const a = arquivos[i];
      const nomeArq = path.basename(a.caminho);
      if (a.erro) { ignoradas.push({ arquivo: nomeArq, motivo: a.erro }); continue; }
      const ext = path.extname(a.caminho).toLowerCase();
      const converter = this.converter && this.convertiveis.includes(ext);
      if (!EXTENSOES.includes(ext) && !converter) {
        if (!nomeArq.startsWith('.') && nomeArq.toLowerCase() !== 'thumbs.db' && nomeArq.toLowerCase() !== 'desktop.ini') {
          ignoradas.push({ arquivo: nomeArq, motivo: 'não é um tipo de arquivo que o app aceita' });
        }
        continue;
      }
      const nome = limparNome(path.basename(a.caminho, path.extname(a.caminho)));
      // O mesmo arquivo (mesmo nome e tamanho) já está nesta pasta: não duplica.
      const jaTem = this.dados.fotos.some((f) => f.pastaId === pastaId && f.tamanho === a.tamanho &&
        (mesmoNome(f.nome, nome) || mesmoNome(f.nome, nome + ' (página 1)')));
      if (jaTem) { repetidas.push(nomeArq); continue; }
      let partes;
      if (converter) {
        try {
          partes = await this.converter(a.caminho, ext);
        } catch (e) {
          ignoradas.push({ arquivo: nomeArq, motivo: e instanceof ErroUsuario || (e && e.constructor && e.constructor.name === 'ErroUsuario') ? e.message : 'não deu para abrir' });
          continue;
        }
        if (!partes || !partes.length) { ignoradas.push({ arquivo: nomeArq, motivo: 'não tem nenhuma imagem dentro' }); continue; }
      } else {
        partes = [{ copiarDe: a.caminho, ext }];
      }
      for (let p = 0; p < partes.length; p++) {
        const id = novoId();
        const destino = id + partes[p].ext;
        try {
          if (partes[p].copiarDe) await fs.promises.copyFile(partes[p].copiarDe, path.join(this.fotosDir, destino));
          else await fs.promises.writeFile(path.join(this.fotosDir, destino), partes[p].buffer);
        } catch (e) {
          ignoradas.push({ arquivo: nomeArq, motivo: 'não deu para copiar' });
          break;
        }
        const nomeFoto = partes.length > 1 ? nome + ' (página ' + (p + 1) + ')' : nome;
        const foto = { id, pastaId, nome: nomeFoto, arquivo: destino, tamanho: a.tamanho, adicionada: agora + i * 100 + p, ajuste: Object.assign({}, Layout.BASE) };
        if (converter) foto.original = path.basename(a.caminho);
        this.dados.fotos.push(foto);
        adicionadas.push(foto.id);
      }
    }
    if (adicionadas.length) this._salvar();
    return { adicionadas, ignoradas, repetidas };
  }

  moverFotos(ids, pastaId) {
    this._pasta(pastaId);
    const mover = new Set(ids || []);
    let n = 0;
    this.dados.fotos.forEach((f) => { if (mover.has(f.id) && f.pastaId !== pastaId) { f.pastaId = pastaId; n++; } });
    if (n) this._salvar();
    return n;
  }

  removerFotos(ids, salvar = true) {
    const apagar = new Set(ids || []);
    this.dados.fotos.filter((f) => apagar.has(f.id)).forEach((f) => {
      try { fs.unlinkSync(path.join(this.fotosDir, f.arquivo)); } catch (e) { /* já não existe */ }
    });
    this.dados.fotos = this.dados.fotos.filter((f) => !apagar.has(f.id));
    if (salvar) this._salvar();
  }

  salvarAjuste(id, ajuste) {
    const f = this.dados.fotos.find((x) => x.id === id);
    if (!f) throw new ErroUsuario('Essa foto não existe mais.');
    f.ajuste = Layout.normalizar(ajuste);
    this._salvar();
    return f.ajuste;
  }

  // Formato (círculo, quadrado...) da foto; junto pode vir o ajuste novo.
  salvarForma(id, forma, ajuste) {
    const f = this.dados.fotos.find((x) => x.id === id);
    if (!f) throw new ErroUsuario('Essa foto não existe mais.');
    f.forma = Layout.normalizarForma(forma);
    if (ajuste) f.ajuste = Layout.normalizar(ajuste);
    this._salvar();
    return { forma: f.forma, ajuste: Layout.normalizar(f.ajuste) };
  }

  // Edições da foto (recorte, apagar fundo, cores, espelho, textos).
  salvarEdicao(id, edicao) {
    const f = this.dados.fotos.find((x) => x.id === id);
    if (!f) throw new ErroUsuario('Essa foto não existe mais.');
    const e = Edicao.normalizar(edicao);
    if (Edicao.ehPadrao(e)) delete f.edicao; else f.edicao = e;
    this._salvar();
    return e;
  }

  foto(id) {
    return this.dados.fotos.find((x) => x.id === id) || null;
  }

  caminhoFoto(id) {
    const f = this.foto(id);
    if (!f) return null;
    const p = path.join(this.fotosDir, f.arquivo);
    return p.startsWith(this.fotosDir + path.sep) ? p : null;
  }
}

module.exports = { Biblioteca, ErroUsuario, EXTENSOES };
