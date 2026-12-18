// Desenha as cópias da foto recortada no formato escolhido (círculo, quadrado...).
// O mesmo código monta a tela "Como vai sair" (em px) e a folha que vai para a impressora (em mm),
// para que o que aparece na tela seja o que sai no papel.
(function (raiz) {
  var CORACAO = 'M0.5,0.24 C0.5,0.1 0.39,0 0.26,0 C0.11,0 0,0.12 0,0.28 C0,0.56 0.3,0.76 0.5,1 C0.7,0.76 1,0.56 1,0.28 C1,0.12 0.89,0 0.74,0 C0.61,0 0.5,0.1 0.5,0.24 Z';
  var NS = 'http://www.w3.org/2000/svg';

  var CLIP = {
    circulo: 'circle(50% at 50% 50%)',
    oval: 'ellipse(50% 50% at 50% 50%)',
    arredondado: 'inset(0 round 12%)',
    quadrado: '',
    retangulo: '',
    coracao: 'url(#if-clip-coracao)'
  };

  // O recorte do coração usa um <clipPath> do SVG, que precisa existir uma vez na página.
  function garantirDefs() {
    if (document.getElementById('if-clip-coracao')) return;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = '<defs><clipPath id="if-clip-coracao" clipPathUnits="objectBoundingBox"><path d="' + CORACAO + '"></path></clipPath></defs>';
    document.body.appendChild(svg);
  }

  // Linha fininha em volta do formato, para ajudar a recortar.
  function contorno(tipo) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1 1');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'if-contorno');
    var el;
    if (tipo === 'circulo' || tipo === 'oval') {
      el = document.createElementNS(NS, 'ellipse');
      el.setAttribute('cx', '0.5'); el.setAttribute('cy', '0.5'); el.setAttribute('rx', '0.5'); el.setAttribute('ry', '0.5');
    } else if (tipo === 'coracao') {
      el = document.createElementNS(NS, 'path');
      el.setAttribute('d', CORACAO);
    } else {
      el = document.createElementNS(NS, 'rect');
      el.setAttribute('x', '0'); el.setAttribute('y', '0'); el.setAttribute('width', '1'); el.setAttribute('height', '1');
      if (tipo === 'arredondado') { el.setAttribute('rx', '0.12'); el.setAttribute('ry', '0.12'); }
    }
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', '#8a8f96');
    el.setAttribute('stroke-width', '1');
    el.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.appendChild(el);
    return svg;
  }

  function por(el, r, k, u) {
    el.style.left = (r.left * k) + u;
    el.style.top = (r.top * k) + u;
    el.style.width = (r.w * k) + u;
    el.style.height = (r.h * k) + u;
  }

  // Textos por cima da foto (nome, idade...). Devolve a camada criada.
  function textos(alvo, lista, k, u) {
    var E = raiz.Edicao;
    var camada = document.createElement('div');
    camada.className = 'if-textos';
    camada.style.position = 'absolute';
    camada.style.left = '0';
    camada.style.top = '0';
    camada.style.width = '100%';
    camada.style.height = '100%';
    camada.style.pointerEvents = 'none';
    (lista || []).forEach(function (t) {
      var el = document.createElement('div');
      el.className = 'if-texto';
      E.estiloTexto(el, t, k, u);
      camada.appendChild(el);
    });
    alvo.appendChild(camada);
    return camada;
  }

  // Cores e espelho da foto (por CSS, iguais na tela e no papel).
  function visual(img, ed, giro) {
    var E = raiz.Edicao;
    img.style.filter = ed ? E.filtroCss(ed) : '';
    var t = (giro ? 'rotate(' + giro + 'deg) ' : '') + (ed ? E.espelhoCss(ed) : '');
    img.style.transform = t.trim();
  }

  // Monta as cópias dentro de "alvo" (que representa a folha A4).
  // o: { url, forma, ajuste, proporcao, k (unidades por mm), u ('px' ou 'mm'), aoCarregar, edicao }
  // Devolve { atualizar(ajuste, proporcao, edicao) } para mexer sem montar tudo de novo.
  function montar(alvo, o) {
    garantirDefs();
    var L = raiz.Layout;
    var forma = L.normalizarForma(o.forma);
    var k = o.k || 1;
    var u = o.u || 'px';
    var imgs = [];
    var caixas = [];
    var camadasTexto = [];
    var ed = o.edicao || null;
    var proporcao = o.proporcao;
    var faltam = 0;
    L.posicoes(forma).forEach(function (pos) {
      var caixa = document.createElement('div');
      caixa.className = 'if-forma';
      caixa.style.position = 'absolute';
      caixa.style.overflow = 'hidden';
      if (CLIP[forma.tipo]) caixa.style.clipPath = CLIP[forma.tipo];
      por(caixa, pos, k, u);
      var img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.style.position = 'absolute';
      img.style.maxWidth = 'none';
      img.style.transformOrigin = 'center center';
      if (o.aoCarregar) {
        faltam++;
        var pronto = function () { faltam--; if (!faltam) o.aoCarregar(); };
        img.onload = function () { if (img.decode) img.decode().then(pronto, pronto); else pronto(); };
        img.onerror = function () { o.aoCarregar(new Error('foto')); };
      }
      img.src = o.url;
      caixa.appendChild(img);
      alvo.appendChild(caixa);
      imgs.push(img);
      caixas.push(caixa);
      if (forma.linha) {
        var linha = contorno(forma.tipo);
        linha.style.position = 'absolute';
        linha.style.overflow = 'visible';
        linha.style.pointerEvents = 'none';
        por(linha, pos, k, u);
        alvo.appendChild(linha);
      }
    });
    function porTextos() {
      camadasTexto.forEach(function (c) { c.remove(); });
      camadasTexto = [];
      var lista = ed && raiz.Edicao ? raiz.Edicao.normalizar(ed).textos : [];
      if (!lista.length) return;
      caixas.forEach(function (caixa) { camadasTexto.push(textos(caixa, lista, k, u)); });
    }
    function atualizar(ajuste, novaProporcao, novaEdicao) {
      if (novaProporcao) proporcao = novaProporcao;
      if (novaEdicao !== undefined) { ed = novaEdicao; porTextos(); }
      var r = L.fotoNaForma(ajuste, forma, proporcao);
      imgs.forEach(function (img) {
        por(img, r, k, u);
        visual(img, ed, r.r);
      });
    }
    function trocarUrl(url) { imgs.forEach(function (img) { img.src = url; }); }
    porTextos();
    atualizar(o.ajuste);
    return { atualizar: atualizar, trocarUrl: trocarUrl, total: imgs.length };
  }

  raiz.Desenho = { montar: montar, contorno: contorno, textos: textos, visual: visual, CLIP: CLIP, CORACAO: CORACAO };
})(typeof self !== 'undefined' ? self : this);
