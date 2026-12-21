// Monta uma folha A4 com a foto já ajustada (e editada) e avisa quando está pronta para imprimir.
(function () {
  var q = new URLSearchParams(location.search);
  var id = q.get('id') || '';
  var aj = {};
  var fm = {};
  var ed = {};
  try { aj = JSON.parse(q.get('aj') || '{}'); } catch (e) { aj = {}; }
  try { fm = JSON.parse(q.get('fm') || '{}'); } catch (e) { fm = {}; }
  try { ed = Edicao.normalizar(JSON.parse(q.get('ed') || '{}')); } catch (e) { ed = Edicao.normalizar({}); }
  var original = 'foto://' + encodeURIComponent(id) + '/';
  var folha = document.getElementById('folha');
  var caixa = document.getElementById('caixa');
  var img = document.getElementById('foto');

  function erro() { document.title = 'erro'; }

  // Folha que vira imagem: amplia a folha A4 para ocupar exatamente a largura da janela.
  if (q.get('r') === '1') {
    var ampliar = function () { folha.style.zoom = String(window.innerWidth / (210 / 25.4 * 96)); };
    ampliar();
    window.addEventListener('resize', ampliar);
  }
  // Pronto só depois que as letras dos textos carregaram.
  function pronto() {
    var f = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    f.then(function () { document.title = 'pronto'; }, function () { document.title = 'pronto'; });
  }

  // Recorte e partes apagadas: redesenha a foto inteira (resolução original) antes de montar.
  function prepararUrl(feito) {
    if (!Edicao.mexeNosPixels(ed)) { feito(original); return; }
    var orig = new Image();
    orig.crossOrigin = 'anonymous';
    orig.onerror = erro;
    orig.onload = function () {
      try {
        Edicao.processar(orig, ed, 6000).toBlob(function (blob) {
          if (!blob) { erro(); return; }
          feito(URL.createObjectURL(blob));
        }, 'image/png');
      } catch (e) { erro(); }
    };
    orig.src = original;
  }

  prepararUrl(function (url) {
    if (!Layout.ehFolha(fm)) {
      // Foto recortada em formatos (círculo, quadrado...): mede a foto e monta as cópias.
      caixa.remove();
      var medir = new Image();
      medir.onerror = erro;
      medir.onload = function () {
        Desenho.montar(folha, {
          url: url, forma: fm, ajuste: aj, proporcao: medir.naturalWidth / medir.naturalHeight, k: 1, u: 'mm', edicao: ed,
          aoCarregar: function (e) { if (e) erro(); else pronto(); }
        });
      };
      medir.src = url;
      return;
    }

    var c = Layout.caixa(aj);
    caixa.style.left = c.left + 'mm';
    caixa.style.top = c.top + 'mm';
    caixa.style.width = c.w + 'mm';
    caixa.style.height = c.h + 'mm';
    caixa.style.transform = 'rotate(' + c.r + 'deg)';
    Desenho.visual(img, ed, 0);
    if (ed.textos.length) Desenho.textos(folha, ed.textos, 1, 'mm');
    img.onerror = erro;
    img.onload = function () {
      if (img.decode) img.decode().then(pronto, pronto); else pronto();
    };
    img.src = url;
  });
})();
