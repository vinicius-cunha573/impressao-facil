// Monta uma folha A4 com a foto já ajustada e avisa quando está pronta para imprimir.
(function () {
  var q = new URLSearchParams(location.search);
  var id = q.get('id') || '';
  var aj = {};
  var fm = {};
  try { aj = JSON.parse(q.get('aj') || '{}'); } catch (e) { aj = {}; }
  try { fm = JSON.parse(q.get('fm') || '{}'); } catch (e) { fm = {}; }
  var url = 'foto://' + encodeURIComponent(id) + '/';
  var caixa = document.getElementById('caixa');
  var img = document.getElementById('foto');

  if (!Layout.ehFolha(fm)) {
    // Foto recortada em formatos (círculo, quadrado...): mede a foto e monta as cópias.
    caixa.remove();
    var medir = new Image();
    medir.onerror = function () { document.title = 'erro'; };
    medir.onload = function () {
      Desenho.montar(document.getElementById('folha'), {
        url: url, forma: fm, ajuste: aj, proporcao: medir.naturalWidth / medir.naturalHeight, k: 1, u: 'mm',
        aoCarregar: function (erro) { document.title = erro ? 'erro' : 'pronto'; }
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
  img.onerror = function () { document.title = 'erro'; };
  img.onload = function () {
    var pronto = function () { document.title = 'pronto'; };
    if (img.decode) img.decode().then(pronto, pronto); else pronto();
  };
  img.src = url;
})();
