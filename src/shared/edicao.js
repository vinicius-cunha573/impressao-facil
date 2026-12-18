// Edições da foto feitas em "Como vai sair": recorte, apagar fundo, apagar um pedaço,
// cores, espelho e textos. O mesmo código é usado na tela e na folha que vai para a impressora,
// para que o que aparece na tela seja o que sai no papel.
// Posições na foto são frações (0 a 1) da foto ORIGINAL; textos ficam em mm na folha
// (no modo de formatos, em mm dentro da primeira cópia, e se repetem nas outras).
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Edicao = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  var FONTES = {
    simples: { nome: 'Simples', css: '"Atkinson Hyperlegible", Arial, sans-serif', peso: 700 },
    grossa: { nome: 'Grossa', css: '"Arial Black", "Segoe UI Black", Impact, sans-serif', peso: 900 },
    divertida: { nome: 'Divertida', css: '"Comic Sans MS", "Segoe Print", cursive', peso: 700 },
    elegante: { nome: 'Elegante', css: 'Georgia, "Times New Roman", serif', peso: 700 },
    manuscrita: { nome: 'À mão', css: '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive', peso: 400 }
  };
  var CORES = ['#111111', '#ffffff', '#e03131', '#e8508a', '#f08c00', '#f5c400', '#2f9e44', '#1c64d8', '#7048e8', '#8b5a2b'];

  function num(v, padrao, min, max) {
    var n = Number(v);
    if (v == null || v === '' || typeof v === 'boolean' || !isFinite(n)) n = padrao;
    return Math.min(max, Math.max(min, n));
  }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function r1(n) { return Math.round(n * 10) / 10; }

  function retangulo(r) {
    if (!r || typeof r !== 'object') return null;
    var x = num(r.x, 0, 0, 1), y = num(r.y, 0, 0, 1);
    var w = num(r.w, 1, 0, 1 - x), h = num(r.h, 1, 0, 1 - y);
    if (w < 0.01 || h < 0.01) return null;
    return { x: r3(x), y: r3(y), w: r3(w), h: r3(h) };
  }

  function cor(c, padrao) {
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : padrao;
  }

  function texto(t, i) {
    if (!t || typeof t !== 'object') return null;
    var conteudo = String(t.t == null ? '' : t.t).replace(/\r/g, '').slice(0, 300);
    var r = num(t.r, 0, -360, 360) % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    return {
      id: String(t.id || ('t' + i)).replace(/[^a-z0-9_-]/gi, '').slice(0, 20) || ('t' + i),
      t: conteudo,
      x: r1(num(t.x, 105, -300, 500)),
      y: r1(num(t.y, 148.5, -300, 600)),
      tam: r1(num(t.tam, 14, 3, 150)),
      cor: cor(t.cor, '#111111'),
      contorno: t.contorno === true,
      fonte: FONTES[t.fonte] ? t.fonte : 'simples',
      r: r1(r) === 0 ? 0 : r1(r)
    };
  }

  function normalizar(ed) {
    ed = ed && typeof ed === 'object' ? ed : {};
    var c = ed.cores || {};
    var e = ed.espelho || {};
    var recorte = retangulo(ed.recorte);
    if (recorte && recorte.x === 0 && recorte.y === 0 && recorte.w === 1 && recorte.h === 1) recorte = null;
    return {
      recorte: recorte,
      fundo: (Array.isArray(ed.fundo) ? ed.fundo : []).slice(0, 40).map(function (p) {
        return p && typeof p === 'object' ? { x: r3(num(p.x, 0, 0, 1)), y: r3(num(p.y, 0, 0, 1)), t: Math.round(num(p.t, 40, 1, 150)) } : null;
      }).filter(Boolean),
      apagar: (Array.isArray(ed.apagar) ? ed.apagar : []).slice(0, 40).map(retangulo).filter(Boolean),
      cores: {
        b: Math.round(num(c.b, 100, 30, 200)),
        c: Math.round(num(c.c, 100, 30, 200)),
        s: Math.round(num(c.s, 100, 0, 250))
      },
      espelho: { h: e.h === true, v: e.v === true },
      textos: (Array.isArray(ed.textos) ? ed.textos : []).slice(0, 30).map(texto).filter(Boolean)
    };
  }

  function ehPadrao(ed) {
    var e = normalizar(ed);
    return !e.recorte && !e.fundo.length && !e.apagar.length && e.cores.b === 100 && e.cores.c === 100 &&
      e.cores.s === 100 && !e.espelho.h && !e.espelho.v && !e.textos.length;
  }

  // Precisa redesenhar a foto (recorte ou partes apagadas)? Cores e espelho vão por CSS.
  function mexeNosPixels(ed) {
    var e = normalizar(ed);
    return !!(e.recorte || e.fundo.length || e.apagar.length);
  }

  function chavePixels(ed) {
    var e = normalizar(ed);
    return JSON.stringify([e.recorte, e.fundo, e.apagar]);
  }

  function filtroCss(ed) {
    var c = normalizar(ed).cores;
    if (c.b === 100 && c.c === 100 && c.s === 100) return '';
    return 'brightness(' + c.b + '%) contrast(' + c.c + '%) saturate(' + c.s + '%)';
  }

  function espelhoCss(ed) {
    var e = normalizar(ed).espelho;
    if (!e.h && !e.v) return '';
    return 'scale(' + (e.h ? -1 : 1) + ', ' + (e.v ? -1 : 1) + ')';
  }

  // Ponto na foto que aparece na folha (u, v de 0 a 1, já recortada e espelhada) → ponto na original.
  function pontoNaOriginal(ed, u, v) {
    var e = normalizar(ed);
    if (e.espelho.h) u = 1 - u;
    if (e.espelho.v) v = 1 - v;
    var rc = e.recorte || { x: 0, y: 0, w: 1, h: 1 };
    return { x: rc.x + u * rc.w, y: rc.y + v * rc.h };
  }

  // Apaga (deixa transparente) a área de cor parecida ligada ao ponto clicado.
  function apagarCor(dados, largura, altura, px, py, tolerancia) {
    var d = dados;
    var i0 = (py * largura + px) * 4;
    if (d[i0 + 3] === 0) return 0;
    var r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2];
    var lim = tolerancia * tolerancia;
    var visto = new Uint8Array(largura * altura);
    var pilha = new Int32Array(largura * altura);
    var topo = 0;
    var n = 0;
    pilha[topo++] = py * largura + px;
    visto[py * largura + px] = 1;
    while (topo) {
      var p = pilha[--topo];
      var i = p * 4;
      var dr = d[i] - r0, dg = d[i + 1] - g0, db = d[i + 2] - b0;
      if (d[i + 3] !== 0 && dr * dr + dg * dg + db * db > lim) continue;
      d[i + 3] = 0;
      n++;
      var x = p % largura, y = (p - x) / largura;
      if (x > 0 && !visto[p - 1]) { visto[p - 1] = 1; pilha[topo++] = p - 1; }
      if (x < largura - 1 && !visto[p + 1]) { visto[p + 1] = 1; pilha[topo++] = p + 1; }
      if (y > 0 && !visto[p - largura]) { visto[p - largura] = 1; pilha[topo++] = p - largura; }
      if (y < altura - 1 && !visto[p + largura]) { visto[p + largura] = 1; pilha[topo++] = p + largura; }
    }
    return n;
  }

  // Desenha a foto com recorte e partes apagadas num <canvas> (só no navegador).
  // maxLado limita o tamanho (a tela usa menor, a impressão usa a foto inteira).
  function processar(img, ed, maxLado) {
    var e = normalizar(ed);
    var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    var k = maxLado && Math.max(W, H) > maxLado ? maxLado / Math.max(W, H) : 1;
    var w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    var tela = document.createElement('canvas');
    tela.width = w;
    tela.height = h;
    var ctx = tela.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    if (e.fundo.length) {
      var dados = ctx.getImageData(0, 0, w, h);
      e.fundo.forEach(function (p) {
        apagarCor(dados.data, w, h, Math.min(w - 1, Math.floor(p.x * w)), Math.min(h - 1, Math.floor(p.y * h)), p.t);
      });
      ctx.putImageData(dados, 0, 0);
    }
    e.apagar.forEach(function (r) { ctx.clearRect(r.x * w, r.y * h, r.w * w, r.h * h); });
    if (!e.recorte) return tela;
    var rc = e.recorte;
    var sx = Math.round(rc.x * w), sy = Math.round(rc.y * h);
    var sw = Math.max(1, Math.round(rc.w * w)), sh = Math.max(1, Math.round(rc.h * h));
    var saida = document.createElement('canvas');
    saida.width = sw;
    saida.height = sh;
    saida.getContext('2d').drawImage(tela, sx, sy, sw, sh, 0, 0, sw, sh);
    return saida;
  }

  // Estilo de um texto, em "u" (px ou mm) com k unidades por mm.
  function estiloTexto(el, t, k, u) {
    var f = FONTES[t.fonte] || FONTES.simples;
    el.textContent = t.t;
    el.style.position = 'absolute';
    el.style.left = (t.x * k) + u;
    el.style.top = (t.y * k) + u;
    el.style.transform = 'translate(-50%, -50%)' + (t.r ? ' rotate(' + t.r + 'deg)' : '');
    el.style.fontFamily = f.css;
    el.style.fontWeight = String(f.peso);
    el.style.fontSize = (t.tam * k) + u;
    el.style.lineHeight = '1.1';
    el.style.whiteSpace = 'pre';
    el.style.textAlign = 'center';
    el.style.color = t.cor;
    el.style.webkitTextStroke = t.contorno ? (t.tam * 0.16 * k) + u + ' ' + (t.cor === '#ffffff' ? '#111111' : '#ffffff') : '';
    el.style.paintOrder = t.contorno ? 'stroke fill' : '';
  }

  return {
    FONTES: FONTES, CORES: CORES, normalizar: normalizar, ehPadrao: ehPadrao, mexeNosPixels: mexeNosPixels,
    chavePixels: chavePixels, filtroCss: filtroCss, espelhoCss: espelhoCss, pontoNaOriginal: pontoNaOriginal,
    apagarCor: apagarCor, processar: processar, estiloTexto: estiloTexto, texto: texto
  };
});
