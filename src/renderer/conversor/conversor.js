// Abre PDF, TIFF, Photoshop, HEIC e SVG e devolve cada página como imagem (data URL).
// Roda numa janela escondida; quem chama é o processo principal do app.
(function () {
  var LADO_MAX = 3600; // ~300 dpi numa folha A4
  var MAX_PAGINAS = 40;

  function base(caminho) { return new URL(caminho, location.href).href; }

  function canvasBranco(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function deRGBA(rgba, w, h) {
    var c = canvasBranco(w, h);
    var tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer || rgba, rgba.byteOffset || 0, w * h * 4), w, h), 0, 0);
    c.getContext('2d').drawImage(tmp, 0, 0);
    return c;
  }

  async function esperarPdfjs() {
    for (var i = 0; i < 100 && !window.pdfjsLib; i++) await new Promise(function (r) { setTimeout(r, 50); });
    if (!window.pdfjsLib) throw new Error('leitor de PDF não carregou');
    return window.pdfjsLib;
  }

  async function pdf(bytes) {
    var lib = await esperarPdfjs();
    var tarefa = lib.getDocument({
      data: bytes, isEvalSupported: false, enableXfa: false,
      cMapUrl: base('vendor/cmaps/'), cMapPacked: true,
      standardFontDataUrl: base('vendor/standard_fonts/'), wasmUrl: base('vendor/wasm/')
    });
    var doc = await tarefa.promise;
    var paginas = [];
    var n = Math.min(doc.numPages, MAX_PAGINAS);
    for (var i = 1; i <= n; i++) {
      var p = await doc.getPage(i);
      var v1 = p.getViewport({ scale: 1 });
      var escala = LADO_MAX / Math.max(v1.width, v1.height);
      var v = p.getViewport({ scale: escala });
      var c = canvasBranco(v.width, v.height);
      await p.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: v, background: '#ffffff' }).promise;
      paginas.push(c.toDataURL('image/png'));
      p.cleanup();
    }
    var total = doc.numPages;
    await tarefa.destroy();
    return { paginas: paginas, total: total };
  }

  function tiff(bytes) {
    var ifds = UTIF.decode(bytes.buffer);
    var paginas = [];
    ifds.slice(0, MAX_PAGINAS).forEach(function (ifd) {
      UTIF.decodeImage(bytes.buffer, ifd, ifds);
      var w = ifd.width, h = ifd.height;
      if (!w || !h || w < 8 || h < 8) return; // miniaturas guardadas dentro do TIFF
      paginas.push(deRGBA(UTIF.toRGBA8(ifd), w, h).toDataURL('image/png'));
    });
    if (!paginas.length) throw new Error('sem imagem');
    return { paginas: paginas.slice(0, 1) };
  }

  function psd(bytes) {
    var arq = agPsd.readPsd(bytes.buffer, { skipLayerImageData: true, skipThumbnail: true, useImageData: false });
    if (!arq.canvas) throw new Error('sem imagem');
    var c = canvasBranco(arq.width, arq.height);
    c.getContext('2d').drawImage(arq.canvas, 0, 0);
    return { paginas: [c.toDataURL('image/png')] };
  }

  var heif = null;
  function heic(bytes) {
    if (!heif) heif = typeof libheif === 'function' ? libheif() : libheif;
    var imgs = new heif.HeifDecoder().decode(bytes);
    if (!imgs || !imgs.length) throw new Error('sem imagem');
    var img = imgs[0];
    var w = img.get_width(), h = img.get_height();
    return new Promise(function (resolve, reject) {
      var dados = new ImageData(w, h);
      img.display(dados, function (r) {
        if (!r) { reject(new Error('não deu para ler')); return; }
        var c = canvasBranco(w, h);
        var tmp = document.createElement('canvas');
        tmp.width = w; tmp.height = h;
        tmp.getContext('2d').putImageData(r, 0, 0);
        c.getContext('2d').drawImage(tmp, 0, 0);
        resolve({ paginas: [c.toDataURL('image/jpeg', 0.95)] });
      });
    });
  }

  function svg(bytes) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 2480, h = img.naturalHeight || 3508;
        var e = LADO_MAX / Math.max(w, h);
        var c = canvasBranco(w * e, h * e);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve({ paginas: [c.toDataURL('image/png')] });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('não deu para ler')); };
      img.src = url;
    });
  }

  var TIPOS = { pdf: pdf, tiff: tiff, psd: psd, heic: heic, svg: svg };

  window.converter = async function (tipo, url) {
    try {
      var resp = await fetch(url);
      if (!resp.ok) return { erro: 'não foi encontrado' };
      var bytes = new Uint8Array(await resp.arrayBuffer());
      var r = await TIPOS[tipo](bytes);
      return r;
    } catch (e) {
      console.error('converter', tipo, e);
      return { erro: tipo === 'pdf' && /password/i.test(String(e && e.name)) ? 'está protegido com senha' : 'não deu para abrir (o arquivo pode estar estragado)' };
    }
  };
})();
