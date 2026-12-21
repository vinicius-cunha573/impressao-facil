/* Impressão Fácil: telas do app (Fotos, Pedido, Como vai sair, Imprimir). */
(function () {
  'use strict';

  var api = window.api;
  var conteudo = document.getElementById('conteudo');
  var rodape = document.getElementById('rodape');
  var modalEl = document.getElementById('modal');
  var avisoEl = document.getElementById('aviso');

  var QUALIDADES = [
    { id: 'normal', t: 'Normal', d: 'Mais rápida' },
    { id: 'alta', t: 'Alta', d: 'Recomendada' },
    { id: 'maxima', t: 'Máxima', d: 'Mais lenta' }
  ];
  var PASSOS = [
    { id: 'lib', nome: 'Fotos' },
    { id: 'ped', nome: 'Pedido' },
    { id: 'prev', nome: 'Como vai sair' },
    { id: 'imp', nome: 'Imprimir' }
  ];

  var S = {
    tela: 'lib',
    bib: { pastas: [], fotos: [] },
    pasta: null,
    sel: [],
    qtd: {},
    qual: {},
    cfg: { qualidade: 'alta', impressora: '', mostrarJanela: false },
    impressora: { nome: '', lista: [] },
    estadoImp: null,
    criandoPasta: false,
    nomeNova: '',
    foco: null,
    molduraVisivel: false,
    filas: [],
    imp: {},
    estadoImpPor: {},
    alerta: '',
    arrastando: false,
    renderPendente: false,
    ferr: 'sel',
    grade: false,
    selTextos: [],
    hist: {},
    tolFundo: 40,
    areaPend: null,
    areaPendMm: null,
    antes: null,
    focarTexto: false
  };

  // Está imprimindo em alguma impressora?
  Object.defineProperty(S, 'loop', { get: function () { return S.filas.some(function (L) { return L.loop; }); } });

  // ---------- utilidades ----------
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dormir(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function fotoUrl(id) { return api.urlFoto ? api.urlFoto(id) : 'foto://' + encodeURIComponent(id) + '/'; }
  function fotoPorId(id) { return S.bib.fotos.find(function (f) { return f.id === id; }) || null; }
  function pastaPorId(id) { return S.bib.pastas.find(function (p) { return p.id === id; }) || null; }
  function qtdNum(id) { var n = parseInt(S.qtd[id], 10); return isFinite(n) && n > 0 ? n : 0; }
  function qtdFinal(id) { return qtdNum(id) || 1; }
  function qualDe(id) { return S.qual[id] || S.cfg.qualidade || 'alta'; }
  function nomeQual(q) { return (QUALIDADES.find(function (x) { return x.id === q; }) || QUALIDADES[1]).t; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  var avisoTimer = null;
  function avisar(texto, tipo, duracao) {
    avisoEl.textContent = texto;
    avisoEl.className = 'aviso' + (tipo === 'erro' ? ' erro' : (tipo === 'nova' ? ' nova' : ''));
    avisoEl.hidden = false;
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(function () { avisoEl.hidden = true; }, duracao || (tipo === 'erro' ? 7000 : 4000));
  }

  async function chamar(promessa) {
    var r = await promessa;
    if (!r || !r.ok) {
      avisar((r && r.erro) || 'Algo deu errado.', 'erro');
      return null;
    }
    return { valor: r.valor };
  }

  var IC = {
    pasta: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path></svg>',
    enviar: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#1f5fbf" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"></path><path d="m7 8 5-5 5 5"></path><path d="M20 15v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4"></path></svg>',
    check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>',
    imagem: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#8a929c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"></path></svg>',
    impressora: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"></path><rect x="3" y="9" width="18" height="9" rx="2"></rect><path d="M6 14h12v7H6z"></path></svg>',
    girar: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1f5fbf" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"></path><path d="M21 3v5h-5"></path></svg>',
    pontos: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#8a929c" aria-hidden="true"><circle cx="9" cy="6" r="1.8"></circle><circle cx="15" cy="6" r="1.8"></circle><circle cx="9" cy="12" r="1.8"></circle><circle cx="15" cy="12" r="1.8"></circle><circle cx="9" cy="18" r="1.8"></circle><circle cx="15" cy="18" r="1.8"></circle></svg>',
    x: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    ok: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1e7a46" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>'
  };

  function mini(id) {
    return '<img src="' + fotoUrl(id) + '" alt="" loading="lazy" draggable="false">';
  }

  // ---------- dados ----------
  async function recarregarBiblioteca() {
    var r = await chamar(api.listar());
    if (!r) return;
    S.bib = r.valor;
    var ids = {};
    S.bib.fotos.forEach(function (f) { ids[f.id] = true; });
    S.sel = S.sel.filter(function (id) { return ids[id]; });
    if (!pastaPorId(S.pasta)) S.pasta = S.bib.pastas.length ? S.bib.pastas[0].id : null;
  }

  async function atualizarImpressora(semEstado) {
    var r = await api.impressoras();
    if (r && r.ok) S.impressora = r.valor;
    await conferirNovas();
    if (!semEstado) {
      var ocupadas = S.filas.filter(function (L) { return L.loop; }).map(function (L) { return L.imp; });
      var lista = impressorasReais();
      if (!lista.length && S.impressora.nome) lista = [S.impressora.nome];
      for (var nome of lista) {
        if (ocupadas.indexOf(nome) >= 0) continue;
        var e = await api.estadoImpressora(nome);
        S.estadoImpPor[nome] = e && e.ok ? e.valor : null;
      }
      S.estadoImp = S.estadoImpPor[principal()] || null;
    }
    renderChip();
    // Apareceu, sumiu, ligou ou desligou alguma impressora: redesenha o Pedido e a tela Imprimir.
    var marca = impressorasReais().map(function (n) { return n + (desligada(n) ? '-' : '+'); }).join('|');
    if (marca !== marcaImpressoras) {
      var antes = marcaImpressoras;
      marcaImpressoras = marca;
      var digitando = document.activeElement && document.activeElement.tagName === 'INPUT';
      if (antes !== null && (S.tela === 'ped' || S.tela === 'imp') && modalEl.hidden && !digitando) render();
    }
  }
  var marcaImpressoras = null;

  // Impressoras de verdade (sem "Microsoft Print to PDF", fax etc.), na ordem em que o app as conheceu.
  var VIRTUAIS = /pdf|xps|onenote|fax|anydesk|enviar para|send to|writer|nitro/i;
  var CORES = ['a', 'l', 'v', 'r', 'c', 'm'];
  var NOME_COR = { a: 'azul', l: 'laranja', v: 'verde', r: 'roxa', c: 'turquesa', m: 'marrom' };
  function cfgImp(n) { return (S.cfg.impressoras || {})[n] || null; }
  function ehVirtual(n) {
    var p = (S.impressora.lista || []).find(function (x) { return x.name === n; });
    return VIRTUAIS.test(n) || (p && VIRTUAIS.test(p.displayName || ''));
  }
  // Usada no app? Se a pessoa não escolheu em Configurações, o app decide (as de mentira ficam escondidas).
  function usoDe(n) {
    var c = cfgImp(n);
    if (c && (c.usar === true || c.usar === false)) return c.usar;
    return !ehVirtual(n);
  }
  function ordemImp(a, b) {
    var k = S.cfg.conhecidas || [];
    var ia = k.indexOf(a), ib = k.indexOf(b);
    if (ia < 0) ia = 1e6;
    if (ib < 0) ib = 1e6;
    return ia - ib || (a < b ? -1 : a > b ? 1 : 0);
  }
  function impressorasReais() {
    var r = (S.impressora.lista || []).map(function (p) { return p.name; }).filter(usoDe);
    if (!r.length && S.impressora.nome && !(cfgImp(S.impressora.nome) && cfgImp(S.impressora.nome).usar === false)) r = [S.impressora.nome];
    return r.sort(ordemImp);
  }
  function usarVarias() { return impressorasReais().length > 1; }
  // Impressora principal: a de Configurações, se estiver sendo usada; senão a primeira.
  function principal() {
    var lista = impressorasReais();
    if (lista.indexOf(S.impressora.nome) >= 0) return S.impressora.nome;
    return lista[0] || S.impressora.nome || '';
  }
  function estadoDe(n) { return S.estadoImpPor[n] || null; }
  function desligada(n) { var e = estadoDe(n); return !!(e && e.estado === 'desligada'); }
  function livre(n) { var e = estadoDe(n); return !(e && (e.estado === 'desligada' || e.estado === 'sem-papel' || e.estado === 'erro')); }
  // Impressora de cada foto (se não escolheu, a principal).
  function impDe(id) {
    var p = S.imp[id];
    var lista = impressorasReais();
    if (p && (lista.indexOf(p) >= 0 || !lista.length)) return p;
    return principal() || p || '';
  }
  function modeloDe(imp, longo) {
    var p = (S.impressora.lista || []).find(function (x) { return x.name === imp; });
    var n = p ? p.displayName : (imp || '');
    return longo ? n.replace(/\s+series$/i, '') : n.replace(/^epson\s+/i, '').replace(/\s+series$/i, '');
  }
  // Nome curto: o apelido, se tiver; senão o modelo sem "EPSON" e "Series".
  function nomeDe(imp, longo) {
    var c = cfgImp(imp);
    if (c && c.apelido) return longo ? modeloDe(imp) + ' “' + c.apelido + '”' : c.apelido;
    return modeloDe(imp, longo);
  }
  function corDe(imp) {
    var c = cfgImp(imp);
    if (c && c.cor) return c.cor;
    var i = impressorasReais().indexOf(imp);
    return CORES[i < 0 ? 0 : i % CORES.length];
  }
  // Uma impressora nova no Windows ganha cor e aparece com um aviso.
  var conferindoNovas = false;
  async function conferirNovas() {
    var nomes = (S.impressora.lista || []).map(function (p) { return p.name; });
    if (!nomes.length || conferindoNovas) return;
    var conh = S.cfg.conhecidas;
    var novas = conh ? nomes.filter(function (n) { return conh.indexOf(n) < 0; }) : nomes.slice().sort();
    if (!novas.length) return;
    conferindoNovas = true;
    try {
      var imps = Object.assign({}, S.cfg.impressoras || {});
      var usadas = Object.keys(imps).map(function (k) { return imps[k].cor; }).filter(Boolean);
      novas.forEach(function (n) {
        var c = Object.assign({ apelido: '', cor: '', usar: null }, imps[n] || {});
        if (!c.cor && !ehVirtual(n)) {
          c.cor = CORES.find(function (x) { return usadas.indexOf(x) < 0; }) || CORES[usadas.length % CORES.length];
          usadas.push(c.cor);
        }
        imps[n] = c;
      });
      var r = await api.salvarConfig({ impressoras: imps, conhecidas: (conh || []).concat(novas) });
      if (r && r.ok) S.cfg = r.valor;
      var avisarDe = conh ? novas.filter(usoDe) : [];
      if (avisarDe.length === 1) {
        avisar('Impressora nova encontrada: ' + modeloDe(avisarDe[0], true) + '. Ela já aparece no Pedido, com a cor ' + NOME_COR[corDe(avisarDe[0])] + '.', 'nova', 10000);
      } else if (avisarDe.length > 1) {
        avisar('Impressoras novas encontradas: ' + avisarDe.map(function (n) { return modeloDe(n, true); }).join(', ') + '. Elas já aparecem no Pedido.', 'nova', 10000);
      }
    } finally {
      conferindoNovas = false;
    }
  }
  function itemDoBotao(el) {
    var L = S.filas[parseInt(el.getAttribute('data-t'), 10) || 0];
    return L ? L.fila[parseInt(el.getAttribute('data-i'), 10)] : null;
  }

  function nomeImpressora() {
    var n = principal();
    var p = (S.impressora.lista || []).find(function (x) { return x.name === n; });
    return p ? p.displayName : n;
  }

  // ---------- desenho geral ----------
  function render() {
    if (S.arrastando) { S.renderPendente = true; return; }
    renderPassos();
    renderChip();
    if (S.tela === 'lib') renderLib();
    else if (S.tela === 'ped') renderPed();
    else if (S.tela === 'prev') renderPrev();
    else renderImp();
    salvarPedido();
  }

  function renderPassos() {
    var atual = PASSOS.findIndex(function (p) { return p.id === S.tela; });
    document.getElementById('passos').innerHTML = PASSOS.map(function (p, i) {
      var cls = i === atual ? 'ativo' : (i < atual ? 'feito' : '');
      var conteudoPasso = '<span class="num">' + (i + 1) + '</span><span class="nome">' + p.nome + '</span>';
      if (i < atual && !S.loop) conteudoPasso = '<button class="passo-btn" data-acao="irPasso" data-id="' + p.id + '" title="Voltar para ' + p.nome + '">' + conteudoPasso + '</button>';
      return '<li class="' + cls + '"' + (i === atual ? ' aria-current="step"' : '') + '>' + conteudoPasso + '</li>';
    }).join('');
  }

  function textoEstado(st, nome) {
    if (!nome) return { txt: 'Sem impressora', cls: 'atencao' };
    if (!st || st.estado === 'desconhecido') return { txt: 'Impressora', cls: '' };
    if (st.estado === 'imprimindo') return { txt: 'Imprimindo', cls: 'ok' };
    if (st.estado === 'livre') return { txt: 'Pronta', cls: 'ok' };
    if (st.estado === 'sem-papel') return { txt: 'Sem papel', cls: 'atencao' };
    if (st.estado === 'desligada') return { txt: 'Desligada', cls: 'atencao' };
    return { txt: 'Precisa de atenção', cls: 'atencao' };
  }

  function renderChip() {
    var chip = document.getElementById('chipImpressora');
    if (usarVarias()) {
      // Uma linha para cada impressora, com a cor dela.
      chip.className = 'chip-impressora varias';
      chip.innerHTML = impressorasReais().map(function (n) {
        var e = textoEstado(S.estadoImpPor[n], n);
        return '<span class="uma ' + e.cls + ' cor-' + corDe(n) + '"><span class="bola"></span><b>' + esc(nomeDe(n)) + '</b> ' + esc(e.txt) + '</span>';
      }).join('');
      chip.title = impressorasReais().join(' · ');
      return;
    }
    var nome = nomeImpressora();
    var st = S.estadoImp;
    var cls = '';
    var txt;
    var curto = String(nome || '').replace(/\s+series$/i, '');
    if (!nome) { txt = 'Sem impressora'; cls = 'atencao'; }
    else if (!st || st.estado === 'desconhecido') { txt = 'Impressora'; cls = ''; }
    else if (st.estado === 'imprimindo') { txt = 'Imprimindo'; cls = 'ok'; }
    else if (st.estado === 'livre') { txt = 'Pronta'; cls = 'ok'; }
    else if (st.estado === 'sem-papel') { txt = 'Sem papel'; cls = 'atencao'; }
    else if (st.estado === 'desligada') { txt = 'Desligada'; cls = 'atencao'; }
    else { txt = 'Precisa de atenção'; cls = 'atencao'; }
    chip.className = 'chip-impressora ' + cls;
    chip.innerHTML = '<span class="bola"></span><span class="txt"><b>' + esc(txt) + '</b>' + (curto ? '<small>' + esc(curto) + '</small>' : '') + '</span>';
    chip.title = txt + (nome ? ' · ' + nome : '');
  }

  function esconderAviso() { avisoEl.hidden = true; clearTimeout(avisoTimer); }

  function irPara(tela) {
    esconderAviso();
    S.tela = tela;
    S.molduraVisivel = false;
    render();
    conteudo.scrollTop = 0;
  }

  // ---------- 1. Fotos ----------
  function renderLib() {
    var pasta = pastaPorId(S.pasta);
    var fotos = pasta ? S.bib.fotos.filter(function (f) { return f.pastaId === pasta.id; }) : [];
    var selAqui = fotos.filter(function (f) { return S.sel.indexOf(f.id) >= 0; }).length;

    var pastasHtml = S.bib.pastas.map(function (p) {
      var on = p.id === S.pasta;
      return '<button class="pasta' + (on ? ' on' : '') + '" data-acao="abrirPasta" data-id="' + p.id + '" aria-pressed="' + on + '">' +
        IC.pasta + '<span class="nome">' + esc(p.nome) + '</span><span class="qtd">' + p.total + '</span></button>';
    }).join('');
    if (!S.bib.pastas.length) pastasHtml = '<p class="nota">Ainda não há pastas. Crie a primeira abaixo.</p>';

    var formPasta = S.criandoPasta
      ? '<form class="form-pasta" data-form="novaPasta"><label for="nomePasta">Nome da pasta</label>' +
        '<input id="nomePasta" class="campo" maxlength="60" placeholder="Ex.: Natal redondas" value="' + esc(S.nomeNova) + '" autocomplete="off">' +
        '<div class="linha-botoes"><button type="button" class="btn-p" data-acao="cancelarPasta">Cancelar</button><button type="submit" class="btn-p azul">Criar</button></div></form>'
      : '<button class="nova-pasta" data-acao="novaPasta">+ Nova pasta</button>';
    formPasta = '<button class="btn-p anteriores" data-acao="anteriores">Pedidos anteriores</button>' + formPasta;

    var direita;
    if (!pasta) {
      direita = '<div class="vazio"><b>Comece criando uma pasta</b><span>Por exemplo: “Fotos natalinas redondas”. Depois é só arrastar as fotos para ela.</span></div>';
    } else {
      var grade = fotos.length
        ? '<div class="grade">' + fotos.map(function (f) {
            var on = S.sel.indexOf(f.id) >= 0;
            return '<button class="foto' + (on ? ' on' : '') + '" data-acao="marcarFoto" data-id="' + f.id + '" aria-pressed="' + on + '">' +
              '<span class="mini">' + mini(f.id) + '</span><span class="nome" title="' + esc(f.nome) + '">' + esc(f.nome) + '</span>' +
              (fotoMexida(f) ? '<span class="ajustada">ajustada</span>' : '') +
              (on ? '<span class="check">' + IC.check + '</span>' : '') + '</button>';
          }).join('') + '</div>'
        : '<div class="vazio">Pasta vazia. Arraste as fotos para o quadro azul acima.</div>';
      direita =
        '<button class="soltar" data-acao="escolherArquivos">' + IC.enviar +
        '<span><span class="t1">Arraste as fotos da pasta do computador para cá</span>' +
        '<span class="t2">Elas entram na pasta “' + esc(pasta.nome) + '”. Ou clique aqui para escolher. Aceita fotos, arquivos do Corel (.cdr), PDF, TIFF e Photoshop.</span></span></button>' +
        '<div class="cabeca-pasta"><h2 title="' + esc(pasta.nome) + '">' + esc(pasta.nome) + '</h2><div class="acoes">' +
        '<button class="btn-p" data-acao="escolherTodas"' + (fotos.length ? '' : ' disabled') + '>Escolher todas</button>' +
        '<button class="btn-p" data-acao="limparEscolha"' + (S.sel.length ? '' : ' disabled') + '>Limpar escolha</button>' +
        '<button class="btn-p" data-acao="maisOpcoes" aria-haspopup="dialog">Mais…</button></div></div>' +
        grade;
    }

    conteudo.innerHTML =
      '<div class="lib"><nav class="pastas" aria-label="Pastas"><h2>Pastas</h2><div class="lista-pastas">' + pastasHtml + '</div>' + formPasta + '</nav>' +
      '<section class="lib-dir" id="areaSoltar" aria-label="Fotos da pasta">' + direita + '</section></div>';

    var n = S.sel.length;
    var fora = n - selAqui;
    rodape.innerHTML =
      '<span class="info">' + (n ? plural(n, 'foto escolhida', 'fotos escolhidas') + (fora > 0 && pasta ? ' <small style="color:var(--texto-2)">(' + fora + ' em outra' + (fora === 1 ? '' : 's') + ' pasta' + (fora === 1 ? '' : 's') + ')</small>' : '') : 'Clique nas fotos que vai imprimir') + '</span>' +
      '<button class="btn btn-azul" data-acao="irPedido"' + (n ? '' : ' disabled') + '>Montar pedido →</button>';

    if (S.criandoPasta) {
      var campo = document.getElementById('nomePasta');
      if (campo) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
    }
  }

  async function importarCaminhos(caminhos) {
    if (!S.pasta) { avisar('Crie uma pasta primeiro.', 'erro'); return; }
    caminhos = (caminhos || []).filter(Boolean);
    if (!caminhos.length) return;
    var demorado = caminhos.some(function (c) { return /\.(cdr|cdt|cmx|eps|ai|pdf|tiff?|psd|heic|heif|svg)$/i.test(c) || !/\.[a-z0-9]{2,5}$/i.test(c); });
    var corel = caminhos.some(function (c) { return /\.(cdr|cdt|cmx|eps)$/i.test(c); });
    if (demorado) avisar(corel ? 'Abrindo os arquivos pelo CorelDRAW… Cada arquivo do Corel pode levar até um minuto. Não feche o app.' : 'Abrindo os arquivos… aguarde um pouquinho.', '', 600000);
    S.importando = true;
    var r;
    try { r = await chamar(api.importar(S.pasta, caminhos)); } finally { S.importando = false; if (demorado) esconderAviso(); }
    if (!r) return;
    await recarregarBiblioteca();
    render();
    var a = r.valor.adicionadas.length;
    var ig = r.valor.ignoradas;
    var rep = r.valor.repetidas || [];
    if (rep.length) {
      var msgRep = plural(rep.length, 'foto já estava', 'fotos já estavam') + ' nesta pasta e não ' + (rep.length === 1 ? 'foi copiada' : 'foram copiadas') + ' de novo.';
      if (!a && !ig.length) { avisar(msgRep); return; }
      if (a && !ig.length) { avisar(plural(a, 'foto adicionada', 'fotos adicionadas') + '. ' + msgRep); return; }
    }
    if (a && !ig.length) avisar(plural(a, 'foto adicionada', 'fotos adicionadas') + '.');
    else if (a && ig.length) avisar(plural(a, 'foto adicionada', 'fotos adicionadas') + '. ' + plural(ig.length, 'arquivo ficou de fora', 'arquivos ficaram de fora') + ': ' + ig.slice(0, 3).map(function (x) { return x.arquivo; }).join(', ') + (ig.length > 3 ? '…' : '') + '.', 'erro');
    else if (ig.length) avisar('Nenhuma foto adicionada. ' + ig[0].arquivo + ' ' + ig[0].motivo + '.', 'erro');
  }

  // ---------- 2. Pedido ----------
  function botoesImp(id) {
    return '<span class="imp-escolha" role="group" aria-label="Impressora">' + impressorasReais().map(function (n) {
      var on = impDe(id) === n;
      var off = desligada(n);
      return '<button class="cor-' + corDe(n) + (on ? ' on' : '') + (off ? ' desl' : '') + '" data-acao="impFoto" data-id="' + id + '" data-imp="' + esc(n) + '" aria-pressed="' + on + '"' + (off ? ' title="Desligada"' : '') + (off && !on ? ' disabled' : '') + '><span class="bola"></span>' + esc(nomeDe(n)) + '</button>';
    }).join('') + '</span>';
  }

  // "Dividir entre as livres": cada foto vai inteira para uma impressora, para todas terminarem juntas.
  function dividirHtml() {
    var livres = impressorasReais().filter(livre);
    var fora = impressorasReais().filter(function (n) { return !livre(n); });
    if (livres.length < 2 || S.sel.length < 2) return '';
    var nomes = livres.map(function (n) { return nomeDe(n); });
    var txt = 'As fotos são espalhadas entre a ' + nomes.slice(0, -1).join(', a ') + ' e a ' + nomes[nomes.length - 1] +
      (fora.length ? ' (' + fora.map(function (n) { return 'a ' + nomeDe(n) + ' está ' + (desligada(n) ? 'desligada' : 'parada'); }).join(', ') + ')' : '') + '. Depois dá para trocar qualquer uma.';
    return '<button class="btn btn-branco dividir" data-acao="dividir">Dividir entre as livres</button><p class="nota" style="margin-top:6px">' + esc(txt) + '</p>';
  }
  function dividirEntreLivres() {
    var livres = impressorasReais().filter(livre);
    if (livres.length < 2) { avisar('Precisa de pelo menos duas impressoras ligadas para dividir.'); return; }
    var carga = {};
    livres.forEach(function (n) { carga[n] = 0; });
    // As fotos com mais folhas primeiro, cada uma para a impressora com menos folhas até agora.
    S.sel.slice().sort(function (a, b) { return qtdFinal(b) - qtdFinal(a); }).forEach(function (id) {
      var alvo = livres.reduce(function (m, n) { return carga[n] < carga[m] ? n : m; }, livres[0]);
      S.imp[id] = alvo;
      carga[alvo] += qtdFinal(id);
    });
    render();
    avisar(livres.map(function (n) { return nomeDe(n) + ': ' + plural(carga[n], 'folha', 'folhas'); }).join(' · '));
  }

  function renderPed() {
    var varias = usarVarias();
    var total = totalFolhas();
    var itens = S.sel.map(function (id) {
      var f = fotoPorId(id);
      var p = pastaPorId(f.pastaId);
      return '<div class="item"><span class="mini">' + mini(id) + '</span>' +
        '<span class="txt"><b title="' + esc(f.nome) + '">' + esc(f.nome) + '</b><small title="' + esc(p ? p.nome : '') + '">' + esc(p ? p.nome : '') + '</small></span>' +
        '<span class="qual-foto" role="group" aria-label="Qualidade de ' + esc(f.nome) + '">' + QUALIDADES.map(function (q) {
          var on = qualDe(id) === q.id;
          return '<button class="' + (on ? 'on' : '') + '" data-acao="qualFoto" data-id="' + id + '" data-q="' + q.id + '" aria-pressed="' + on + '">' + q.t + '</button>';
        }).join('') + '</span>' +
        '<button class="qtd-btn" data-acao="menos" data-id="' + id + '" aria-label="Uma folha a menos de ' + esc(f.nome) + '">−</button>' +
        '<input class="qtd-campo" type="text" inputmode="numeric" maxlength="3" data-qtd="' + id + '" value="' + esc(S.qtd[id] == null ? 1 : S.qtd[id]) + '" aria-label="Quantidade de folhas de ' + esc(f.nome) + '">' +
        '<button class="qtd-btn" data-acao="mais" data-id="' + id + '" aria-label="Uma folha a mais de ' + esc(f.nome) + '">+</button>' +
        (varias ? botoesImp(id) : '') +
        '<button class="tirar" data-acao="tirarDoPedido" data-id="' + id + '" aria-label="Tirar ' + esc(f.nome) + ' do pedido" title="Tirar do pedido">' + IC.x + '</button></div>';
    }).join('');
    var todasImp = S.sel.length && S.sel.every(function (id) { return impDe(id) === impDe(S.sel[0]); }) ? impDe(S.sel[0]) : '';
    var impHtml = varias
      ? '<div><h3>Mandar todas para</h3><div class="imp-escolha todas">' + impressorasReais().map(function (n) {
        var on = n === todasImp;
        var off = desligada(n);
        return '<button class="cor-' + corDe(n) + (on ? ' on' : '') + (off ? ' desl' : '') + '" data-acao="impTodas" data-id="' + esc(n) + '" aria-pressed="' + on + '"' + (off ? ' disabled title="Desligada"' : '') + '><span class="bola"></span>' + esc(nomeDe(n)) + (off ? ' <small>desligada</small>' : '') + '</button>';
      }).join('') + '</div>' + dividirHtml() + '<p class="nota" style="margin-top:8px">Ou escolha a impressora de cada foto na lista.</p></div>'
      : '<div class="caixa-cinza"><span>Impressora</span><b title="' + esc(nomeImpressora()) + '">' + esc(nomeImpressora() || 'Nenhuma') + '</b></div>';
    var todasIguais = S.sel.length && S.sel.every(function (id) { return qualDe(id) === qualDe(S.sel[0]); }) ? qualDe(S.sel[0]) : '';
    var quals = QUALIDADES.map(function (q) {
      var on = q.id === todasIguais;
      return '<button class="opcao' + (on ? ' on' : '') + '" data-acao="qualidadeTodas" data-id="' + q.id + '" aria-pressed="' + on + '"><b>' + q.t + '</b><small>' + q.d + '</small></button>';
    }).join('');
    conteudo.innerHTML =
      '<div class="ped' + (varias ? ' com-imp' : '') + '"><section class="ped-lista"><div class="titulo-linha"><h2>Qualidade, quantidade' + (varias ? ' e impressora' : '') + ' de cada foto</h2><span>Clique no número para digitar</span></div>' +
      '<div class="itens">' + itens + '</div></section>' +
      '<aside class="painel"><div><h3>Mudar a qualidade de todas</h3><div class="opcoes3">' + quals + '</div><p class="nota" style="margin-top:10px">Ou escolha a qualidade de cada foto na lista.</p></div>' +
      '<div class="caixa-cinza"><span>Papel</span><b>A4 · Papel arroz</b></div>' +
      impHtml +
      '<p class="nota">As fotos vão para a fila de impressão na ordem desta lista. Lá dá para mudar a ordem arrastando.</p>' +
      '<div class="total" id="totalPedido">Total: <strong>' + plural(total, 'folha', 'folhas') + '</strong></div></aside></div>';
    rodape.innerHTML =
      '<button class="btn btn-branco" data-acao="irLib">← Voltar às fotos</button>' +
      '<button class="btn btn-azul" data-acao="irPrev">Ver como vai sair →</button>';
  }

  function totalFolhas() {
    return S.sel.reduce(function (s, id) { return s + qtdFinal(id); }, 0);
  }

  function atualizarTotal() {
    var el = document.getElementById('totalPedido');
    if (el) el.innerHTML = 'Total: <strong>' + plural(totalFolhas(), 'folha', 'folhas') + '</strong>';
  }

  // ---------- 3. Como vai sair ----------
  var PREV = { k: 1, el: null, desenho: null, proporcao: 0 };

  // Ferramentas da barra embaixo da folha.
  var FERR = [
    { id: 'sel', nome: 'Selecionar', dica: 'Clique na foto ou num texto para escolher. Segure Ctrl para escolher mais de um.' },
    { id: 'area', nome: 'Área', dica: 'Clique, segure e arraste para marcar uma área.' },
    { id: 'recortar', nome: 'Recortar', dica: 'Escolha a parte da foto que fica.' },
    { id: 'fundo', nome: 'Apagar fundo', dica: 'Clique na cor do fundo da foto para apagar.' },
    { id: 'texto', nome: 'Texto', dica: 'Escreva um nome, idade ou frase.' },
    { id: 'cores', nome: 'Cores', dica: 'Brilho, contraste e cor mais viva.' },
    { id: 'espelhar', nome: 'Espelhar', dica: 'Espelhar, virar ou girar 90°.' },
    { id: 'grade', nome: 'Grade', dica: 'Quadriculado de 1 cm para alinhar. Não sai na impressão.' }
  ];
  var ICE = (function () {
    var a = '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">';
    var l = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
    return {
      sel: a + '<path d="M5 3v15l4-4 3 7 2.5-1-3-7h5.5z" fill="currentColor"/></svg>',
      area: a + '<rect x="3.5" y="5.5" width="17" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.2"/></svg>',
      recortar: a + '<path d="M7 2v15h15M2 7h15v15" ' + l + '/></svg>',
      fundo: a + '<path d="M4 20L15 9" ' + l + ' stroke-width="2.6"/><path d="M17 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="currentColor"/></svg>',
      texto: a + '<path d="M5 5h14M12 5v15" ' + l + ' stroke-width="2.8"/></svg>',
      cores: a + '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
      espelhar: a + '<path d="M11 4v16H3z" fill="currentColor"/><path d="M13 4v16h8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
      grade: a + '<path d="M4 4h16v16H4zM9.3 4v16M14.6 4v16M4 9.3h16M4 14.6h16" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
      desfazer: a + '<path d="M9 7L4 11l5 4" ' + l + '/><path d="M4 11h10a5 5 0 0 1 0 10h-3" ' + l + '/></svg>',
      refazer: a + '<path d="M15 7l5 4-5 4" ' + l + '/><path d="M20 11H10a5 5 0 0 0 0 10h3" ' + l + '/></svg>'
    };
  })();

  function focoAtual() {
    return S.sel.indexOf(S.foco) >= 0 ? S.foco : S.sel[0];
  }

  function edDe(f) { return Edicao.normalizar(f && f.edicao); }

  // Foto com recorte ou partes apagadas: redesenhada num canvas (fica guardada para não refazer).
  var PROC = {};
  var PROC_ID = {};
  var ultimaUrl = {};
  function urlVisivel(f) {
    var ed = edDe(f);
    if (!Edicao.mexeNosPixels(ed)) return { url: fotoUrl(f.id), pronto: true };
    var chave = f.id + '|' + Edicao.chavePixels(ed);
    if (PROC[chave] && PROC[chave] !== 'carregando') { ultimaUrl[f.id] = PROC[chave]; return { url: PROC[chave], pronto: true }; }
    if (!PROC[chave]) {
      PROC[chave] = 'carregando';
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          Edicao.processar(img, ed, 1800).toBlob(function (b) {
            if (!b) { delete PROC[chave]; return; }
            var url = URL.createObjectURL(b);
            PROC[chave] = url;
            var lista = PROC_ID[f.id] || (PROC_ID[f.id] = []);
            lista.push(chave);
            while (lista.length > 6) { var velha = lista.shift(); if (PROC[velha] && PROC[velha] !== ultimaUrl[f.id]) URL.revokeObjectURL(PROC[velha]); delete PROC[velha]; }
            var g = fotoPorId(f.id);
            if (S.tela === 'prev' && S.foco === f.id && g && f.id + '|' + Edicao.chavePixels(g.edicao) === chave) trocarFotoVisivel(url);
          }, 'image/png');
        } catch (e) {
          delete PROC[chave];
          avisar('Não deu para editar esta foto.', 'erro');
        }
      };
      img.onerror = function () { delete PROC[chave]; };
      img.src = fotoUrl(f.id);
    }
    return { url: ultimaUrl[f.id] || fotoUrl(f.id), pronto: false };
  }

  function trocarFotoVisivel(url) {
    ultimaUrl[S.foco] = url;
    var caixa = document.getElementById('caixaFoto');
    if (!caixa) return;
    caixa.classList.remove('processando');
    caixa.querySelector('img').src = url;
    if (PREV.desenho) PREV.desenho.trocarUrl(url);
  }

  function renderPrev() {
    var fid = focoAtual();
    S.foco = fid;
    var f = fotoPorId(fid);
    var fm = Layout.normalizarForma(f.forma);
    var ed = edDe(f);
    S.selTextos = (S.selTextos || []).filter(function (id) { return ed.textos.some(function (t) { return t.id === id; }); });
    var emForma = fm.tipo !== 'folha';
    var minis = S.sel.map(function (id) {
      var x = fotoPorId(id);
      var on = id === fid;
      var aj = fotoMexida(x) ? '<span class="ajustada">ajustada</span>' : '';
      return '<button class="mini-btn' + (on ? ' on' : '') + '" data-acao="focar" data-id="' + id + '" aria-pressed="' + on + '">' +
        '<span class="mini">' + mini(id) + '</span><b>' + esc(x.nome) + '</b>' + aj + '<small>' + plural(qtdFinal(id), 'folha', 'folhas') + '</small></button>';
    }).join('');
    var legenda = plural(qtdFinal(fid), 'folha', 'folhas') + ' desta foto · o ajuste vale para todas elas';
    if (emForma) legenda = esc(Layout.descreverForma(fm)) + ' em cada folha · ' + legenda;
    var src = urlVisivel(f);
    conteudo.innerHTML =
      '<div class="prev">' + ladoEsq(f, fm, ed) +
      '<div class="prev-esq" id="prevEsq">' +
      '<div class="pagina-wrap ferr-' + S.ferr + '" id="paginaWrap"><div class="pagina' + (S.molduraVisivel ? ' editando' : '') + '" id="pagina">' +
      '<div class="caixa-foto' + (emForma ? ' fantasma' : '') + (src.pronto ? '' : ' processando') + '" id="caixaFoto" tabindex="0" role="img" aria-label="Foto ' + esc(f.nome) + '. Use as setas do teclado para mover, + e − para o tamanho e R para girar.">' +
      '<img src="' + src.url + '" alt="" draggable="false"></div>' +
      (emForma ? '<div class="formas-camada" id="formasCamada"></div>' : '<div class="textos-camada" id="textosCamada"></div>') +
      (S.grade ? '<div class="grade-camada" id="gradeCamada" aria-hidden="true"></div>' : '') +
      (margemImp() ? '<div class="margem-impressao" id="margemImp" aria-hidden="true"></div>' : '') +
      '<div class="textos-alvo" id="textosAlvo"></div></div>' +
      '<div class="moldura" id="moldura"' + (S.molduraVisivel ? '' : ' hidden') + '>' +
      '<button class="alca girar" data-alca="girar" aria-label="Girar: segure e arraste em volta" title="Segure e gire">' + IC.girar + '</button>' +
      '<button class="alca c1" data-alca="escala" aria-label="Tamanho" title="Segure e puxe"></button>' +
      '<button class="alca c2" data-alca="escala" aria-label="Tamanho" title="Segure e puxe"></button>' +
      '<button class="alca c3" data-alca="escala" aria-label="Tamanho" title="Segure e puxe"></button>' +
      '<button class="alca c4" data-alca="escala" aria-label="Tamanho" title="Segure e puxe"></button>' +
      '</div><div class="area-marca" id="areaMarca" hidden></div></div>' +
      '<span class="prev-legenda">' + legenda + '</span>' +
      (margemImp() ? '<span class="prev-margem"><span class="traco" aria-hidden="true"></span>Linha vermelha: limite da impressora. O que fica fora dela (' + margemImp() + ' mm da borda) não sai.</span>' : '') +
      renderBarra() + '</div>' +
      '<aside class="prev-dir"><h2>Fotos do pedido</h2><div class="miniaturas">' + minis + '</div>' +
      '<div class="ajuda"><h3>Como ajustar</h3>' +
      (emForma ? '<span>A foto fica dentro do formato. O que está fora não sai no papel.' + (fm.qtd > 1 ? ' Ajuste a primeira cópia; as outras copiam.' : '') + '</span>' : '') +
      '<span><b>Mover:</b> clique na foto, segure e arraste.</span>' +
      '<span><b>Tamanho:</b> segure um quadradinho do canto e puxe na diagonal.</span>' +
      '<span><b>Girar:</b> segure a seta redonda e gire.</span>' +
      '<span><b>Editar:</b> use a barra embaixo da folha. Errou? Clique em Desfazer.</span>' +
      '<span class="agora" id="agora"></span></div>' +
      '<button class="btn btn-branco" data-acao="original" style="height:56px;font-size:18px">Voltar a foto como veio</button></aside></div>';
    rodape.innerHTML =
      '<button class="btn btn-branco" data-acao="irPedido">← Mudar o pedido</button>' +
      '<button class="btn btn-azul" data-acao="irImp">Está certo, ir para a fila →</button>';
    montarEditor();
    if (S.focarTexto) {
      S.focarTexto = false;
      var campo = document.getElementById('txtEd');
      if (campo) { campo.focus(); campo.select(); }
    }
  }

  function renderBarra() {
    var h = S.hist[S.foco] || { des: [], ref: [] };
    return '<div class="barra-ed" id="barraEd" role="toolbar" aria-label="Ferramentas para mexer na foto">' + FERR.map(function (x) {
      var on = x.id === 'grade' ? S.grade : (x.id === 'texto' ? S.ferr === 'sel' && S.selTextos.length > 0 : S.ferr === x.id);
      return '<button class="ed-btn' + (on ? ' on' : '') + '" data-acao="ferr" data-id="' + x.id + '" title="' + esc(x.dica) + '" aria-pressed="' + on + '">' + ICE[x.id] + '<span>' + x.nome + '</span></button>';
    }).join('') + '<span class="ed-sep" aria-hidden="true"></span>' +
      '<button class="ed-btn" data-acao="desfazer" title="Desfazer (Ctrl+Z)"' + (h.des.length ? '' : ' disabled') + '>' + ICE.desfazer + '<span>Desfazer</span></button>' +
      '<button class="ed-btn" data-acao="refazer" title="Refazer (Ctrl+Y)"' + (h.ref.length ? '' : ' disabled') + '>' + ICE.refazer + '<span>Refazer</span></button></div>';
  }

  function atualizarBarra() {
    var b = document.getElementById('barraEd');
    if (b) b.outerHTML = renderBarra();
  }

  // Painel pequeno que aparece em cima da barra, com as opções da ferramenta.
  function renderPop(f, ed) {
    var corpo = '';
    var titulo = '';
    if (S.areaPend) {
      titulo = 'Área marcada';
      corpo = '<p>O que fazer com a parte da foto que você marcou?</p><div class="pop-linha">' +
        '<button class="btn btn-azul" data-acao="areaRecortar">Ficar só com esta parte</button>' +
        '<button class="btn btn-branco" data-acao="areaApagar">Apagar esta parte</button>' +
        '<button class="btn btn-branco" data-acao="fecharPop">Cancelar</button></div>';
    } else if (S.ferr === 'area') {
      titulo = 'Área';
      corpo = '<p>Clique na folha, segure e arraste. O que ficar todo dentro do retângulo é escolhido. Se marcar só um pedaço da foto, dá para ficar só com ele ou apagar.</p>';
    } else if (S.ferr === 'fundo') {
      titulo = 'Apagar fundo';
      corpo = '<p>Clique na cor do fundo, em cima da foto. O que for apagado fica sem tinta (o branco do papel).' + (ed.fundo.length ? ' Já ' + plural(ed.fundo.length, 'clique', 'cliques') + '.' : '') + '</p>' +
        '<label class="pop-ctl"><span>Quanto apagar</span><input type="range" min="10" max="120" step="5" value="' + S.tolFundo + '" data-tol aria-label="Quanto apagar de cores parecidas"><b id="tolTxt">' + S.tolFundo + '</b></label>' +
        '<div class="pop-linha">' + (ed.fundo.length || ed.apagar.length ? '<button class="btn btn-branco" data-acao="fundoLimpar">Desapagar tudo</button>' : '') +
        '<button class="btn btn-azul" data-acao="fecharPop">Pronto</button></div>';
    } else if (S.ferr === 'cores') {
      titulo = 'Cores';
      var c = ed.cores;
      var ctl = function (k, nome, min, max) {
        return '<label class="pop-ctl"><span>' + nome + '</span><input type="range" min="' + min + '" max="' + max + '" value="' + c[k] + '" data-cor="' + k + '"><b id="cor_' + k + '">' + c[k] + '%</b></label>';
      };
      corpo = ctl('b', 'Brilho', 50, 150) + ctl('c', 'Contraste', 50, 150) + ctl('s', 'Cor mais viva', 0, 200) +
        '<div class="pop-linha"><button class="btn btn-branco" data-acao="coresNormal">Voltar ao normal</button><button class="btn btn-azul" data-acao="fecharPop">Pronto</button></div>';
    } else if (S.ferr === 'espelhar') {
      titulo = 'Espelhar e girar';
      corpo = '<div class="pop-linha">' +
        '<button class="btn btn-branco' + (ed.espelho.h ? ' on' : '') + '" data-acao="espelharH">↔ Espelhar</button>' +
        '<button class="btn btn-branco' + (ed.espelho.v ? ' on' : '') + '" data-acao="espelharV">↕ Virar de cabeça para baixo</button>' +
        '<button class="btn btn-branco" data-acao="girar90">⟳ Girar 90°</button></div>';
    } else if (S.selTextos.length === 1) {
      var t = ed.textos.find(function (x) { return x.id === S.selTextos[0]; });
      titulo = 'Texto';
      corpo = '<textarea id="txtEd" data-txt rows="2" aria-label="O que está escrito">' + esc(t.t) + '</textarea>' +
        '<div class="pop-linha fontes">' + Object.keys(Edicao.FONTES).map(function (k) {
          var fo = Edicao.FONTES[k];
          return '<button class="chip-btn' + (t.fonte === k ? ' on' : '') + '" data-acao="txtFonte" data-id="' + k + '" style="font-family:' + esc(fo.css) + ';font-weight:' + fo.peso + '">' + esc(fo.nome) + '</button>';
        }).join('') + '</div>' +
        '<div class="pop-linha cores-txt">' + Edicao.CORES.map(function (cor) {
          return '<button class="amostra' + (t.cor === cor ? ' on' : '') + '" data-acao="txtCor" data-id="' + cor + '" style="background:' + cor + '" aria-label="Cor ' + cor + '"></button>';
        }).join('') + '</div>' +
        '<div class="pop-linha"><span class="ctl"><button class="qtd-btn p" data-acao="txtMenor" aria-label="Letra menor">−</button><b class="num" title="Tamanho da letra">' + Math.round(t.tam) + '</b><button class="qtd-btn p" data-acao="txtMaior" aria-label="Letra maior">+</button></span>' +
        '<label class="check-linha"><input type="checkbox" data-txt-contorno' + (t.contorno ? ' checked' : '') + '> Contorno</label>' +
        '<button class="btn btn-branco" data-acao="txtDuplicar">Duplicar</button><button class="btn btn-branco perigo" data-acao="txtApagar">Apagar texto</button></div>';
    } else if (S.selTextos.length > 1) {
      titulo = plural(S.selTextos.length, 'texto escolhido', 'textos escolhidos');
      corpo = '<p>Arraste um deles para mover todos juntos.</p><div class="pop-linha"><button class="btn btn-branco perigo" data-acao="txtApagar">Apagar os textos escolhidos</button></div>';
    }
    if (!corpo) return '';
    return '<div class="pop-ed" id="popEd" role="dialog" aria-label="' + esc(titulo) + '"><div class="pop-topo"><h3>' + esc(titulo) + '</h3>' +
      '<button class="pop-fechar" data-acao="fecharPop" aria-label="Fechar">×</button></div>' + corpo + '</div>';
  }

  // Painel da esquerda: os formatos, ou as opções da ferramenta que está em uso.
  function ladoEsq(f, fm, ed) {
    var pop = renderPop(f, ed);
    return pop ? '<aside class="prev-ferr com-pop" aria-label="Opções da ferramenta">' + pop + '</aside>' : renderFerramentas(f, fm);
  }

  function atualizarPop() {
    var f = fotoPorId(S.foco);
    var lado = document.querySelector('.prev-ferr');
    if (lado) lado.outerHTML = ladoEsq(f, Layout.normalizarForma(f.forma), edDe(f));
    atualizarBarra();
  }

  // ---------- desfazer / refazer ----------
  function foto0() { return fotoPorId(S.foco); }
  function retrato(f) {
    return JSON.stringify({ a: Layout.normalizar(f.ajuste), f: Layout.normalizarForma(f.forma), e: edDe(f) });
  }
  function guardarHist(antes, id) {
    var f = fotoPorId(id || S.foco);
    if (!f || !antes || antes === retrato(f)) return;
    var h = S.hist[f.id] || (S.hist[f.id] = { des: [], ref: [] });
    h.des.push(antes);
    if (h.des.length > 80) h.des.shift();
    h.ref = [];
  }
  function marcarAntes() { var f = foto0(); if (f && !S.antes) S.antes = retrato(f); }
  function confirmarAntes() { if (S.antes) { guardarHist(S.antes); S.antes = null; atualizarBarra(); } }
  function voltarPara(f, txt) {
    var o = JSON.parse(txt);
    f.ajuste = o.a;
    f.forma = o.f;
    f.edicao = o.e;
    clearTimeout(salvarTimer);
    clearTimeout(salvarEdTimer);
    S.areaPend = null;
    chamar(api.salvarForma(f.id, f.forma, f.ajuste));
    chamar(api.salvarEdicao(f.id, f.edicao));
    render();
  }

  var salvarEdTimer = null;
  function salvarEd(id, imediato) {
    clearTimeout(salvarEdTimer);
    var salvar = function () { var f = fotoPorId(id); if (f) chamar(api.salvarEdicao(id, edDe(f))); };
    if (imediato) salvar(); else salvarEdTimer = setTimeout(salvar, 350);
  }

  // Muda a edição da foto em foco, guarda para desfazer e desenha de novo.
  function mudarEd(fn) {
    var f = foto0();
    if (!f) return;
    var antes = retrato(f);
    var ed = edDe(f);
    fn(ed);
    f.edicao = Edicao.normalizar(ed);
    guardarHist(antes);
    salvarEd(f.id, true);
    render();
  }

  // Desenhos pequenos dos formatos, para os botões.
  var ICF = (function () {
    var a = '<svg width="34" height="34" viewBox="0 0 34 34" fill="#e8eefb" stroke="#1f5fbf" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true">';
    return {
      folha: a + '<rect x="9" y="4" width="16" height="26" rx="1.5"></rect></svg>',
      circulo: a + '<circle cx="17" cy="17" r="13"></circle></svg>',
      quadrado: a + '<rect x="5" y="5" width="24" height="24"></rect></svg>',
      arredondado: a + '<rect x="5" y="5" width="24" height="24" rx="6"></rect></svg>',
      coracao: a + '<path d="M17 29C13 25 4 20 4 12.5 4 8 7.5 5 11 5c2.8 0 4.8 1.6 6 4 1.2-2.4 3.2-4 6-4 3.5 0 7 3 7 7.5C30 20 21 25 17 29z"></path></svg>',
      retangulo: a + '<rect x="3" y="9" width="28" height="16"></rect></svg>',
      oval: a + '<ellipse cx="17" cy="17" rx="10" ry="14"></ellipse></svg>'
    };
  })();

  function renderFerramentas(f, fm) {
    var botoes = Object.keys(Layout.FORMAS).map(function (tipo) {
      var on = fm.tipo === tipo;
      return '<button class="forma-btn' + (on ? ' on' : '') + '" data-acao="formaTipo" data-id="' + tipo + '" aria-pressed="' + on + '">' +
        ICF[tipo] + '<span>' + esc(Layout.FORMAS[tipo].nome) + '</span></button>';
    }).join('');
    var mais = '';
    if (fm.tipo !== 'folha') {
      var d = Layout.FORMAS[fm.tipo];
      var campo = function (c, rotulo) {
        return '<div class="campo-forma"><span class="rot">' + rotulo + '</span><span class="ctl">' +
          '<button class="qtd-btn p" data-acao="formaMenos" data-id="' + c + '" aria-label="' + rotulo + ' menor">−</button>' +
          '<span class="cm-caixa"><input class="cm-input" inputmode="decimal" data-forma-campo="' + c + '" value="' + Layout.cm(fm[c]) + '" aria-label="' + rotulo + ' em centímetros"><span class="un">cm</span></span>' +
          '<button class="qtd-btn p" data-acao="formaMais" data-id="' + c + '" aria-label="' + rotulo + ' maior">+</button></span></div>';
      };
      var tam = d.igual ? campo('w', fm.tipo === 'circulo' ? 'Diâmetro' : (fm.tipo === 'coracao' ? 'Largura' : 'Lado')) : campo('w', 'Largura') + campo('h', 'Altura');
      var atalhos = d.igual ? '<div class="atalhos">' + [19, 15, 10, 5, 4].map(function (c) {
        return '<button class="chip-btn' + (fm.w === c * 10 ? ' on' : '') + '" data-acao="formaAtalho" data-id="' + c + '">' + c + ' cm</button>';
      }).join('') + '</div>' : '';
      var max = Layout.cabem(fm.w, fm.h);
      var qtd = '<div class="campo-forma"><span class="rot">Quantos na folha</span><span class="ctl">' +
        '<button class="qtd-btn p" data-acao="formaQtdMenos" aria-label="Um a menos"' + (fm.qtd <= 1 ? ' disabled' : '') + '>−</button>' +
        '<b class="num">' + fm.qtd + '</b>' +
        '<button class="qtd-btn p" data-acao="formaQtdMais" aria-label="Um a mais"' + (fm.qtd >= max ? ' disabled' : '') + '>+</button></span></div>' +
        (max > 1
          ? '<button class="btn btn-branco encher" data-acao="formaEncher"' + (fm.qtd >= max ? ' disabled' : '') + '>Encher a folha (cabem ' + max + ')</button>'
          : '<small class="dica-forma">Nesse tamanho cabe só 1 na folha.</small>');
      var linha = '<label class="check-linha"><input type="checkbox" data-forma-linha' + (fm.linha ? ' checked' : '') + '> Linha fininha para recortar</label>';
      mais = '<h3>Tamanho</h3>' + tam + atalhos + '<h3>Na folha</h3>' + qtd + linha;
    } else {
      mais = '<p class="dica-forma">A foto sai na folha A4 inteira. Para recortar em círculo, quadrado ou outro formato, escolha acima.</p>';
    }
    return '<aside class="prev-ferr" aria-label="Ferramentas"><h2>Formato</h2><div class="formas">' + botoes + '</div>' + mais + '</aside>';
  }

  function fotoMexida(f) {
    return !!f && (!Layout.ehPadrao(f.ajuste) || !Layout.ehFolha(f.forma) || !Edicao.ehPadrao(f.edicao));
  }

  function medirPagina() {
    var area = document.getElementById('prevEsq');
    var wrap = document.getElementById('paginaWrap');
    if (!area || !wrap) return;
    var altura = Math.max(300, Math.min(area.clientHeight - (document.getElementById('margemImp') ? 84 : 50) - 74, (area.clientWidth - 40) * 297 / 210, 900));
    var largura = altura * 210 / 297;
    wrap.style.width = largura + 'px';
    wrap.style.height = altura + 'px';
    PREV.k = largura / 210;
    var m = document.getElementById('margemImp');
    if (m) { var px = margemImp() * PREV.k; m.style.left = m.style.top = m.style.right = m.style.bottom = px + 'px'; }
  }

  // Margem que a impressora não imprime, em mm (vem das Configurações).
  function margemImp() {
    var m = Number(S.cfg && S.cfg.margem);
    return m === 0 || m === 3 || m === 5 ? m : 3;
  }

  // Tamanho visível da foto dentro da caixa A4 (a foto é encaixada sem cortar).
  function areaVisivel(c) {
    var ia = PREV.proporcao;
    if (!ia) return c;
    var w = c.w, h = c.h;
    if (ia > w / h) h = w / ia; else w = h * ia;
    return { left: c.left + (c.w - w) / 2, top: c.top + (c.h - h) / 2, w: w, h: h, r: c.r };
  }

  function formaDoFoco() {
    var f = fotoPorId(S.foco);
    return Layout.normalizarForma(f && f.forma);
  }

  // Retângulo da foto na folha, em mm (antes do giro).
  function retanguloFoto(aj) {
    var fm = formaDoFoco();
    if (fm.tipo === 'folha') return areaVisivel(Layout.caixa(aj));
    var p0 = Layout.posicoes(fm)[0];
    var r = Layout.fotoNaForma(aj, fm, PREV.proporcao);
    return { left: p0.left + r.left, top: p0.top + r.top, w: r.w, h: r.h, r: r.r };
  }

  function aplicarAjuste(aj) {
    var c = retanguloFoto(aj);
    var k = PREV.k;
    ['caixaFoto', 'moldura'].forEach(function (idEl) {
      var el = document.getElementById(idEl);
      if (!el) return;
      el.style.left = (c.left * k) + 'px';
      el.style.top = (c.top * k) + 'px';
      el.style.width = (c.w * k) + 'px';
      el.style.height = (c.h * k) + 'px';
      el.style.transform = 'rotate(' + c.r + 'deg)';
    });
    if (PREV.desenho) PREV.desenho.atualizar(aj, PREV.proporcao);
    var imgFoto = document.querySelector('#caixaFoto img');
    if (imgFoto) Desenho.visual(imgFoto, edDe(foto0()), 0);
    var a = Layout.normalizar(aj);
    var giro = ((Math.round(a.r) % 360) + 360) % 360;
    var agora = document.getElementById('agora');
    if (agora) agora.textContent = 'Agora: tamanho ' + Math.round(a.s * 100) + '% · giro ' + giro + '°';
  }

  var salvarTimer = null;
  function guardarAjuste(id, aj, imediato) {
    var f = fotoPorId(id);
    if (!f) return;
    f.ajuste = Layout.normalizar(aj);
    clearTimeout(salvarTimer);
    var salvar = function () { chamar(api.salvarAjuste(id, f.ajuste)); };
    if (imediato) salvar(); else salvarTimer = setTimeout(salvar, 400);
  }

  // Troca o formato da foto em foco (e, se vier, o ajuste) e salva.
  function mudarForma(forma, ajuste) {
    var f = fotoPorId(S.foco);
    if (!f) return;
    var antes = retrato(f);
    var o0 = origemDe(f.forma);
    f.forma = Layout.normalizarForma(forma);
    if (ajuste) f.ajuste = Layout.normalizar(ajuste);
    // Os textos ficam no mesmo lugar da folha (as medidas deles contam a partir do formato).
    var o1 = origemDe(f.forma);
    var ed = edDe(f);
    if (ed.textos.length && (o0.x !== o1.x || o0.y !== o1.y)) {
      ed.textos.forEach(function (t) { t.x += o0.x - o1.x; t.y += o0.y - o1.y; });
      f.edicao = Edicao.normalizar(ed);
      salvarEd(f.id, true);
    }
    guardarHist(antes);
    clearTimeout(salvarTimer);
    render();
    chamar(api.salvarForma(f.id, f.forma, f.ajuste));
  }

  // Muda o tamanho do formato; o ajuste acompanha, para a foto continuar no mesmo lugar dentro dele.
  function mudarTamanho(campo, mm) {
    var f = fotoPorId(S.foco);
    if (!f) return;
    var fm = Layout.normalizarForma(f.forma);
    if (fm.tipo === 'folha' || !isFinite(mm)) return;
    var nova = Object.assign({}, fm);
    nova[campo] = mm;
    if (Layout.FORMAS[fm.tipo].igual) nova.h = nova.w;
    nova = Layout.normalizarForma(nova);
    var fx = nova.w / fm.w, fy = nova.h / fm.h;
    var a = Layout.normalizar(f.ajuste);
    mudarForma(nova, { s: a.s, x: a.x * fx, y: a.y * fy, r: a.r });
  }

  function mostrarMoldura(v) {
    S.molduraVisivel = v;
    var m = document.getElementById('moldura');
    if (m) m.hidden = !v;
    var p = document.getElementById('pagina');
    if (p) p.classList.toggle('editando', v);
  }

  // Onde ficam os textos: na folha inteira, ou dentro da primeira cópia do formato.
  function origemTextos() { return origemDe(formaDoFoco()); }
  function origemDe(forma) {
    var fm = Layout.normalizarForma(forma);
    if (fm.tipo === 'folha') return { x: 0, y: 0, w: 210, h: 297 };
    var p0 = Layout.posicoes(fm)[0];
    return { x: p0.left, y: p0.top, w: p0.w, h: p0.h };
  }

  // Desenha os textos (os que aparecem e os "alvos" invisíveis para clicar e arrastar).
  function redesenharTextos() {
    var f = foto0();
    if (!f) return;
    var ed = edDe(f);
    var k = PREV.k;
    var camada = document.getElementById('textosCamada');
    if (camada) { camada.innerHTML = ''; if (ed.textos.length) Desenho.textos(camada, ed.textos, k, 'px'); }
    if (PREV.desenho) PREV.desenho.atualizar(f.ajuste, PREV.proporcao, ed);
    var alvo = document.getElementById('textosAlvo');
    if (!alvo) return;
    alvo.innerHTML = '';
    var o = origemTextos();
    var um = S.selTextos.length === 1;
    ed.textos.forEach(function (t) {
      var el = document.createElement('div');
      var on = S.selTextos.indexOf(t.id) >= 0;
      el.className = 'texto-alvo' + (on ? ' on' : '');
      el.setAttribute('data-id', t.id);
      Edicao.estiloTexto(el, Object.assign({}, t, { x: t.x + o.x, y: t.y + o.y, t: t.t || ' ' }), k, 'px');
      el.style.color = 'transparent';
      el.style.webkitTextStroke = '';
      if (on && um) {
        el.insertAdjacentHTML('beforeend', '<span class="alca c4" data-alca="escala" title="Segure e puxe para mudar o tamanho"></span>' +
          '<span class="alca girar" data-alca="girar" title="Segure e gire">' + IC.girar + '</span>');
      }
      alvo.appendChild(el);
    });
  }

  // Ponto da folha (mm) → ponto na foto que aparece (u, v de 0 a 1).
  function pontoNaFoto(p) {
    var f = foto0();
    var c = retanguloFoto(f.ajuste);
    var cx = c.left + c.w / 2, cy = c.top + c.h / 2;
    var a = -c.r * Math.PI / 180;
    var dx = p.x - cx, dy = p.y - cy;
    var x = dx * Math.cos(a) - dy * Math.sin(a);
    var y = dx * Math.sin(a) + dy * Math.cos(a);
    var u = (x + c.w / 2) / c.w, v = (y + c.h / 2) / c.h;
    return { u: u, v: v, dentro: u >= 0 && u <= 1 && v >= 0 && v <= 1 };
  }

  // Cantos da foto na folha (mm), já girada.
  function cantosFoto() {
    var f = foto0();
    var c = retanguloFoto(f.ajuste);
    var cx = c.left + c.w / 2, cy = c.top + c.h / 2;
    var a = c.r * Math.PI / 180;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) {
      var x = s[0] * c.w / 2, y = s[1] * c.h / 2;
      return { x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) };
    });
  }

  // Com a grade ligada, o centro do que é arrastado "gruda" a cada 5 mm (e no meio da folha).
  function grudar(v, meio) {
    if (!S.grade) return v;
    if (meio != null && Math.abs(v - meio) < 2) return meio;
    var g = Math.round(v / 5) * 5;
    return Math.abs(v - g) < 1.5 ? g : v;
  }

  function montarEditor() {
    medirPagina();
    var fid = S.foco;
    var f = fotoPorId(fid);
    if (!f) return;
    PREV.proporcao = 0;
    PREV.desenho = null;
    var camada = document.getElementById('formasCamada');
    var src = urlVisivel(f);
    if (camada) {
      PREV.desenho = Desenho.montar(camada, { url: src.url, forma: f.forma, ajuste: f.ajuste, proporcao: 0, k: PREV.k, u: 'px', edicao: edDe(f) });
    }
    var grade = document.getElementById('gradeCamada');
    if (grade) grade.style.backgroundSize = (10 * PREV.k) + 'px ' + (10 * PREV.k) + 'px';
    var img = document.querySelector('#caixaFoto img');
    var medirImg = function () {
      if (img.naturalWidth && img.naturalHeight) { PREV.proporcao = img.naturalWidth / img.naturalHeight; aplicarAjuste(f.ajuste); }
    };
    img.addEventListener('load', medirImg);
    if (img.complete) medirImg();
    aplicarAjuste(f.ajuste);
    redesenharTextos();
    if (S.areaPendMm) mostrarArea(S.areaPendMm);
    var wrap = document.getElementById('paginaWrap');
    var caixa = document.getElementById('caixaFoto');
    var D = null;

    function mmDe(e) {
      var r = wrap.getBoundingClientRect();
      var z = r.width / (wrap.offsetWidth || 1);
      return { x: (e.clientX - r.left) / (PREV.k * z), y: (e.clientY - r.top) / (PREV.k * z) };
    }

    function escolherFoto(somar) {
      if (somar) mostrarMoldura(!S.molduraVisivel);
      else if (!S.molduraVisivel) { S.selTextos = []; mostrarMoldura(true); }
      redesenharTextos();
      atualizarPop();
    }
    function escolherTexto(id, somar) {
      var i = S.selTextos.indexOf(id);
      if (somar) { if (i >= 0) S.selTextos.splice(i, 1); else S.selTextos.push(id); }
      else if (i < 0) { S.selTextos = [id]; mostrarMoldura(false); }
      redesenharTextos();
      atualizarPop();
    }

    function comecar(e, modo, alvo) {
      e.preventDefault();
      e.stopPropagation();
      try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      var ed = edDe(f);
      var p0 = mmDe(e);
      D = { modo: modo, alvo: alvo, p0: p0, antes: retrato(f), a0: Layout.normalizar(f.ajuste), t0: {}, mudou: false };
      ed.textos.forEach(function (t) { if (S.selTextos.indexOf(t.id) >= 0) D.t0[t.id] = { x: t.x, y: t.y, tam: t.tam, r: t.r }; });
      var o = origemTextos();
      if (alvo === 'foto') {
        var rc = retanguloFoto(D.a0);
        D.c = { x: rc.left + rc.w / 2, y: rc.top + rc.h / 2 };
      } else {
        var t = D.t0[alvo] || ed.textos.find(function (x) { return x.id === alvo; });
        D.c = { x: o.x + t.x, y: o.y + t.y };
        if (!D.t0[alvo]) D.t0[alvo] = { x: t.x, y: t.y, tam: t.tam, r: t.r };
      }
      D.d0 = Math.max(2, Math.hypot(p0.x - D.c.x, p0.y - D.c.y));
      D.ang0 = Math.atan2(p0.y - D.c.y, p0.x - D.c.x);
      S.arrastando = true;
      wrap.addEventListener('pointermove', mexer);
      wrap.addEventListener('pointerup', soltar);
      wrap.addEventListener('pointercancel', soltar);
    }

    function mexer(e) {
      if (!D) return;
      var p = mmDe(e);
      if (D.modo === 'area') { D.p1 = p; mostrarArea(retArea(D.p0, p)); return; }
      var ed = edDe(f);
      var a = Object.assign({}, D.a0);
      var dx = p.x - D.p0.x, dy = p.y - D.p0.y;
      var o = origemTextos();
      if (D.modo === 'mover') {
        dx = grudar(D.c.x + dx, o.x + o.w / 2) - D.c.x;
        dy = grudar(D.c.y + dy, o.y + o.h / 2) - D.c.y;
        if (S.molduraVisivel || D.alvo === 'foto') { a.x = D.a0.x + dx; a.y = D.a0.y + dy; }
        ed.textos.forEach(function (t) { var t0 = D.t0[t.id]; if (t0) { t.x = t0.x + dx; t.y = t0.y + dy; } });
      } else {
        var d = Math.hypot(p.x - D.c.x, p.y - D.c.y);
        var ang = (Math.atan2(p.y - D.c.y, p.x - D.c.x) - D.ang0) * 180 / Math.PI;
        if (D.alvo === 'foto') {
          if (D.modo === 'escala') a.s = D.a0.s * d / D.d0;
          else a.r = Layout.grudarGiro(D.a0.r + ang);
        } else {
          var t = ed.textos.find(function (x) { return x.id === D.alvo; });
          var t0 = D.t0[D.alvo];
          if (D.modo === 'escala') t.tam = Math.max(3, Math.min(150, t0.tam * d / D.d0));
          else t.r = Layout.grudarGiro(t0.r + ang);
        }
      }
      D.mudou = true;
      f.ajuste = Layout.normalizar(a);
      f.edicao = Edicao.normalizar(ed);
      aplicarAjuste(f.ajuste);
      redesenharTextos();
    }

    function soltar() {
      if (!D) return;
      wrap.removeEventListener('pointermove', mexer);
      wrap.removeEventListener('pointerup', soltar);
      wrap.removeEventListener('pointercancel', soltar);
      var fim = D;
      D = null;
      S.arrastando = false;
      if (fim.modo === 'area') { terminarArea(fim); return; }
      if (fim.mudou) {
        guardarHist(fim.antes);
        guardarAjuste(fid, f.ajuste, true);
        salvarEd(fid, true);
        atualizarEtiquetaAjustada(fid);
        atualizarBarra();
        var tam = document.querySelector('#popEd .num');
        var t = S.selTextos.length === 1 && edDe(f).textos.find(function (x) { return x.id === S.selTextos[0]; });
        if (tam && t) tam.textContent = Math.round(t.tam);
      }
      if (S.renderPendente) { S.renderPendente = false; render(); }
    }

    function retArea(a, b) {
      return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
    }

    // Fim da marcação de área: escolhe o que ficou dentro, ou oferece recortar/apagar o pedaço da foto.
    function terminarArea(fim) {
      var r = fim.p1 ? retArea(fim.p0, fim.p1) : null;
      if (!r || r.w < 2 || r.h < 2) { mostrarArea(null); return; }
      var dentro = function (p) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; };
      var z = wrap.getBoundingClientRect().width / (wrap.offsetWidth || 1);
      var base = wrap.getBoundingClientRect();
      var textos = [];
      document.querySelectorAll('#textosAlvo .texto-alvo').forEach(function (el) {
        var b = el.getBoundingClientRect();
        var a = { x: (b.left - base.left) / (PREV.k * z), y: (b.top - base.top) / (PREV.k * z) };
        var c = { x: (b.right - base.left) / (PREV.k * z), y: (b.bottom - base.top) / (PREV.k * z) };
        if (dentro(a) && dentro(c)) textos.push(el.getAttribute('data-id'));
      });
      var fotoToda = cantosFoto().every(dentro);
      if (textos.length || fotoToda) {
        S.selTextos = textos;
        S.molduraVisivel = fotoToda;
        S.ferr = 'sel';
        S.areaPendMm = null;
        render();
        return;
      }
      // Pedaço da foto: passa os cantos da área para a foto original.
      var ed = edDe(f);
      var pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(function (q) {
        var pf = pontoNaFoto({ x: q[0], y: q[1] });
        return Edicao.pontoNaOriginal(ed, Math.min(1, Math.max(0, pf.u)), Math.min(1, Math.max(0, pf.v)));
      });
      var xs = pts.map(function (q) { return q.x; }), ys = pts.map(function (q) { return q.y; });
      var x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys);
      if (x2 - x1 < 0.01 || y2 - y1 < 0.01) { mostrarArea(null); avisar('Marque em cima da foto.'); return; }
      S.areaPend = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      S.areaPendMm = r;
      atualizarPop();
    }

    function cliqueFundo(p) {
      var q = pontoNaFoto(p);
      if (!q.dentro) { avisar('Clique em cima da foto, na cor do fundo.'); return; }
      var ed = edDe(f);
      var pt = Edicao.pontoNaOriginal(ed, q.u, q.v);
      mudarEd(function (e) { e.fundo.push({ x: pt.x, y: pt.y, t: S.tolFundo }); });
    }

    wrap.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || D) return;
      var p = mmDe(e);
      var alca = e.target.closest('.alca');
      var tAlvo = e.target.closest('.texto-alvo');
      if (S.ferr === 'area') {
        e.preventDefault();
        try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
        S.areaPend = null;
        S.areaPendMm = null;
        if (document.getElementById('popEd')) atualizarPop();
        D = { modo: 'area', p0: p };
        wrap.addEventListener('pointermove', mexer);
        wrap.addEventListener('pointerup', soltar);
        wrap.addEventListener('pointercancel', soltar);
        return;
      }
      if (S.ferr === 'fundo') { e.preventDefault(); cliqueFundo(p); return; }
      var somar = e.ctrlKey || e.shiftKey || e.metaKey;
      if (alca && alca.closest('#moldura')) { comecar(e, alca.getAttribute('data-alca'), 'foto'); return; }
      if (alca && tAlvo) { comecar(e, alca.getAttribute('data-alca'), tAlvo.getAttribute('data-id')); return; }
      if (tAlvo) {
        var id = tAlvo.getAttribute('data-id');
        escolherTexto(id, somar);
        if (S.selTextos.indexOf(id) >= 0) comecar(e, 'mover', id);
        return;
      }
      if (pontoNaFoto(p).dentro) {
        escolherFoto(somar);
        if (S.molduraVisivel) { caixa.focus({ preventScroll: true }); comecar(e, 'mover', 'foto'); }
        return;
      }
      if (S.molduraVisivel || S.selTextos.length) {
        S.selTextos = [];
        mostrarMoldura(false);
        redesenharTextos();
        atualizarPop();
      }
    });
    caixa.addEventListener('keydown', function (e) {
      var a = Layout.normalizar(f.ajuste);
      var passo = e.shiftKey ? 5 : 1;
      var mudou = true;
      if (e.key === 'ArrowLeft') a.x -= passo;
      else if (e.key === 'ArrowRight') a.x += passo;
      else if (e.key === 'ArrowUp') a.y -= passo;
      else if (e.key === 'ArrowDown') a.y += passo;
      else if (e.key === '+' || e.key === '=') a.s += 0.02 * passo;
      else if (e.key === '-' || e.key === '_') a.s -= 0.02 * passo;
      else if (e.key === 'r' || e.key === 'R') a.r = Math.round((a.r + (e.shiftKey ? -90 : 90)) / 90) * 90;
      else mudou = false;
      if (!mudou) return;
      e.preventDefault();
      var antes = retrato(f);
      f.ajuste = Layout.normalizar(a);
      guardarHist(antes);
      aplicarAjuste(f.ajuste);
      guardarAjuste(fid, f.ajuste, false);
      atualizarEtiquetaAjustada(fid);
      atualizarBarra();
    });
  }

  // Retângulo tracejado da ferramenta Área (em mm), ou some com null.
  function mostrarArea(r) {
    var el = document.getElementById('areaMarca');
    if (!el) return;
    if (!r) { el.hidden = true; return; }
    var k = PREV.k;
    el.hidden = false;
    el.style.left = (r.x * k) + 'px';
    el.style.top = (r.y * k) + 'px';
    el.style.width = (r.w * k) + 'px';
    el.style.height = (r.h * k) + 'px';
  }

  // Recortar: janela com a foto inteira e uma moldura para escolher a parte que fica.
  function abrirRecorte() {
    var f = foto0();
    if (!f) return;
    var ed = edDe(f);
    var rc = Object.assign({}, ed.recorte || { x: 0, y: 0, w: 1, h: 1 });
    var alcas = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(function (h) { return '<span class="rec-alca ' + h + '" data-h="' + h + '"></span>'; }).join('');
    abrirModal('<h2>Recortar</h2><p>Puxe os cantos ou as bordas da moldura. Para mudar o lugar, arraste o meio. O que fica escuro some.</p>' +
      '<div class="rec-area" id="recArea"><img src="' + fotoUrl(f.id) + '" alt="" draggable="false" id="recImg">' +
      '<div class="rec-caixa" id="recCaixa" data-h="m"><span class="rec-terco v1"></span><span class="rec-terco v2"></span><span class="rec-terco h1"></span><span class="rec-terco h2"></span>' + alcas + '</div></div>' +
      '<div class="botoes"><button class="btn btn-branco" data-m="inteira">Usar a foto inteira</button><button class="btn btn-branco" data-m="nao">Cancelar</button><button class="btn btn-azul" data-m="ok">Pronto</button></div>', 'modal-recorte');
    var okBtn = modalEl.querySelector('[data-m=ok]');
    if (okBtn) okBtn.focus();
    var area = document.getElementById('recArea');
    var caixaR = document.getElementById('recCaixa');
    var imgR = document.getElementById('recImg');
    function por() {
      caixaR.style.left = (rc.x * 100) + '%';
      caixaR.style.top = (rc.y * 100) + '%';
      caixaR.style.width = (rc.w * 100) + '%';
      caixaR.style.height = (rc.h * 100) + '%';
    }
    por();
    var d = null;
    area.addEventListener('pointerdown', function (e) {
      var h = e.target.getAttribute('data-h');
      if (!h || e.button !== 0) return;
      e.preventDefault();
      try { area.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      d = { h: h, x: e.clientX, y: e.clientY, r0: Object.assign({}, rc), b: imgR.getBoundingClientRect() };
    });
    area.addEventListener('pointermove', function (e) {
      if (!d) return;
      var dx = (e.clientX - d.x) / d.b.width, dy = (e.clientY - d.y) / d.b.height;
      var r = Object.assign({}, d.r0), MIN = 0.05;
      if (d.h === 'm') {
        r.x = Math.min(1 - r.w, Math.max(0, r.x + dx));
        r.y = Math.min(1 - r.h, Math.max(0, r.y + dy));
      } else {
        var x2 = r.x + r.w, y2 = r.y + r.h;
        if (/w/.test(d.h)) r.x = Math.min(x2 - MIN, Math.max(0, d.r0.x + dx));
        if (/e/.test(d.h)) x2 = Math.max(r.x + MIN, Math.min(1, d.r0.x + d.r0.w + dx));
        if (/n/.test(d.h)) r.y = Math.min(y2 - MIN, Math.max(0, d.r0.y + dy));
        if (/s/.test(d.h)) y2 = Math.max(r.y + MIN, Math.min(1, d.r0.y + d.r0.h + dy));
        r.w = x2 - r.x;
        r.h = y2 - r.y;
      }
      rc = r;
      por();
    });
    var fimArraste = function () { d = null; };
    area.addEventListener('pointerup', fimArraste);
    area.addEventListener('pointercancel', fimArraste);
    modalEl.onclick = function (e) {
      var b = e.target.closest('[data-m]');
      if (!b && e.target !== modalEl) return;
      modalEl.onclick = null;
      fecharModal();
      var m = b ? b.getAttribute('data-m') : 'nao';
      if (m === 'ok') mudarEd(function (x) { x.recorte = rc; });
      else if (m === 'inteira') mudarEd(function (x) { x.recorte = null; });
    };
  }

  function novoTexto() {
    var f = foto0();
    if (!f) return;
    var o = origemTextos();
    var id = 't' + Date.now().toString(36);
    var tam = Math.max(4, Math.min(14, o.h / 6));
    mudarEd(function (ed) { ed.textos.push({ id: id, t: 'Seu texto', x: o.w / 2, y: o.h / 2, tam: tam, cor: '#111111', contorno: false, fonte: 'simples', r: 0 }); });
    S.selTextos = [id];
    S.molduraVisivel = false;
    S.ferr = 'sel';
    S.focarTexto = true;
    render();
  }

  // Muda o texto escolhido (cor, letra, tamanho...).
  function mudarTexto(fn) {
    var id = S.selTextos[0];
    mudarEd(function (ed) { var t = ed.textos.find(function (x) { return x.id === id; }); if (t) fn(t, ed); });
  }

  function atualizarEtiquetaAjustada(id) {
    var b = document.querySelector('.mini-btn[data-id="' + id + '"]');
    var f = fotoPorId(id);
    if (!b || !f) return;
    var tem = b.querySelector('.ajustada');
    var padrao = !fotoMexida(f);
    if (padrao && tem) tem.remove();
    if (!padrao && !tem) {
      var s = document.createElement('span');
      s.className = 'ajustada';
      s.textContent = 'ajustada';
      b.querySelector('b').after(s);
    }
  }

  // ---------- 4. Fila de impressão ----------
  // ---------- 4. Imprimir: uma fila ("trilha") para cada impressora ----------
  function novaTrilha(imp) {
    return { imp: imp || '', fila: [], feitas: 0, folhaAtual: 0, folhasProntas: 0, trabalhoPendente: false, documento: '', impressoraDoc: '',
      estado: 'parado', alerta: '', loop: false, pedirPausa: false, demorando: false, ignorarAvisoAte: 0, estadoImp: null };
  }
  var CAMPOS_TRILHA = ['imp', 'fila', 'feitas', 'folhaAtual', 'folhasProntas', 'trabalhoPendente', 'documento', 'impressoraDoc', 'estado', 'alerta'];
  function trilhaParaGuardar(L) {
    var o = {};
    CAMPOS_TRILHA.forEach(function (k) { o[k] = L[k]; });
    return o;
  }
  function trilhaDe(imp) { return S.filas.find(function (L) { return L.imp === imp; }) || null; }
  function comecouTrilha(L) { return L.folhasProntas > 0 || L.trabalhoPendente; }

  function itemDaFila(id) {
    return { id: id, copias: qtdFinal(id), qualidade: qualDe(id) };
  }

  // Monta as filas a partir do pedido, uma para cada impressora escolhida.
  function montarFila(recomecar) {
    var imps = [];
    S.sel.forEach(function (id) { var p = impDe(id); if (imps.indexOf(p) < 0) imps.push(p); });
    var novas = imps.map(function (p) { return trilhaDe(p) || novaTrilha(p); });
    // Uma impressora que já começou continua aparecendo, mesmo sem fotos novas.
    if (!recomecar) S.filas.forEach(function (L) { if (novas.indexOf(L) < 0 && comecouTrilha(L) && L.estado !== 'fim') novas.push(L); });
    novas.forEach(function (L) { montarTrilha(L, recomecar); });
    S.filas = novas.filter(function (L) { return L.fila.length; });
    var ordem = impressorasReais();
    S.filas.sort(function (a, b) { return ordem.indexOf(a.imp) - ordem.indexOf(b.imp); });
  }

  // Se já saiu alguma folha nesta impressora, guarda o que já saiu e só refaz o que falta.
  function montarTrilha(L, recomecar) {
    var minhas = S.sel.filter(function (id) { return impDe(id) === L.imp; });
    var item = function (id) {
      var ja = L.fila.find(function (it) { return it.id === id && it.movido; });
      return ja ? Object.assign({}, ja, { qualidade: qualDe(id) }) : itemDaFila(id);
    };
    if (recomecar || !comecouTrilha(L)) {
      var antiga = L.fila.filter(function (it) { return minhas.indexOf(it.id) >= 0; }).map(function (it) { return it.id; });
      minhas.forEach(function (id) { if (antiga.indexOf(id) < 0) antiga.push(id); });
      L.fila = antiga.map(recomecar ? itemDaFila : item);
      L.feitas = 0;
      L.folhaAtual = 0;
      L.folhasProntas = 0;
      L.trabalhoPendente = false;
      L.documento = '';
      L.estado = 'parado';
      L.alerta = '';
      return;
    }
    var feitos = L.fila.slice(0, L.feitas);
    var atual = (L.folhaAtual > 0 || L.trabalhoPendente) ? L.fila[L.feitas] : null;
    var jaNaFila = feitos.map(function (it) { return it.id; });
    if (atual) {
      atual = Object.assign({}, atual, { copias: Math.max(atual.movido ? atual.copias : qtdFinal(atual.id), L.folhaAtual + (L.trabalhoPendente ? 1 : 0)), qualidade: qualDe(atual.id) });
      jaNaFila.push(atual.id);
    }
    var resto = L.fila.slice(L.feitas + (atual ? 1 : 0)).map(function (it) { return it.id; })
      .filter(function (id) { return minhas.indexOf(id) >= 0 && jaNaFila.indexOf(id) < 0; });
    minhas.forEach(function (id) { if (resto.indexOf(id) < 0 && jaNaFila.indexOf(id) < 0) resto.push(id); });
    L.fila = feitos.concat(atual ? [atual] : []).concat(resto.map(item));
    if (L.estado === 'fim' && L.feitas < L.fila.length) L.estado = 'parado';
  }

  function totalFila(L) {
    if (!L) return S.filas.reduce(function (s, x) { return s + totalFila(x); }, 0);
    return L.fila.reduce(function (s, it) { return s + it.copias; }, 0);
  }
  function prontasTudo() { return S.filas.reduce(function (s, L) { return s + L.folhasProntas; }, 0); }
  function faltam(L) {
    if (!L) return S.filas.reduce(function (s, x) { return s + faltam(x); }, 0);
    return Math.max(0, totalFila(L) - L.folhasProntas);
  }
  function tudoPronto() { return S.filas.length > 0 && S.filas.every(function (L) { return L.estado === 'fim'; }); }

  function linhasFila(L, t) {
    var rodando = L.estado === 'rodando';
    return L.fila.map(function (it, i) {
      if (i < L.feitas) return '';
      var f = fotoPorId(it.id);
      var agora = i === L.feitas && (rodando || L.trabalhoPendente || L.folhaAtual > 0);
      var etiqueta = agora
        ? '<span class="etiqueta agora">' + (rodando ? 'Imprimindo ' : 'Parou na ') + 'folha ' + Math.min(L.folhaAtual + 1, it.copias) + ' de ' + it.copias + '</span>'
        : '<span class="etiqueta">' + (i === L.feitas ? 'Próxima' : 'Na fila') + '</span>';
      var ajustada = f && !Layout.ehFolha(f.forma) ? ' · ' + esc(Layout.descreverForma(f.forma)) : (f && fotoMexida(f) ? ' · <span class="ajustada">ajustada</span>' : '');
      var controles = agora ? '' :
        '<span class="fila-qtd"><button class="qtd-btn p" data-acao="filaMenos" data-t="' + t + '" data-i="' + i + '" aria-label="Uma folha a menos">−</button>' +
        '<b aria-live="polite">' + it.copias + '</b>' +
        '<button class="qtd-btn p" data-acao="filaMais" data-t="' + t + '" data-i="' + i + '" aria-label="Uma folha a mais">+</button></span>' +
        '<button class="tirar" data-acao="filaTirar" data-t="' + t + '" data-i="' + i + '" aria-label="Tirar da fila" title="Tirar da fila">' + IC.x + '</button>';
      return '<li class="fila-item' + (agora ? ' travado' : '') + '" data-id="' + it.id + '"' + (agora ? ' data-travado="1"' : '') + '>' +
        '<span class="alca-fila" aria-hidden="true">' + (agora ? '' : IC.pontos) + '</span>' +
        '<span class="pos">' + (i + 1) + '</span><span class="mini">' + mini(it.id) + '</span>' +
        '<span class="txt"><b title="' + esc(f ? f.nome : '') + '">' + esc(f ? f.nome : 'Foto apagada') + '</b><small>' + plural(it.copias, 'folha', 'folhas') + ' · ' + nomeQual(it.qualidade) + ajustada + '</small></span>' +
        controles + etiqueta + '</li>';
    }).join('');
  }

  function parada(L) { return L.estado === 'sem-papel' || L.estado === 'erro' || L.estado === 'desligada'; }
  // Para onde dá para mandar o resto desta fila: as outras impressoras usadas que não estão desligadas.
  function destinosDe(L) {
    return impressorasReais().filter(function (n) { return n !== L.imp && !desligada(n); });
  }

  function alertaTrilha(L, nome) {
    if (L.estado === 'desligada') {
      return '<div class="alerta-papel alerta-desl" role="alert"><b>A ' + esc(nome || nomeDe(L.imp)) + ' está desligada</b><span>Ligue a impressora e clique em <strong>' + (nome ? 'Continuar na ' + esc(nome) : 'Imprimir o que está na fila') + '</strong>' + (destinosDe(L).length ? ', ou mande as folhas para outra' : '') + '. O app não manda folha para impressora desligada.</span></div>';
    }
    if (L.estado === 'sem-papel') {
      return '<div class="alerta-papel" role="alert"><b>' + (nome ? 'A ' + esc(nome) + ' está sem papel' : 'Acabou o papel') + '</b><span>Coloque mais papel ' + (nome ? 'nela' : 'na impressora') + ' e aperte o botão da impressora. O app percebe e continua sozinho, da folha onde parou. Se preferir, clique em <strong>' + (nome ? 'Continuar na ' + esc(nome) : 'Imprimir o que está na fila') + '</strong>.</span></div>';
    }
    if (L.estado === 'erro') {
      return '<div class="alerta-papel alerta-erro" role="alert"><b>' + (nome ? 'A ' + esc(nome) + ' parou' : 'A impressão parou') + '</b><span>' + esc(L.alerta) + (L.erroImpressora ? ' Resolva na impressora: quando ela voltar a ficar pronta, o app continua sozinho. Ou clique em <strong>' : ' Depois clique em <strong>') + (nome ? 'Continuar na ' + esc(nome) : 'Imprimir o que está na fila') + '</strong>.</span></div>';
    }
    if (L.estado === 'rodando' && L.demorando) {
      return '<div class="alerta-papel" role="status"><b>Está demorando</b><span>Veja se acabou o papel ou se a impressora está piscando. Se estiver, coloque papel e aperte o botão dela. O app continua esperando.</span></div>';
    }
    return '';
  }

  function renderImp() {
    if (S.filas.length > 1) { renderImpVarias(); return; }
    var L = S.filas[0] || novaTrilha(principal());
    var total = totalFila(L);
    var rodando = L.estado === 'rodando';
    var fim = L.estado === 'fim';
    var jaSairam = L.feitas > 0 && !fim
      ? '<div class="ja-saiu">✓ ' + plural(L.feitas, 'foto já saiu', 'fotos já saíram') + ' inteira' + (L.feitas === 1 ? '' : 's') + '</div>' : '';

    var titulo;
    if (fim) titulo = '<div class="pronto"><span class="ok">' + IC.ok + '</span><h3>Pedido pronto!</h3></div>';
    else if (rodando) titulo = '<h3>Imprimindo</h3>';
    else if (L.estado === 'sem-papel') titulo = '<h3>Esperando papel</h3>';
    else if (L.estado === 'erro') titulo = '<h3>Parado</h3>';
    else if (L.estado === 'desligada') titulo = '<h3>Impressora desligada</h3>';
    else titulo = '<h3>' + (L.folhasProntas ? 'Pausado' : 'Pronto para imprimir') + '</h3>';

    var texto = fim ? 'Tudo impresso. O pedido ficou guardado em “Pedidos anteriores”.'
      : (rodando ? 'Quando uma folha termina, a próxima começa sozinha. As fotos que ainda vão sair podem mudar de lugar.'
        : 'Segure uma foto e arraste para mudar a ordem. Começa pela de cima.');
    var listaHtml = fim
      ? '<div class="vazio"><b>Todas as ' + plural(L.fila.length, 'foto', 'fotos') + ' foram impressas.</b><span>' + plural(total, 'folha', 'folhas') + ' no total.</span></div>'
      : '<ol class="fila" id="fila0" data-t="0">' + linhasFila(L, 0) + '</ol>';

    conteudo.innerHTML =
      '<div class="imp"><section class="fila-col"><div class="titulo-linha"><h2>Fila de impressão</h2><span>Segure uma foto e arraste para cima ou para baixo</span></div>' +
      jaSairam + listaHtml + '</section>' +
      '<aside class="status" aria-live="polite">' + titulo +
      '<div style="font-size:19px"><strong>' + L.folhasProntas + '</strong> de <strong>' + total + '</strong> folhas</div>' +
      '<div class="barra"><div style="width:' + (total ? Math.round(L.folhasProntas / total * 100) : 0) + '%"></div></div>' +
      alertaTrilha(L, '') + '<p class="nota">' + texto + '</p>' +
      '<div class="dica" style="margin-top:auto">A4 papel arroz · ' + esc(nomeDe(L.imp) || nomeImpressora() || 'sem impressora') + '</div></aside></div>';

    if (fim) {
      rodape.innerHTML = '<button class="btn btn-branco" data-acao="repetir">Imprimir tudo de novo</button><button class="btn btn-azul" data-acao="novoPedido">Novo pedido</button>';
    } else if (rodando) {
      rodape.innerHTML = '<span class="info" style="color:var(--texto-2)">' + (L.pedirPausa ? 'Vai parar quando esta folha terminar…' : 'Imprimindo… dá para pausar a qualquer momento.') + '</span>' +
        '<button class="btn btn-forte" data-acao="pausar"' + (L.pedirPausa ? ' disabled' : '') + '>Pausar</button>';
    } else {
      var comecou = comecouTrilha(L);
      var txt = parada(L) ? 'Imprimir o que está na fila' : (comecou ? 'Continuar' : 'Começar a imprimir');
      var mandar = parada(L) && L.fila[L.feitas] && destinosDe(L).length
        ? '<button class="btn btn-branco" data-acao="mandarOutra" data-t="0">' + esc(textoMandar(L)) + '</button>' : '';
      rodape.innerHTML = '<button class="btn btn-branco" data-acao="irPrev">← Voltar à prévia</button>' +
        '<div class="rodape-imp">' + mandar + (comecou && !mandar ? '<button class="btn btn-branco" data-acao="recomecar">Imprimir tudo de novo</button>' : '') +
        '<button class="btn btn-verde" data-acao="imprimir"' + (L.fila.length > L.feitas ? '' : ' disabled') + '>' + IC.impressora + esc(txt) + '</button></div>';
    }
    montarArrasteFila();
  }

  // Duas (ou mais) impressoras: uma coluna para cada, cada uma com seus botões.
  function renderImpVarias() {
    var colunas = S.filas.map(function (L, t) {
      var nome = nomeDe(L.imp);
      var total = totalFila(L);
      var rodando = L.estado === 'rodando';
      var fim = L.estado === 'fim';
      var atual = L.fila[L.feitas];
      var titulo;
      if (fim) titulo = '<b class="ok-txt">' + IC.ok + ' Pronta: saíram ' + plural(total, 'folha', 'folhas') + '</b>';
      else if (rodando) titulo = '<b>Imprimindo a folha ' + Math.min(L.folhasProntas + 1, total) + ' de ' + total + '</b>';
      else if (parada(L)) titulo = '<b>Parou na folha ' + Math.min(L.folhasProntas + 1, total) + ' de ' + total + '</b>';
      else titulo = '<b>' + (L.folhasProntas ? 'Pausada na folha ' + (L.folhasProntas + 1) + ' de ' + total : plural(total, 'folha', 'folhas') + ' para imprimir') + '</b>';
      var parou = parada(L);
      var botoes = '';
      if (rodando) botoes = '<button class="btn btn-branco" data-acao="pausar" data-t="' + t + '"' + (L.pedirPausa ? ' disabled' : '') + '>' + (L.pedirPausa ? 'Vai parar depois desta folha…' : 'Pausar a ' + esc(nome)) + '</button>';
      else if (!fim) {
        var txt = parou || comecouTrilha(L) ? 'Continuar na ' + nome : 'Começar na ' + nome;
        botoes = '<button class="btn ' + (parou ? 'btn-laranja' : 'btn-verde') + '" data-acao="imprimir" data-t="' + t + '"' + (L.fila.length > L.feitas ? '' : ' disabled') + '>' + IC.impressora + esc(txt) + '</button>' +
          (destinosDe(L).length && atual ? '<button class="btn btn-branco" data-acao="mandarOutra" data-t="' + t + '">' + esc(textoMandar(L)) + '</button>' : '');
      }
      return '<section class="trilha cor-' + corDe(L.imp) + (L.estado === 'desligada' ? ' desl' : '') + '"><div class="trilha-cab"><span class="bola"></span>' + esc(nomeDe(L.imp, true)) + '<small>papel arroz</small></div>' +
        '<div class="trilha-est">' + titulo +
        '<div class="barra"><div style="width:' + (total ? Math.round(L.folhasProntas / total * 100) : 0) + '%"></div></div>' +
        alertaTrilha(L, nome) + '<div class="trilha-botoes">' + botoes + '</div></div>' +
        (fim ? '' : '<ol class="fila" id="fila' + t + '" data-t="' + t + '">' + linhasFila(L, t) + '</ol>') + '</section>';
    }).join('');
    var todas = tudoPronto();
    conteudo.innerHTML = '<div class="imp-varias"><div class="titulo-linha"><h2>' + (todas ? 'Pedido pronto!' : 'Filas de impressão') + '</h2><span>' +
      (todas ? 'Tudo impresso. O pedido ficou guardado em “Pedidos anteriores”.' : 'Cada impressora anda sozinha. Se uma parar, a outra continua.') + '</span></div>' +
      '<div class="trilhas' + (S.filas.length > 3 ? ' muitas' : (S.filas.length === 3 ? ' tres' : '')) + '">' + colunas + '</div></div>';
    var algumaRodando = S.filas.some(function (L) { return L.estado === 'rodando'; });
    var paraComecar = S.filas.some(function (L) { return L.estado !== 'rodando' && L.estado !== 'fim' && L.fila.length > L.feitas; });
    if (todas) {
      rodape.innerHTML = '<button class="btn btn-branco" data-acao="repetir">Imprimir tudo de novo</button><button class="btn btn-azul" data-acao="novoPedido">Novo pedido</button>';
    } else {
      rodape.innerHTML = (algumaRodando ? '<button class="btn btn-branco" data-acao="pausar">Pausar tudo</button>' : '<button class="btn btn-branco" data-acao="irPrev">← Voltar à prévia</button>') +
        '<div class="rodape-imp">' + (!algumaRodando && prontasTudo() ? '<button class="btn btn-branco" data-acao="recomecar">Imprimir tudo de novo</button>' : '') +
        '<button class="btn btn-verde" data-acao="imprimir"' + (paraComecar ? '' : ' disabled') + '>' + IC.impressora + 'Imprimir tudo</button></div>';
    }
    montarArrasteFila();
  }

  function montarArrasteFila() {
    document.querySelectorAll('ol.fila[data-t]').forEach(function (lista) {
      var L = S.filas[parseInt(lista.getAttribute('data-t'), 10)];
      if (!L) return;
      lista.querySelectorAll('.fila-item').forEach(function (li) {
        if (li.getAttribute('data-travado')) return;
        li.addEventListener('pointerdown', function (e) {
          if (e.button !== 0 || e.target.closest('button')) return;
          e.preventDefault();
          try { li.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
          var r = lista.getBoundingClientRect();
          var z = r.width / (lista.offsetWidth || 1);
          var passo = li.offsetHeight + 10;
          var y0 = e.clientY;
          S.arrastando = true;
          li.classList.add('arrastado');
          function mexer(ev) {
            var dy = (ev.clientY - y0) / z;
            var prox = li.nextElementSibling;
            var ant = li.previousElementSibling;
            if (dy > passo / 2 && prox) { lista.insertBefore(prox, li); y0 += passo * z; dy -= passo; }
            else if (dy < -passo / 2 && ant && !ant.getAttribute('data-travado')) { lista.insertBefore(li, ant); y0 -= passo * z; dy += passo; }
            li.style.transform = 'translateY(' + dy + 'px)';
            var lr = lista.getBoundingClientRect();
            if (ev.clientY < lr.top + 30) lista.scrollTop -= 12;
            else if (ev.clientY > lr.bottom - 30) lista.scrollTop += 12;
          }
          function soltar() {
            li.removeEventListener('pointermove', mexer);
            li.removeEventListener('pointerup', soltar);
            li.removeEventListener('pointercancel', soltar);
            li.classList.remove('arrastado');
            li.style.transform = '';
            var ordem = Array.prototype.map.call(lista.querySelectorAll('.fila-item'), function (x) { return x.getAttribute('data-id'); });
            var porId = {};
            L.fila.forEach(function (it, i) { if (i >= L.feitas) porId[it.id] = it; });
            L.fila = L.fila.slice(0, L.feitas).concat(ordem.map(function (id) { return porId[id]; }).filter(Boolean));
            S.arrastando = false;
            S.renderPendente = false;
            render();
          }
          li.addEventListener('pointermove', mexer);
          li.addEventListener('pointerup', soltar);
          li.addEventListener('pointercancel', soltar);
        });
      });
    });
  }

  function anotar(t) { if (api.anotar) api.anotar(t); }
  // Tira da fila do Windows (e da Epson) as folhas que o app mandou e ainda estão lá.
  async function limparFilaApp(motivo) {
    if (!api.limparFilaApp) return 0;
    var r = await api.limparFilaApp(motivo);
    return r && r.ok && r.valor ? r.valor.tirou || 0 : 0;
  }

  // Espera a folha sair. Responde 'ok', 'sem-papel', 'erro', 'desligada' ou 'incerto' (não deu para ler a impressora).
  // Um aviso de problema só para a fila se continuar aparecendo por alguns segundos: o Windows às vezes
  // mostra um erro de um instante (ou a consulta falha) enquanto a impressora segue imprimindo normalmente.
  async function esperarImpressora(L, jaEstavaNaFila) {
    var inicio = Date.now();
    var viu = !!jaEstavaNaFila;
    var avisouDemora = false;
    var ultimaBoa = Date.now();
    var problema = null, problemaDesde = 0, problemaVezes = 0;
    for (;;) {
      var r = await api.estadoImpressora(L.impressoraDoc || L.imp, L.documento);
      var st = r && r.ok ? r.valor : { estado: 'desconhecido', temTrabalho: false, suportado: true };
      if (st.suportado === false) { await dormir(1500); return { estado: 'ok' }; }
      if (st.estado === 'desconhecido') {
        // Sem resposta do Windows: continua esperando. Só desiste depois de 2 minutos sem nenhuma leitura.
        if (Date.now() - ultimaBoa > 120000) return { estado: 'incerto', mensagem: 'Não consegui ver se a impressora terminou a folha.' };
        await dormir(2500);
        continue;
      }
      ultimaBoa = Date.now();
      L.estadoImp = st;
      S.estadoImpPor[L.imp] = st;
      if (L.imp === principal()) S.estadoImp = st;
      renderChip();
      if (st.estado === 'sem-papel' || st.estado === 'erro' || st.estado === 'desligada') {
        // Logo depois de clicar em continuar, o Windows ainda pode estar mostrando
        // o aviso antigo de falta de papel. Durante um tempo o app ignora o aviso e segue imprimindo.
        if (Date.now() < (L.ignorarAvisoAte || 0)) { await dormir(2000); continue; }
        if (problema !== st.estado) { problema = st.estado; problemaDesde = Date.now(); problemaVezes = 0; }
        problemaVezes++;
        // Falta de papel na própria folha é confirmada rápido; um erro geral da impressora precisa durar mais.
        var precisa = st.estado === 'sem-papel' ? 6000 : (st.trabalhoComErro ? 10000 : 30000);
        if (problemaVezes >= 3 && Date.now() - problemaDesde >= precisa) {
          return { estado: st.estado, mensagem: st.mensagem };
        }
        await dormir(2000);
        continue;
      }
      problema = null;
      if (st.temTrabalho) viu = true;
      var passou = Date.now() - inicio;
      if (!st.temTrabalho && (viu || passou > 8000)) return { estado: 'ok' };
      if (!avisouDemora && passou > 180000) { avisouDemora = true; L.demorando = true; render(); }
      await dormir(2000);
    }
  }

  // Ao continuar depois de um problema: a folha que estava saindo ainda está na fila do Windows?
  async function conferirFolhaPendente(L, retomando, sozinho) {
    if (!L.trabalhoPendente) return 'nada';
    var r = await api.estadoImpressora(L.impressoraDoc || L.imp, L.documento);
    var st = r && r.ok ? r.valor : null;
    if (st && st.suportado !== false && st.estado !== 'desconhecido' && st.temTrabalho) {
      // Continuando depois de faltar papel: a folha que estava parada sai da fila do Windows
      // e é mandada de novo, continuando da mesma folha.
      if (retomando && (st.trabalhoComErro || st.estado === 'sem-papel' || st.estado === 'erro' || st.estado === 'desligada')) {
        await api.cancelarFolha(L.impressoraDoc || L.imp, L.documento);
        return 'reimprimir';
      }
      return 'esperar';
    }
    // Continuando sozinho: a impressora saiu do erro e a folha parada já saiu da fila do Windows,
    // ou seja, a Epson terminou de imprimir aquela folha depois que o papel foi reposto.
    if (sozinho) return 'saiu';
    var item = L.fila[L.feitas];
    var f = item ? fotoPorId(item.id) : null;
    var saiu = await perguntar('A folha saiu certinha?',
      'A folha ' + (L.folhaAtual + 1) + ' de ' + (item ? item.copias : 1) + ' da foto “' + (f ? f.nome : '') + '”' + (S.filas.length > 1 ? ' na ' + nomeDe(L.imp) : '') + ' estava sendo impressa quando parou.',
      'Sim, saiu certinha', 'Não, imprimir de novo');
    if (saiu === null) return 'cancelar';
    return saiu ? 'saiu' : 'reimprimir';
  }

  function contarFolhaPronta(L) {
    var item = L.fila[L.feitas];
    L.trabalhoPendente = false;
    L.documento = '';
    L.folhaAtual++;
    L.folhasProntas++;
    if (item && L.folhaAtual >= item.copias) { L.feitas++; L.folhaAtual = 0; }
  }

  async function rodarFila(L, sozinho) {
    if (!L || L.loop) return;
    var retomando = parada(L) || L.trabalhoPendente;
    L.loop = true;
    L.pedirPausa = false;
    L.alerta = '';
    L.erroImpressora = false;
    L.voltou = 0;
    L.ignorarAvisoAte = retomando ? Date.now() + 30000 : 0;
    try {
      if (!L.imp) {
        await atualizarImpressora(true);
        L.imp = principal();
      }
      if (!L.imp) { avisar('Nenhuma impressora encontrada. Ligue a impressora e confira em Configurações.', 'erro'); return; }
      var pendente = await conferirFolhaPendente(L, retomando, sozinho);
      if (pendente === 'cancelar') return;
      if (pendente === 'saiu') contarFolhaPronta(L);
      if (pendente === 'reimprimir') { L.trabalhoPendente = false; L.documento = ''; }
      var esperarPendente = pendente === 'esperar';
      while (L.feitas < L.fila.length) {
        var item = L.fila[L.feitas];
        if (L.folhaAtual >= item.copias) { L.feitas++; L.folhaAtual = 0; continue; }
        if (L.pedirPausa && !L.trabalhoPendente) { L.estado = 'parado'; break; }
        L.estado = 'rodando';
        L.demorando = false;
        render();
        if (!L.trabalhoPendente) {
          if (!fotoPorId(item.id)) { L.estado = 'erro'; L.alerta = 'Uma foto da fila foi apagada da biblioteca. Tire-a da fila.'; break; }
          // Não manda folha para impressora desligada: a coluna fica parada esperando você decidir.
          var antesDe = await api.estadoImpressora(L.imp);
          if (antesDe && antesDe.ok && antesDe.valor && antesDe.valor.estado === 'desligada') {
            // Confere de novo daqui a pouco: pode ser só um instante.
            await dormir(3000);
            antesDe = await api.estadoImpressora(L.imp);
          }
          if (antesDe && antesDe.ok && antesDe.valor && antesDe.valor.estado === 'desligada') {
            anotar('fila ' + L.imp + ' esperando: impressora desligada antes da folha');
            S.estadoImpPor[L.imp] = antesDe.valor;
            L.estado = 'desligada';
            L.alerta = antesDe.valor.mensagem || '';
            break;
          }
          var r = await api.imprimirFolha(item.id, item.qualidade, L.imp);
          if (!r || !r.ok) { L.estado = 'erro'; L.alerta = (r && r.erro) || 'A impressora não aceitou a folha.'; break; }
          L.trabalhoPendente = true;
          L.documento = r.valor.documento || '';
          L.impressoraDoc = r.valor.impressora || L.imp;
          salvarPedido();
        }
        var res = await esperarImpressora(L, esperarPendente);
        esperarPendente = false;
        L.demorando = false;
        if (res.estado !== 'ok') {
          anotar('fila ' + L.imp + ' parou na folha ' + L.documento + ': ' + res.estado + ' ' + (res.mensagem || ''));
          L.estado = res.estado === 'sem-papel' || res.estado === 'desligada' ? res.estado : 'erro';
          L.alerta = res.mensagem || '';
          // Parou por aviso da própria impressora: o app vigia e continua sozinho quando ela voltar.
          L.erroImpressora = res.estado === 'sem-papel' || res.estado === 'erro';
          break;
        }
        contarFolhaPronta(L);
        salvarPedido();
      }
      if (L.feitas >= L.fila.length && L.fila.length) {
        L.estado = 'fim';
        if (tudoPronto()) guardarNoHistorico();
      } else if (L.estado === 'rodando') L.estado = 'parado';
    } finally {
      L.loop = false;
      L.pedirPausa = false;
      salvarPedido();
      render();
      atualizarImpressora();
    }
  }

  function textoMandar(L) {
    var d = destinosDe(L);
    return d.length === 1 ? 'Mandar o resto para a ' + nomeDe(d[0]) : 'Mandar o resto para outra…';
  }
  // Uma impressora parou: o que falta dela vai para outra, que já começa a imprimir.
  async function mandarParaOutra(L, alvo) {
    if (!alvo || alvo === L.imp || L.loop || L.feitas >= L.fila.length) return;
    var outra = trilhaDe(alvo);
    if (!outra) {
      outra = novaTrilha(alvo);
      S.filas.push(outra);
      var ordem = impressorasReais();
      S.filas.sort(function (a, b) { return ordem.indexOf(a.imp) - ordem.indexOf(b.imp); });
    }
    if (L.trabalhoPendente) {
      // A folha que estava parada nesta impressora sai da fila do Windows e vai para a outra.
      await api.cancelarFolha(L.impressoraDoc || L.imp, L.documento);
      L.trabalhoPendente = false;
      L.documento = '';
    }
    var levar = [];
    var atual = L.fila[L.feitas];
    if (atual && L.folhaAtual > 0) {
      levar.push(Object.assign({}, atual, { copias: atual.copias - L.folhaAtual, movido: true }));
      L.fila[L.feitas] = Object.assign({}, atual, { copias: L.folhaAtual, movido: true });
      L.feitas++;
      L.folhaAtual = 0;
    }
    L.fila.slice(L.feitas).forEach(function (it) { levar.push(Object.assign({}, it)); S.imp[it.id] = outra.imp; });
    L.fila = L.fila.slice(0, L.feitas);
    levar.forEach(function (it) {
      var ja = outra.fila.findIndex(function (x, i) { return i >= outra.feitas && x.id === it.id && !(i === outra.feitas && outra.folhaAtual > 0); });
      if (ja >= 0) outra.fila[ja] = Object.assign({}, outra.fila[ja], { copias: outra.fila[ja].copias + it.copias, movido: true });
      else outra.fila.push(it);
    });
    if (atual) S.imp[atual.id] = outra.imp;
    L.estado = 'fim';
    L.alerta = '';
    if (!L.fila.length) S.filas = S.filas.filter(function (x) { return x !== L; });
    if (outra.estado === 'fim') outra.estado = 'parado';
    avisar(plural(levar.reduce(function (s, it) { return s + it.copias; }, 0), 'folha foi', 'folhas foram') + ' para a ' + nomeDe(outra.imp) + '.');
    salvarPedido();
    render();
    if (!parada(outra) && !outra.loop) rodarFila(outra);
  }

  // ---------- pedido guardado e pedidos anteriores ----------
  function dadosPedido() {
    return {
      quando: Date.now(), tela: S.tela, sel: S.sel, qtd: S.qtd, qual: S.qual, imp: S.imp,
      filas: S.filas.map(trilhaParaGuardar)
    };
  }
  var salvarPedidoTimer = null;
  function salvarPedido() {
    clearTimeout(salvarPedidoTimer);
    salvarPedidoTimer = setTimeout(function () {
      var vazio = !S.sel.length && !S.filas.length;
      api.salvarPedido(vazio || tudoPronto() ? null : dadosPedido());
    }, 150);
  }

  function guardarNoHistorico() {
    var itens = [];
    S.filas.forEach(function (L) {
      L.fila.forEach(function (it) {
        var f = fotoPorId(it.id);
        itens.push({ id: it.id, nome: f ? f.nome : '', copias: it.copias, qualidade: it.qualidade, impressora: L.imp });
      });
    });
    api.guardarPedidoAnterior({ quando: Date.now(), itens: itens });
  }

  function dataCurta(ms) {
    var d = new Date(ms);
    return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  async function abrirAnteriores() {
    var r = await chamar(api.pedidosAnteriores());
    if (!r) return;
    var lista = r.valor || [];
    var html = lista.length ? lista.map(function (p, i) {
      var existem = p.itens.filter(function (it) { return fotoPorId(it.id); });
      var folhas = p.itens.reduce(function (s, it) { return s + it.copias; }, 0);
      var nomes = p.itens.slice(0, 4).map(function (it) { return it.nome; }).join(', ') + (p.itens.length > 4 ? '…' : '');
      return '<div class="anterior"><div class="txt"><b>' + esc(dataCurta(p.quando)) + '</b><small>' + plural(p.itens.length, 'foto', 'fotos') + ' · ' + plural(folhas, 'folha', 'folhas') + '</small><small>' + esc(nomes) + '</small></div>' +
        (existem.length ? '<button class="btn btn-azul" data-m="usar" data-i="' + i + '">Usar de novo</button>' : '<small>Fotos apagadas</small>') + '</div>';
    }).join('') : '<p class="nota">Ainda não há pedidos impressos. Quando um pedido termina, ele aparece aqui.</p>';
    abrirModal('<h2>Pedidos anteriores</h2><div class="lista-anteriores">' + html + '</div><div class="botoes"><button class="btn btn-branco" data-m="nao">Fechar</button></div>', 'larga');
    modalEl.onclick = function (e) {
      var b = e.target.closest('[data-m]');
      if (!b && e.target !== modalEl) return;
      modalEl.onclick = null;
      fecharModal();
      if (b && b.getAttribute('data-m') === 'usar') {
        var p = lista[parseInt(b.getAttribute('data-i'), 10)];
        S.sel = [];
        p.itens.forEach(function (it) {
          if (!fotoPorId(it.id) || S.sel.indexOf(it.id) >= 0) return;
          S.sel.push(it.id);
          S.qtd[it.id] = it.copias;
          S.qual[it.id] = it.qualidade;
          if (it.impressora) S.imp[it.id] = it.impressora;
        });
        S.filas = [];
        var faltando = p.itens.length - S.sel.length;
        irPara('ped');
        if (faltando > 0) avisar(plural(faltando, 'foto desse pedido foi apagada', 'fotos desse pedido foram apagadas') + ' e ficou de fora.', 'erro');
      }
    };
  }

  async function retomarPedidoGuardado() {
    var r = await api.lerPedido();
    var p = r && r.ok ? r.valor : null;
    if (!p || !Array.isArray(p.sel)) return;
    var existe = function (id) { return !!fotoPorId(id); };
    S.sel = p.sel.filter(existe);
    S.qtd = p.qtd || {};
    S.qual = p.qual || {};
    S.imp = p.imp || {};
    // Pedido guardado por versão antiga (uma fila só) vira uma fila da impressora dele.
    var guardadas = Array.isArray(p.filas) ? p.filas : (p.fila ? [{ imp: p.impressoraFila || '', fila: p.fila, feitas: p.feitas, folhaAtual: p.folhaAtual,
      folhasProntas: p.folhasProntas, trabalhoPendente: p.trabalhoPendente, documento: p.documento, impressoraDoc: p.impressoraDoc }] : []);
    var filas = guardadas.map(function (g) {
      var L = novaTrilha(g.imp);
      CAMPOS_TRILHA.forEach(function (k) { if (g[k] != null) L[k] = g[k]; });
      L.fila = (g.fila || []).filter(function (it) { return it && it.id; });
      L.feitas = g.feitas || 0;
      L.folhaAtual = g.folhaAtual || 0;
      L.folhasProntas = g.folhasProntas || 0;
      L.trabalhoPendente = !!g.trabalhoPendente;
      L.estado = L.estado === 'fim' ? 'fim' : 'parado';
      return L;
    }).filter(function (L) { return L.fila.length; });
    var prontas = filas.reduce(function (s, L) { return s + L.folhasProntas; }, 0);
    var restante = filas.reduce(function (s, L) { return s + Math.max(0, totalFila(L) - L.folhasProntas); }, 0);
    var comecou = prontas > 0 || filas.some(function (L) { return L.trabalhoPendente; });
    if (p.atualizacao) {
      // Voltou de uma atualização: tudo continua como estava, sem perguntar nada.
      if (filas.length && restante > 0) { S.filas = filas; S.tela = 'imp'; }
      else if (S.sel.length) S.tela = 'ped';
      S.voltouDeAtualizacao = true;
      return;
    }
    if (filas.length && !comecou && restante > 0) {
      // Fila montada mas nada impresso ainda: volta direto para ela.
      S.filas = filas;
      S.tela = 'imp';
    } else if (!filas.length && S.sel.length && (p.tela === 'ped' || p.tela === 'prev')) {
      S.tela = 'ped';
    }
    if (filas.length && comecou && restante > 0) {
      var sim = await perguntar('Continuar o pedido que ficou pela metade?',
        'O app foi fechado no meio da impressão, ' + dataCurta(p.quando) + '. Já saíram ' + plural(prontas, 'folha', 'folhas') + ' e ' + (restante === 1 ? 'falta 1 folha' : 'faltam ' + restante + ' folhas') + '.',
        'Sim, continuar', 'Não, começar outro');
      if (sim) {
        S.filas = filas;
        S.tela = 'imp';
      } else {
        S.sel = [];
        S.qtd = {};
        S.qual = {};
        S.imp = {};
        api.salvarPedido(null);
      }
    }
  }

  // ---------- janelas ----------
  function abrirModal(html, classe) {
    esconderAviso();
    modalEl.innerHTML = '<div class="modal' + (classe ? ' ' + classe : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    modalEl.hidden = false;
    var primeiro = modalEl.querySelector('input, button.btn-azul, button.btn-perigo, button');
    if (primeiro) primeiro.focus();
  }
  function fecharModal() { modalEl.hidden = true; modalEl.innerHTML = ''; }

  function confirmar(titulo, texto, botao) {
    return new Promise(function (resolve) {
      abrirModal('<h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p><div class="botoes">' +
        '<button class="btn btn-branco" data-m="nao">Cancelar</button><button class="btn btn-perigo" data-m="sim">' + esc(botao) + '</button></div>');
      modalEl.querySelector('[data-m="nao"]').focus();
      modalEl.onclick = function (e) {
        var b = e.target.closest('[data-m]');
        if (!b && e.target !== modalEl) return;
        modalEl.onclick = null;
        fecharModal();
        resolve(!!b && b.getAttribute('data-m') === 'sim');
      };
    });
  }

  // Pergunta com dois botões: responde true (sim), false (não) ou null (fechou).
  // Escolher para qual impressora vai o resto da fila (com uma só, só confirma).
  function escolherDestino(L) {
    var d = destinosDe(L);
    var n = faltam(L);
    var oQue = (n === 1 ? 'A folha que falta' : 'As ' + n + ' folhas que faltam') + ' na ' + nomeDe(L.imp) + (n === 1 ? ' vai ser impressa' : ' vão ser impressas');
    var texto = oQue + (d.length === 1 ? ' na ' + nomeDe(d[0]) + '.' : ' na impressora que você escolher.');
    return new Promise(function (resolve) {
      abrirModal('<h2>' + (d.length === 1 ? 'Mandar para a ' + esc(nomeDe(d[0])) + '?' : 'Mandar para qual impressora?') + '</h2><p>' + esc(texto) + '</p>' +
        '<div class="imp-escolha todas">' + d.map(function (n) {
          var e = textoEstado(estadoDe(n), n);
          return '<button class="cor-' + corDe(n) + ' on" data-m="imp" data-imp="' + esc(n) + '"><span class="bola"></span>' + esc(nomeDe(n)) + ' <small>' + esc(e.txt.toLowerCase()) + '</small></button>';
        }).join('') + '</div>' +
        '<div class="botoes"><button class="btn btn-branco" data-m="nao">Cancelar</button></div>');
      modalEl.onclick = function (e) {
        var b = e.target.closest('[data-m]');
        if (!b && e.target !== modalEl) return;
        modalEl.onclick = null;
        fecharModal();
        resolve(b && b.getAttribute('data-m') === 'imp' ? b.getAttribute('data-imp') : null);
      };
    });
  }

  function perguntar(titulo, texto, sim, nao) {
    return new Promise(function (resolve) {
      abrirModal('<h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p><div class="botoes">' +
        '<button class="btn btn-branco" data-m="nao">' + esc(nao) + '</button><button class="btn btn-azul" data-m="sim">' + esc(sim) + '</button></div>');
      modalEl.querySelector('[data-m="sim"]').focus();
      modalEl.onclick = function (e) {
        var b = e.target.closest('[data-m]');
        if (!b && e.target !== modalEl) return;
        modalEl.onclick = null;
        fecharModal();
        resolve(b ? b.getAttribute('data-m') === 'sim' : null);
      };
    });
  }

  function escolherPasta(titulo, ignorarId) {
    return new Promise(function (resolve) {
      var opcoes = S.bib.pastas.filter(function (p) { return p.id !== ignorarId; }).map(function (p) {
        return '<button class="pasta" data-m="pasta" data-id="' + p.id + '">' + IC.pasta + '<span class="nome">' + esc(p.nome) + '</span><span class="qtd">' + p.total + '</span></button>';
      }).join('');
      abrirModal('<h2>' + esc(titulo) + '</h2><div class="lista-pastas" style="max-height:50vh">' + (opcoes || '<p class="nota">Não há outra pasta. Crie uma primeiro.</p>') + '</div><div class="botoes"><button class="btn btn-branco" data-m="nao">Cancelar</button></div>');
      modalEl.onclick = function (e) {
        var b = e.target.closest('[data-m]');
        if (!b && e.target !== modalEl) return;
        modalEl.onclick = null;
        fecharModal();
        resolve(b && b.getAttribute('data-m') === 'pasta' ? b.getAttribute('data-id') : null);
      };
    });
  }

  function pedirTexto(titulo, rotulo, valor, botao) {
    return new Promise(function (resolve) {
      abrirModal('<h2>' + esc(titulo) + '</h2><form data-m-form><label for="campoModal" style="font-weight:700;display:block;margin-bottom:8px">' + esc(rotulo) + '</label>' +
        '<input id="campoModal" class="campo" maxlength="60" autocomplete="off" value="' + esc(valor) + '">' +
        '<div class="botoes"><button type="button" class="btn btn-branco" data-m="nao">Cancelar</button><button type="submit" class="btn btn-azul">' + esc(botao) + '</button></div></form>');
      var campo = document.getElementById('campoModal');
      campo.focus();
      campo.select();
      var fim = function (v) { modalEl.onclick = null; fecharModal(); resolve(v); };
      modalEl.querySelector('form').onsubmit = function (e) { e.preventDefault(); fim(campo.value); };
      modalEl.onclick = function (e) {
        if (e.target === modalEl || e.target.closest('[data-m="nao"]')) fim(null);
      };
    });
  }

  // Lista de impressoras em Configurações: cor, apelido e usar ou esconder.
  function linhaCfgImp(p, rasc) {
    var n = p.name;
    var c = Object.assign({ apelido: '', cor: '', usar: null }, rasc[n] || {});
    var usa = c.usar === true || c.usar === false ? c.usar : !ehVirtual(n);
    var cor = c.cor || corDe(n);
    var e = textoEstado(estadoDe(n), n);
    return '<div class="cfg-imp cor-' + cor + (usa ? '' : ' escondida') + '" data-imp="' + esc(n) + '">' +
      '<button type="button" class="cfg-cor" data-m="cor" title="Trocar a cor" aria-label="Trocar a cor de ' + esc(p.displayName) + '"' + (usa ? '' : ' disabled') + '></button>' +
      '<span class="cfg-nome"><b title="' + esc(p.displayName) + '">' + esc(p.displayName.replace(/\s+series$/i, '')) + '</b><small>' + (usa ? esc(e.txt === 'Impressora' ? 'Encontrada no Windows' : e.txt) : 'Escondida no app') + (p.isDefault ? ' · padrão do Windows' : '') + '</small></span>' +
      '<input class="campo" data-apelido="' + esc(n) + '" maxlength="30" placeholder="Apelido (opcional)" value="' + esc(c.apelido) + '" aria-label="Apelido de ' + esc(p.displayName) + '"' + (usa ? '' : ' disabled') + '>' +
      '<span class="cfg-tog" role="group" aria-label="Usar no app"><button type="button" data-m="usar" class="' + (usa ? 'on' : '') + '" aria-pressed="' + usa + '">Usar</button><button type="button" data-m="esconder" class="esc' + (usa ? '' : ' on') + '" aria-pressed="' + !usa + '">Escondida</button></span></div>';
  }

  async function abrirConfig() {
    await atualizarImpressora(true);
    var lista = (S.impressora.lista || []).slice().sort(function (a, b) { return ordemImp(a.name, b.name); });
    var rasc = JSON.parse(JSON.stringify(S.cfg.impressoras || {}));
    var auto = lista.filter(function (p) { var c = rasc[p.name]; return ehVirtual(p.name) && !(c && (c.usar === true || c.usar === false)); });
    var opcoes = lista.length ? lista.map(function (p) { return linhaCfgImp(p, rasc); }).join('') : '<p class="nota">Nenhuma impressora instalada no Windows.</p>';
    abrirModal('<h2>Configurações</h2>' +
      '<div><h3 style="font-size:20px;margin-bottom:4px">Impressoras</h3><p class="dica" style="margin:0 0 10px">Encontradas no Windows. Uma impressora nova aparece aqui sozinha. Se o apelido ficar vazio, o app usa o nome do modelo.</p>' +
      '<div class="cfg-imps" id="listaImp">' + opcoes + '</div>' +
      (auto.length ? '<p class="dica" style="margin-top:8px">Escondidas sozinhas: ' + esc(auto.map(function (p) { return p.displayName; }).join(', ')) + '. Para usar alguma, clique em “Usar”.</p>' : '') + '</div>' +
      '<label class="marcar"><input type="checkbox" id="mostrarJanela"' + (S.cfg.mostrarJanela ? ' checked' : '') + '>' +
      '<span>Mostrar a janela da impressora antes de cada folha<br><small style="color:var(--texto-2)">Deixe desmarcado para imprimir direto, sem perguntas.</small></span></label>' +
      '<div><h3 style="font-size:20px;margin-bottom:10px">Margem da impressora</h3><div class="lista-imp" id="listaMargem">' +
      [[3, '3 mm (normal da Epson)'], [5, '5 mm'], [0, 'Sem margem (impressão sem bordas ligada na Epson)']].map(function (o) {
        var on = margemImp() === o[0];
        return '<label class="' + (on ? 'on' : '') + '"><input type="radio" name="margem" value="' + o[0] + '"' + (on ? ' checked' : '') + '><span>' + o[1] + '</span></label>';
      }).join('') + '</div><p class="dica" style="margin-top:8px">É a borda que a impressora não consegue pintar. Em “Como vai sair” ela aparece como uma linha vermelha tracejada.</p></div>' +
      '<p class="dica">O tipo de papel e outras opções da Epson vêm das <b>Preferências de impressão</b> do Windows. Deixe lá o tipo de papel que vocês usam. A qualidade (Normal, Alta, Máxima) o app escolhe sozinho para cada foto.</p>' +
      '<div class="atualizar"><h3 style="font-size:20px;margin-bottom:8px">Atualizações</h3>' +
      '<p class="dica" id="atuTexto" style="margin:0 0 10px">Versão instalada: ' + esc(S.versao || '') + '</p>' +
      '<div id="atuBotoes"><button class="btn btn-branco" data-m="procurarAtu" style="height:52px;font-size:17px">Procurar atualização</button></div></div>' +
      '<div class="botoes"><button class="btn btn-branco" data-m="pasta" style="margin-right:auto">Abrir pasta das fotos</button><button class="btn btn-branco" data-m="nao">Cancelar</button><button class="btn btn-azul" data-m="salvar">Salvar</button></div>', 'larga');
    function guardarApelidos() {
      modalEl.querySelectorAll('[data-apelido]').forEach(function (i) {
        var n = i.getAttribute('data-apelido');
        rasc[n] = Object.assign({ apelido: '', cor: '', usar: null }, rasc[n] || {}, { apelido: i.value.trim() });
      });
    }
    function trocarImp(b, acao) {
      var linha = b.closest('.cfg-imp');
      var n = linha.getAttribute('data-imp');
      guardarApelidos();
      var c = rasc[n];
      if (acao === 'usar') c.usar = true;
      else if (acao === 'esconder') c.usar = false;
      else {
        var atual = c.cor || corDe(n);
        c.cor = CORES[(CORES.indexOf(atual) + 1) % CORES.length];
      }
      if (c.usar && !c.cor) c.cor = corDe(n);
      var p = lista.find(function (x) { return x.name === n; });
      linha.outerHTML = linhaCfgImp(p, rasc);
    }
    ['#listaMargem'].forEach(function (lista) {
      modalEl.querySelectorAll(lista + ' input').forEach(function (r) {
        r.addEventListener('change', function () {
          modalEl.querySelectorAll(lista + ' label').forEach(function (l) { l.classList.toggle('on', l.contains(r) && r.checked); });
        });
      });
    });
    modalEl.onclick = async function (e) {
      var b = e.target.closest('[data-m]');
      if (!b && e.target !== modalEl) return;
      var acao = b ? b.getAttribute('data-m') : 'nao';
      if (acao === 'pasta') { api.abrirPastaDados(); return; }
      if (acao === 'cor' || acao === 'usar' || acao === 'esconder') { trocarImp(b, acao); return; }
      if (acao === 'procurarAtu' || acao === 'instalarAtu') { atualizar(acao); return; }
      if (acao === 'salvar') {
        guardarApelidos();
        var algumaUsada = lista.some(function (p) { var c = rasc[p.name]; return c && (c.usar === true || c.usar === false) ? c.usar : !ehVirtual(p.name); });
        if (lista.length && !algumaUsada) { avisar('Deixe pelo menos uma impressora em “Usar”.', 'erro'); return; }
        var margem = modalEl.querySelector('#listaMargem input:checked');
        var r = await chamar(api.salvarConfig({ impressoras: rasc, mostrarJanela: document.getElementById('mostrarJanela').checked, margem: margem ? Number(margem.value) : margemImp() }));
        if (r) S.cfg = r.valor;
      }
      modalEl.onclick = null;
      fecharModal();
      await atualizarImpressora();
      render();
    };
  }

  // Botão "Procurar atualização" nas Configurações.
  var atualizando = false;
  async function atualizar(acao) {
    var texto = document.getElementById('atuTexto');
    var botoes = document.getElementById('atuBotoes');
    if (!texto || !botoes || atualizando) return;
    if (acao === 'procurarAtu') {
      atualizando = true;
      texto.textContent = 'Procurando versão nova…';
      botoes.innerHTML = '';
      var r = await api.procurarAtualizacao();
      atualizando = false;
      if (!r || !r.ok) {
        texto.textContent = (r && r.erro) || 'Não deu para procurar agora.';
        botoes.innerHTML = '<button class="btn btn-branco" data-m="procurarAtu" style="height:52px;font-size:17px">Tentar de novo</button>';
        return;
      }
      if (!r.valor.temNova) {
        texto.textContent = 'Você já tem a versão mais nova (' + r.valor.atual + ').';
        botoes.innerHTML = '<button class="btn btn-branco" data-m="procurarAtu" style="height:52px;font-size:17px">Procurar de novo</button>';
        return;
      }
      texto.innerHTML = 'Tem uma versão nova: <b>' + esc(r.valor.nova) + '</b> (você está com a ' + esc(r.valor.atual) + ').' +
        (r.valor.notas ? '<br><span style="white-space:pre-line">' + esc(r.valor.notas) + '</span>' : '');
      botoes.innerHTML = '<button class="btn btn-azul" data-m="instalarAtu" style="height:52px;font-size:17px">Atualizar agora</button>';
      return;
    }
    if (S.loop) { avisar('Espere a impressão terminar (ou pause) para atualizar.'); return; }
    atualizando = true;
    texto.textContent = 'Baixando a versão nova… pode levar um minutinho.';
    botoes.innerHTML = '';
    var i = await api.instalarAtualizacao();
    if (!i || !i.ok) {
      atualizando = false;
      texto.textContent = (i && i.erro) || 'Não deu para atualizar agora.';
      botoes.innerHTML = '<button class="btn btn-branco" data-m="procurarAtu" style="height:52px;font-size:17px">Tentar de novo</button>';
      return;
    }
    texto.textContent = 'Pronto! O app vai fechar e abrir de novo já na versão ' + i.valor.nova + '. Suas fotos e o pedido continuam lá.';
    clearTimeout(salvarPedidoTimer);
    var vazio = !S.sel.length && !S.filas.length;
    await api.salvarPedido(vazio || tudoPronto() ? null : Object.assign(dadosPedido(), { atualizacao: true }));
    await limparFilaApp('atualizar');
    setTimeout(function () { api.reiniciarApp(); }, 2500);
  }

  // ---------- ações ----------
  var acoes = {
    abrirConfig: function () { if (!S.loop) abrirConfig(); else avisar('Pause a impressão para mudar as configurações.'); },
    irPasso: function (el) {
      var t = el.getAttribute('data-id');
      if (t === 'lib') acoes.irLib();
      else if (t === 'ped') acoes.irPedido();
      else if (t === 'prev') acoes.irPrev();
    },
    anteriores: function () { abrirAnteriores(); },
    maisOpcoes: async function () {
      var p = pastaPorId(S.pasta);
      if (!p) return;
      var selAqui = S.sel.filter(function (id) { var f = fotoPorId(id); return f && f.pastaId === S.pasta; });
      abrirModal('<h2>' + esc(p.nome) + '</h2><div class="lista-acoes">' +
        (selAqui.length ? '<button class="btn btn-branco" data-m="mover">Mover ' + plural(selAqui.length, 'foto escolhida', 'fotos escolhidas') + ' para outra pasta</button>' : '') +
        '<button class="btn btn-branco" data-m="renomear">Renomear a pasta</button>' +
        '<div class="separador"></div>' +
        (selAqui.length ? '<button class="btn btn-branco perigo" data-m="apagarFotos">Apagar ' + plural(selAqui.length, 'foto escolhida', 'fotos escolhidas') + '</button>' : '') +
        '<button class="btn btn-branco perigo" data-m="apagarPasta">Apagar a pasta inteira</button></div>' +
        '<div class="botoes"><button class="btn btn-branco" data-m="nao">Fechar</button></div>');
      modalEl.onclick = async function (e) {
        var b = e.target.closest('[data-m]');
        if (!b && e.target !== modalEl) return;
        modalEl.onclick = null;
        fecharModal();
        var m = b ? b.getAttribute('data-m') : 'nao';
        if (m === 'renomear') acoes.renomearPasta();
        else if (m === 'apagarPasta') acoes.apagarPasta();
        else if (m === 'apagarFotos') acoes.apagarFotos();
        else if (m === 'mover') {
          var destino = await escolherPasta('Mover para qual pasta?', S.pasta);
          if (!destino) return;
          var r = await chamar(api.moverFotos(selAqui, destino));
          if (r) { await recarregarBiblioteca(); render(); avisar(plural(r.valor, 'foto movida', 'fotos movidas') + ' para “' + pastaPorId(destino).nome + '”.'); }
        }
      };
    },
    abrirPasta: function (el) { S.pasta = el.getAttribute('data-id'); S.criandoPasta = false; render(); },
    novaPasta: function () { S.criandoPasta = true; S.nomeNova = ''; render(); },
    cancelarPasta: function () { S.criandoPasta = false; render(); },
    renomearPasta: async function () {
      var p = pastaPorId(S.pasta);
      if (!p) return;
      var nome = await pedirTexto('Renomear pasta', 'Novo nome', p.nome, 'Salvar');
      if (nome == null) return;
      var r = await chamar(api.renomearPasta(p.id, nome));
      if (r) { await recarregarBiblioteca(); render(); }
    },
    apagarPasta: async function () {
      var p = pastaPorId(S.pasta);
      if (!p) return;
      var ok = await confirmar('Apagar a pasta?', 'A pasta “' + p.nome + '” e ' + plural(p.total, 'foto guardada nela', 'fotos guardadas nela') + ' vão sair do app. As fotos originais no computador continuam onde estavam.', 'Apagar pasta');
      if (!ok) return;
      var r = await chamar(api.excluirPasta(p.id));
      if (r) { S.pasta = null; await recarregarBiblioteca(); render(); avisar('Pasta apagada.'); }
    },
    marcarFoto: function (el) {
      var id = el.getAttribute('data-id');
      var i = S.sel.indexOf(id);
      if (i >= 0) S.sel.splice(i, 1);
      else { S.sel.push(id); if (S.qtd[id] == null) S.qtd[id] = 1; }
      render();
    },
    escolherTodas: function () {
      S.bib.fotos.forEach(function (f) {
        if (f.pastaId === S.pasta && S.sel.indexOf(f.id) < 0) { S.sel.push(f.id); if (S.qtd[f.id] == null) S.qtd[f.id] = 1; }
      });
      render();
    },
    limparEscolha: function () { S.sel = []; render(); },
    apagarFotos: async function () {
      var ids = S.sel.filter(function (id) { var f = fotoPorId(id); return f && f.pastaId === S.pasta; });
      if (!ids.length) return;
      var ok = await confirmar('Apagar fotos?', plural(ids.length, 'foto escolhida vai', 'fotos escolhidas vão') + ' sair do app. As fotos originais no computador continuam onde estavam.', 'Apagar');
      if (!ok) return;
      var r = await chamar(api.removerFotos(ids));
      if (r) { await recarregarBiblioteca(); render(); avisar(plural(ids.length, 'foto apagada', 'fotos apagadas') + '.'); }
    },
    escolherArquivos: async function () {
      var r = await chamar(api.escolherArquivos());
      if (r && r.valor.length) importarCaminhos(r.valor);
    },
    irLib: function () { irPara('lib'); },
    irPedido: function () { if (S.sel.length) irPara('ped'); },
    irPrev: function () {
      if (S.loop) return;
      if (!S.sel.length) { irPara('lib'); return; }
      S.sel.forEach(function (id) { if (!qtdNum(id)) S.qtd[id] = 1; });
      irPara('prev');
    },
    irImp: function () { montarFila(); irPara('imp'); },
    menos: function (el) { var id = el.getAttribute('data-id'); S.qtd[id] = Math.max(1, qtdFinal(id) - 1); render(); },
    mais: function (el) { var id = el.getAttribute('data-id'); S.qtd[id] = Math.min(999, qtdNum(id) + 1); render(); },
    tirarDoPedido: function (el) {
      var id = el.getAttribute('data-id');
      S.sel = S.sel.filter(function (x) { return x !== id; });
      if (!S.sel.length) irPara('lib'); else render();
    },
    impFoto: function (el) { S.imp[el.getAttribute('data-id')] = el.getAttribute('data-imp'); render(); },
    dividir: function () { dividirEntreLivres(); },
    impTodas: function (el) { var n = el.getAttribute('data-id'); S.sel.forEach(function (id) { S.imp[id] = n; }); render(); },
    qualFoto: function (el) { S.qual[el.getAttribute('data-id')] = el.getAttribute('data-q'); render(); },
    qualidadeTodas: async function (el) {
      var q = el.getAttribute('data-id');
      S.sel.forEach(function (id) { S.qual[id] = q; });
      render();
      var r = await chamar(api.salvarConfig({ qualidade: q }));
      if (r) S.cfg = r.valor;
    },
    focar: function (el) { S.foco = el.getAttribute('data-id'); S.molduraVisivel = true; S.selTextos = []; S.areaPend = S.areaPendMm = null; render(); },
    original: async function () {
      var id = S.foco;
      var f = fotoPorId(id);
      if (!fotoMexida(f)) return;
      var ok = await perguntar('Voltar a foto como veio?', 'O formato, o ajuste de tamanho, posição e giro e as edições desta foto (recorte, fundo, cores, textos) vão ser desfeitos. Dá para voltar com Desfazer.', 'Sim, voltar', 'Cancelar');
      if (!ok) return;
      var antes = retrato(f);
      f.edicao = Edicao.normalizar({});
      S.selTextos = [];
      salvarEd(id, true);
      f.forma = Layout.normalizarForma({ tipo: 'folha' });
      f.ajuste = Layout.normalizar(Layout.BASE);
      guardarHist(antes);
      clearTimeout(salvarTimer);
      chamar(api.salvarForma(id, f.forma, f.ajuste));
      render();
    },
    ferr: function (el) {
      var id = el.getAttribute('data-id');
      S.areaPend = S.areaPendMm = null;
      if (id === 'grade') { S.grade = !S.grade; render(); return; }
      if (id === 'texto') { novoTexto(); return; }
      if (id === 'recortar') { S.ferr = 'sel'; render(); abrirRecorte(); return; }
      S.ferr = S.ferr === id && id !== 'sel' ? 'sel' : id;
      if (S.ferr !== 'sel') S.selTextos = [];
      render();
    },
    fecharPop: function () { S.ferr = 'sel'; S.selTextos = []; S.areaPend = S.areaPendMm = null; render(); },
    desfazer: function () {
      var f = foto0();
      var h = f && S.hist[f.id];
      if (!h || !h.des.length) return;
      h.ref.push(retrato(f));
      voltarPara(f, h.des.pop());
    },
    refazer: function () {
      var f = foto0();
      var h = f && S.hist[f.id];
      if (!h || !h.ref.length) return;
      h.des.push(retrato(f));
      voltarPara(f, h.ref.pop());
    },
    areaRecortar: function () { var r = S.areaPend; S.areaPend = S.areaPendMm = null; S.ferr = 'sel'; if (r) mudarEd(function (ed) { ed.recorte = r; }); },
    areaApagar: function () { var r = S.areaPend; S.areaPend = S.areaPendMm = null; if (r) mudarEd(function (ed) { ed.apagar.push(r); }); },
    fundoLimpar: function () { mudarEd(function (ed) { ed.fundo = []; ed.apagar = []; }); },
    coresNormal: function () { mudarEd(function (ed) { ed.cores = { b: 100, c: 100, s: 100 }; }); },
    espelharH: function () { mudarEd(function (ed) { ed.espelho.h = !ed.espelho.h; }); },
    espelharV: function () { mudarEd(function (ed) { ed.espelho.v = !ed.espelho.v; }); },
    girar90: function () {
      var f = foto0();
      if (!f) return;
      var antes = retrato(f);
      var a = Layout.normalizar(f.ajuste);
      a.r = Math.round((a.r + 90) / 90) * 90;
      f.ajuste = Layout.normalizar(a);
      guardarHist(antes);
      guardarAjuste(f.id, f.ajuste, true);
      render();
    },
    txtFonte: function (el) { var k = el.getAttribute('data-id'); mudarTexto(function (t) { t.fonte = k; }); },
    txtCor: function (el) { var c = el.getAttribute('data-id'); mudarTexto(function (t) { t.cor = c; }); },
    txtMaior: function () { mudarTexto(function (t) { t.tam = Math.min(150, Math.round(t.tam) + 1); }); },
    txtMenor: function () { mudarTexto(function (t) { t.tam = Math.max(3, Math.round(t.tam) - 1); }); },
    txtDuplicar: function () {
      var novo = 't' + Date.now().toString(36);
      mudarTexto(function (t, ed) { ed.textos.push(Object.assign({}, t, { id: novo, x: t.x + 8, y: t.y + 8 })); });
      S.selTextos = [novo];
      render();
    },
    txtApagar: function () {
      var ids = S.selTextos.slice();
      S.selTextos = [];
      mudarEd(function (ed) { ed.textos = ed.textos.filter(function (t) { return ids.indexOf(t.id) < 0; }); });
    },
    formaTipo: function (el) {
      var f = fotoPorId(S.foco);
      if (!f) return;
      var tipo = el.getAttribute('data-id');
      var atual = Layout.normalizarForma(f.forma);
      if (atual.tipo === tipo) return;
      var d = Layout.FORMAS[tipo];
      var nova = { tipo: tipo };
      if (tipo !== 'folha') {
        var mesmoJeito = atual.tipo !== 'folha' && d.igual === Layout.FORMAS[atual.tipo].igual;
        nova = { tipo: tipo, w: mesmoJeito ? atual.w : d.w, h: mesmoJeito ? atual.h : d.h, qtd: atual.tipo !== 'folha' ? atual.qtd : 1, linha: atual.linha === true };
      }
      mudarForma(nova, Layout.BASE);
    },
    formaMais: function (el) { var c = el.getAttribute('data-id'); var fm = formaDoFoco(); mudarTamanho(c, Math.floor(fm[c] / 5) * 5 + 5); },
    formaMenos: function (el) { var c = el.getAttribute('data-id'); var fm = formaDoFoco(); mudarTamanho(c, Math.ceil(fm[c] / 5) * 5 - 5); },
    formaAtalho: function (el) { mudarTamanho('w', parseFloat(el.getAttribute('data-id')) * 10); },
    formaQtdMais: function () { var fm = formaDoFoco(); fm.qtd++; mudarForma(fm); },
    formaQtdMenos: function () { var fm = formaDoFoco(); fm.qtd--; mudarForma(fm); },
    formaEncher: function () { var fm = formaDoFoco(); fm.qtd = Layout.cabem(fm.w, fm.h); mudarForma(fm); },
    imprimir: function (el) {
      var t = el && el.getAttribute('data-t');
      if (t != null) { rodarFila(S.filas[parseInt(t, 10)]); return; }
      S.filas.forEach(function (L) { if (L.estado !== 'fim' && L.fila.length > L.feitas) rodarFila(L); });
    },
    pausar: function (el) {
      var t = el && el.getAttribute('data-t');
      S.filas.forEach(function (L, i) { if (L.loop && (t == null || String(i) === t)) L.pedirPausa = true; });
      render();
    },
    mandarOutra: async function (el) {
      var L = S.filas[parseInt(el.getAttribute('data-t'), 10)];
      if (!L) return;
      var alvo = await escolherDestino(L);
      if (alvo) mandarParaOutra(L, alvo);
    },
    recomecar: async function () {
      var ok = await confirmar('Imprimir tudo de novo?', 'A contagem volta para o começo e TODAS as fotos da fila serão impressas de novo, inclusive as que já saíram.', 'Imprimir tudo de novo');
      if (!ok) return;
      await limparFilaApp('imprimir tudo de novo');
      montarFila(true);
      render();
    },
    repetir: async function () { await limparFilaApp('imprimir tudo de novo'); montarFila(true); render(); },
    filaMais: function (el) { var it = itemDoBotao(el); if (it) { it.copias = Math.min(999, it.copias + 1); if (!it.movido) S.qtd[it.id] = it.copias; render(); } },
    filaMenos: function (el) { var it = itemDoBotao(el); if (it && it.copias > 1) { it.copias--; if (!it.movido) S.qtd[it.id] = it.copias; render(); } },
    filaTirar: async function (el) {
      var L = S.filas[parseInt(el.getAttribute('data-t'), 10) || 0];
      var i = parseInt(el.getAttribute('data-i'), 10);
      var it = L && L.fila[i];
      if (!it || i < L.feitas) return;
      var f = fotoPorId(it.id);
      var ok = await confirmar('Tirar da fila?', '“' + (f ? f.nome : 'Foto') + '” não vai ser impressa neste pedido.', 'Tirar da fila');
      if (!ok) return;
      L.fila.splice(i, 1);
      S.sel = S.sel.filter(function (x) { return x !== it.id; });
      if (L.feitas >= L.fila.length) {
        if (L.folhasProntas > 0) L.estado = 'fim';
        else S.filas = S.filas.filter(function (x) { return x !== L; });
        if (tudoPronto()) guardarNoHistorico();
      }
      render();
    },
    novoPedido: function () {
      if (S.filas.some(function (L) { return L.trabalhoPendente; })) limparFilaApp('novo pedido');
      S.sel = [];
      S.qtd = {};
      S.qual = {};
      S.imp = {};
      S.filas = [];
      api.salvarPedido(null);
      irPara('lib');
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-acao]');
    if (!el || el.disabled) return;
    var fn = acoes[el.getAttribute('data-acao')];
    if (fn) fn(el);
  });

  document.addEventListener('submit', async function (e) {
    var form = e.target.closest('[data-form="novaPasta"]');
    if (!form) return;
    e.preventDefault();
    var r = await chamar(api.criarPasta(S.nomeNova));
    if (!r) return;
    S.criandoPasta = false;
    S.nomeNova = '';
    await recarregarBiblioteca();
    S.pasta = r.valor.id;
    render();
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'nomePasta') { S.nomeNova = e.target.value; return; }
    if (S.tela === 'prev' && e.target.closest && e.target.closest('#popEd')) { editarAoVivo(e.target); return; }
    var id = e.target.getAttribute('data-qtd');
    if (id) {
      var v = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
      if (v !== e.target.value) e.target.value = v;
      S.qtd[id] = v === '' ? '' : Math.min(999, parseInt(v, 10));
      atualizarTotal();
    }
  });

  // Controles do painel de edição: cores, quanto apagar, texto.
  function editarAoVivo(el) {
    var f = foto0();
    if (!f) return;
    var ed = edDe(f);
    var k = el.getAttribute('data-cor');
    if (k) {
      marcarAntes();
      ed.cores[k] = parseInt(el.value, 10);
      f.edicao = Edicao.normalizar(ed);
      var rot = document.getElementById('cor_' + k);
      if (rot) rot.textContent = ed.cores[k] + '%';
      aplicarAjuste(f.ajuste);
      if (PREV.desenho) PREV.desenho.atualizar(f.ajuste, PREV.proporcao, f.edicao);
      return;
    }
    if (el.hasAttribute('data-tol')) { var tt = document.getElementById('tolTxt'); if (tt) tt.textContent = el.value; return; }
    if (el.hasAttribute('data-txt')) {
      marcarAntes();
      var t = ed.textos.find(function (x) { return x.id === S.selTextos[0]; });
      if (!t) return;
      t.t = el.value.slice(0, 300);
      f.edicao = Edicao.normalizar(ed);
      redesenharTextos();
      salvarEd(f.id, false);
    }
  }

  document.addEventListener('change', function (e) {
    if (S.tela !== 'prev' || !e.target.closest || !e.target.closest('#popEd')) return;
    var el = e.target;
    var f = foto0();
    if (!f) return;
    if (el.hasAttribute('data-cor')) { salvarEd(f.id, true); confirmarAntes(); atualizarEtiquetaAjustada(f.id); return; }
    if (el.hasAttribute('data-txt')) { salvarEd(f.id, true); confirmarAntes(); return; }
    if (el.hasAttribute('data-txt-contorno')) { mudarTexto(function (t) { t.contorno = el.checked; }); return; }
    if (el.hasAttribute('data-tol')) {
      S.tolFundo = parseInt(el.value, 10) || 40;
      if (edDe(f).fundo.length) mudarEd(function (ed) { ed.fundo[ed.fundo.length - 1].t = S.tolFundo; });
    }
  });

  // Ferramentas de formato: medida digitada em cm e a linha de recorte.
  document.addEventListener('change', function (e) {
    var campo = e.target.getAttribute && e.target.getAttribute('data-forma-campo');
    if (campo) {
      var cmTxt = String(e.target.value).replace(',', '.').replace(/[^0-9.]/g, '');
      var v = parseFloat(cmTxt);
      if (isFinite(v) && v > 0) mudarTamanho(campo, v * 10); else render();
      return;
    }
    if (e.target.hasAttribute && e.target.hasAttribute('data-forma-linha')) {
      var fm = formaDoFoco();
      fm.linha = e.target.checked;
      mudarForma(fm);
    }
  });

  document.addEventListener('focusin', function (e) {
    if (e.target.classList && e.target.classList.contains('cm-input')) setTimeout(function () { e.target.select(); }, 0);
    if (e.target.getAttribute && e.target.getAttribute('data-qtd')) setTimeout(function () { e.target.select(); }, 0);
  });
  document.addEventListener('focusout', function (e) {
    var id = e.target.getAttribute && e.target.getAttribute('data-qtd');
    if (id && !qtdNum(id)) { S.qtd[id] = 1; e.target.value = '1'; atualizarTotal(); }
  });

  // Atalhos da tela "Como vai sair": Ctrl+Z, Ctrl+Y, Delete (textos) e Esc.
  document.addEventListener('keydown', function (e) {
    if (S.tela !== 'prev' || !modalEl.hidden || S.arrastando) return;
    var digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    var ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !digitando && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) acoes.refazer(); else acoes.desfazer(); return; }
    if (ctrl && !digitando && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); acoes.refazer(); return; }
    if (!digitando && (e.key === 'Delete' || e.key === 'Backspace') && S.selTextos.length) { e.preventDefault(); acoes.txtApagar(); return; }
    if (e.key === 'Escape' && (S.ferr !== 'sel' || S.selTextos.length || S.areaPend)) { e.preventDefault(); acoes.fecharPop(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!modalEl.hidden) { modalEl.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
      if (S.criandoPasta) { S.criandoPasta = false; render(); }
    }
    if (e.key === 'Enter' && e.target.getAttribute && (e.target.getAttribute('data-qtd') || e.target.getAttribute('data-forma-campo'))) e.target.blur();
  });

  // Arrastar arquivos do Windows para o app.
  var contadorArraste = 0;
  function temArquivos(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
  document.addEventListener('dragover', function (e) {
    if (!temArquivos(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = S.tela === 'lib' && S.pasta ? 'copy' : 'none';
  });
  document.addEventListener('dragenter', function (e) {
    if (!temArquivos(e) || S.tela !== 'lib') return;
    contadorArraste++;
    var area = document.getElementById('areaSoltar');
    if (area) area.classList.add('arrastando');
  });
  document.addEventListener('dragleave', function (e) {
    if (!temArquivos(e)) return;
    contadorArraste = Math.max(0, contadorArraste - 1);
    if (!contadorArraste) { var area = document.getElementById('areaSoltar'); if (area) area.classList.remove('arrastando'); }
  });
  document.addEventListener('drop', function (e) {
    if (!temArquivos(e)) return;
    e.preventDefault();
    contadorArraste = 0;
    var area = document.getElementById('areaSoltar');
    if (area) area.classList.remove('arrastando');
    if (S.tela !== 'lib') { avisar('Para adicionar fotos, volte para a tela Fotos.'); return; }
    var caminhos = Array.prototype.map.call(e.dataTransfer.files || [], function (f) { return api.caminhoDoArquivo(f); });
    importarCaminhos(caminhos);
  });

  window.addEventListener('resize', function () {
    if (S.tela === 'prev' && !S.arrastando && !(document.activeElement && document.activeElement.classList.contains('cm-input'))) render();
  });

  // Fila parada por falta de papel ou erro da impressora: confere a cada 3 segundos e, quando a impressora
  // volta a ficar pronta (papel reposto, botão da Epson apertado), continua sozinha, sem clicar no app.
  var vigiando = false;
  async function vigiarParadas() {
    if (vigiando) return;
    vigiando = true;
    try {
      for (var L of S.filas.slice()) {
        if (L.loop || !L.erroImpressora || !(L.estado === 'sem-papel' || L.estado === 'erro') || L.feitas >= L.fila.length) { L.voltou = 0; continue; }
        var r = await api.estadoImpressora(L.impressoraDoc || L.imp, L.trabalhoPendente ? L.documento : undefined);
        var st = r && r.ok ? r.valor : null;
        if (!st || st.suportado === false || st.estado === 'desconhecido') continue;
        S.estadoImpPor[L.imp] = st;
        var pronta = (st.estado === 'livre' || st.estado === 'imprimindo') && !st.trabalhoComErro;
        if (!pronta) { L.voltou = 0; continue; }
        // Duas leituras seguidas sem erro, para não continuar por causa de um instante.
        L.voltou = (L.voltou || 0) + 1;
        if (L.voltou < 2 || L.loop || !L.erroImpressora) continue;
        L.voltou = 0;
        anotar('fila ' + L.imp + ' continuou sozinha: impressora pronta de novo (' + st.estado + (st.temTrabalho ? ', folha parada voltou a sair' : '') + ')');
        rodarFila(L, true);
      }
    } finally {
      vigiando = false;
      renderChip();
    }
  }
  setInterval(vigiarParadas, 3000);

  // Confere a impressora de tempos em tempos, quando não está imprimindo.
  setInterval(function () { if (!S.loop && document.visibilityState === 'visible') atualizarImpressora(); }, 20000);

  // ---------- início ----------
  (async function iniciar() {
    var c = await api.obterConfig();
    if (c && c.ok) S.cfg = c.valor;
    var v = api.versaoApp ? await api.versaoApp() : null;
    if (v && v.ok) S.versao = v.valor;
    await recarregarBiblioteca();
    // Folhas que ficaram presas na impressora da vez anterior (antes de atualizar ou fechar) saem da fila.
    var tirou = await limparFilaApp('abrir o app');
    await retomarPedidoGuardado();
    if (S.voltouDeAtualizacao) avisar('App atualizado para a versão ' + (S.versao || '') + '. ' + (S.filas.length ? 'A fila continua aqui: é só clicar para continuar.' : 'O pedido continua aqui.'), 'nova', 8000);
    else if (tirou) avisar(plural(tirou, 'folha antiga foi tirada', 'folhas antigas foram tiradas') + ' da fila da impressora.', '', 6000);
    render();
    atualizarImpressora();
  })();

  // Fechar o app: se tem impressão no meio, confirma antes. O pedido fica guardado para continuar depois.
  api.aoPedirFechar(async function () {
    var falta = S.filas.length && !tudoPronto() && (prontasTudo() > 0 || S.loop) ? faltam() : 0;
    if (S.loop || falta > 0) {
      var ok = await confirmar('Fechar o app?', (S.loop ? 'A impressão está em andamento. ' : '') + (falta === 1 ? 'Ainda falta 1 folha.' : 'Ainda faltam ' + falta + ' folhas.') + ' O pedido fica guardado e, quando abrir o app de novo, dá para continuar de onde parou.', 'Fechar mesmo assim');
      if (!ok) return;
    }
    clearTimeout(salvarPedidoTimer);
    S.filas.forEach(function (L) { if (L.loop) L.pedirPausa = true; });
    var vazio = !S.sel.length && !S.filas.length;
    await api.salvarPedido(vazio || tudoPronto() ? null : dadosPedido());
    await limparFilaApp('fechar o app');
    api.fecharJanela();
  });

  // Para os testes automáticos.
  window.__estado = S;
})();
