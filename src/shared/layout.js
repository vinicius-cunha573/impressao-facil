// Posição da foto na folha A4. Usado pela tela "Como vai sair" e pela impressão,
// para que o que aparece na tela seja exatamente o que sai no papel.
// Tudo em milímetros: x e y deslocam o centro da foto, s é o tamanho (1 = folha inteira),
// r é o giro em graus.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Layout = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  var PAGINA = { w: 210, h: 297 };
  var BASE = { s: 1, x: 0, y: 0, r: 0 };

  function numero(v, padrao) {
    if (v == null || v === '' || typeof v === 'boolean') return padrao;
    var n = Number(v);
    return isFinite(n) ? n : padrao;
  }

  function limitar(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function normalizar(aj) {
    aj = aj || {};
    var r = Math.round(numero(aj.r, 0) * 10) / 10 % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    r = Math.round(r * 10) / 10;
    return {
      s: Math.round(limitar(numero(aj.s, 1), 0.1, 5) * 1000) / 1000,
      x: Math.round(limitar(numero(aj.x, 0), -400, 400) * 10) / 10,
      y: Math.round(limitar(numero(aj.y, 0), -400, 400) * 10) / 10,
      r: r === 0 ? 0 : r
    };
  }

  function ehPadrao(aj) {
    var a = normalizar(aj);
    return a.s === 1 && a.x === 0 && a.y === 0 && a.r === 0;
  }

  // Caixa da foto em mm, antes do giro (o giro é em volta do centro da caixa).
  function caixa(aj) {
    var a = normalizar(aj);
    var w = PAGINA.w * a.s;
    var h = PAGINA.h * a.s;
    return { left: PAGINA.w / 2 + a.x - w / 2, top: PAGINA.h / 2 + a.y - h / 2, w: w, h: h, r: a.r };
  }

  // Giro que "gruda" em 0, 90, 180 e 270 graus quando está perto.
  function grudarGiro(r, tolerancia) {
    var t = tolerancia == null ? 5 : tolerancia;
    var perto = Math.round(r / 90) * 90;
    return Math.abs(r - perto) < t ? perto : r;
  }

  // ---------- Formatos (círculo, quadrado...) ----------
  // A foto pode ser recortada num formato. Na folha cabem uma ou várias cópias do formato,
  // arrumadas em linhas e centralizadas. Medidas em mm.
  var FORMAS = {
    folha: { nome: 'Folha inteira' },
    circulo: { nome: 'Círculo', igual: true, w: 190 },
    quadrado: { nome: 'Quadrado', igual: true, w: 190 },
    arredondado: { nome: 'Cantos redondos', igual: true, w: 190 },
    coracao: { nome: 'Coração', igual: true, w: 180 },
    retangulo: { nome: 'Retângulo', igual: false, w: 190, h: 130 },
    oval: { nome: 'Oval', igual: false, w: 150, h: 200 }
  };
  var MARGEM = 5;   // mm livres na borda da folha
  var ESPACO = 4;   // mm entre uma cópia e outra
  var MIN = 15;
  var MAXW = PAGINA.w - 2 * MARGEM;
  var MAXH = PAGINA.h - 2 * MARGEM;

  function grade(w, h) {
    return {
      cols: Math.max(1, Math.floor((PAGINA.w - 2 * MARGEM + ESPACO) / (w + ESPACO))),
      rows: Math.max(1, Math.floor((PAGINA.h - 2 * MARGEM + ESPACO) / (h + ESPACO)))
    };
  }

  function cabem(w, h) {
    var g = grade(w, h);
    return g.cols * g.rows;
  }

  function normalizarForma(fm) {
    fm = fm || {};
    var tipo = Object.prototype.hasOwnProperty.call(FORMAS, fm.tipo) ? fm.tipo : 'folha';
    if (tipo === 'folha') return { tipo: 'folha' };
    var d = FORMAS[tipo];
    var w = Math.round(limitar(numero(fm.w, d.w), MIN, MAXW) * 10) / 10;
    var h = d.igual ? w : Math.round(limitar(numero(fm.h, d.h), MIN, MAXH) * 10) / 10;
    var qtd = Math.round(limitar(numero(fm.qtd, 1), 1, cabem(w, h)));
    return { tipo: tipo, w: w, h: h, qtd: qtd, linha: fm.linha === true };
  }

  function ehFolha(fm) {
    return normalizarForma(fm).tipo === 'folha';
  }

  // Onde fica cada cópia do formato na folha.
  function posicoes(fm) {
    var f = normalizarForma(fm);
    if (f.tipo === 'folha') return [];
    var g = grade(f.w, f.h);
    var cols = Math.min(g.cols, f.qtd);
    var linhas = Math.ceil(f.qtd / cols);
    var altura = linhas * f.h + (linhas - 1) * ESPACO;
    var topo = (PAGINA.h - altura) / 2;
    var lista = [];
    for (var l = 0; l < linhas; l++) {
      var nLinha = Math.min(cols, f.qtd - l * cols);
      var largura = nLinha * f.w + (nLinha - 1) * ESPACO;
      var esq = (PAGINA.w - largura) / 2;
      for (var c = 0; c < nLinha; c++) {
        lista.push({ left: esq + c * (f.w + ESPACO), top: topo + l * (f.h + ESPACO), w: f.w, h: f.h });
      }
    }
    return lista;
  }

  // A foto dentro do formato: começa cobrindo o formato todo (sem sobrar branco)
  // e depois recebe o ajuste (tamanho, posição e giro), relativo ao formato.
  function fotoNaForma(aj, fm, proporcao) {
    var a = normalizar(aj);
    var f = normalizarForma(fm);
    var ia = proporcao > 0 ? proporcao : 210 / 297;
    var w, h;
    if (ia > f.w / f.h) { h = f.h; w = h * ia; } else { w = f.w; h = w / ia; }
    w *= a.s;
    h *= a.s;
    return { left: f.w / 2 + a.x - w / 2, top: f.h / 2 + a.y - h / 2, w: w, h: h, r: a.r };
  }

  function cm(mm) {
    var v = Math.round(mm / 10 * 10) / 10;
    return String(v).replace('.', ',');
  }

  // Texto curto do formato, por exemplo "Círculo de 19 cm" ou "6 círculos de 5 cm".
  function descreverForma(fm) {
    var f = normalizarForma(fm);
    if (f.tipo === 'folha') return '';
    var medida = FORMAS[f.tipo].igual ? cm(f.w) + ' cm' : cm(f.w) + ' × ' + cm(f.h) + ' cm';
    var plurais = { circulo: 'círculos', quadrado: 'quadrados', arredondado: 'quadrados de cantos redondos', coracao: 'corações', retangulo: 'retângulos', oval: 'ovais' };
    if (f.qtd === 1) return FORMAS[f.tipo].nome + ' de ' + medida;
    return f.qtd + ' ' + plurais[f.tipo] + ' de ' + medida;
  }

  return {
    PAGINA: PAGINA, BASE: BASE, normalizar: normalizar, ehPadrao: ehPadrao, caixa: caixa, grudarGiro: grudarGiro,
    FORMAS: FORMAS, MARGEM: MARGEM, ESPACO: ESPACO, MIN: MIN, MAXW: MAXW, MAXH: MAXH,
    normalizarForma: normalizarForma, ehFolha: ehFolha, cabem: cabem, posicoes: posicoes, fotoNaForma: fotoNaForma,
    cm: cm, descreverForma: descreverForma
  };
});
