const test = require('node:test');
const assert = require('node:assert');
const Edicao = require('../src/shared/edicao');

test('edição vazia é padrão e não mexe nos pixels', () => {
  const e = Edicao.normalizar(undefined);
  assert.ok(Edicao.ehPadrao(e));
  assert.strictEqual(Edicao.mexeNosPixels(e), false);
  assert.strictEqual(Edicao.filtroCss(e), '');
  assert.strictEqual(Edicao.espelhoCss(e), '');
});

test('normaliza recorte, cores, textos e descarta lixo', () => {
  const e = Edicao.normalizar({
    recorte: { x: 0.2, y: -1, w: 2, h: 0.5 },
    cores: { b: 999, c: 'x', s: 150 },
    espelho: { h: 1, v: true },
    fundo: [{ x: 2, y: 0.5, t: 500 }, null],
    apagar: [{ x: 0.1, y: 0.1, w: 0.001, h: 0.5 }],
    textos: [{ t: 'Ana', fonte: 'nenhuma', cor: 'red', tam: 1000, id: 'a b<' }, 'lixo']
  });
  assert.deepStrictEqual(e.recorte, { x: 0.2, y: 0, w: 0.8, h: 0.5 });
  assert.deepStrictEqual(e.cores, { b: 200, c: 100, s: 150 });
  assert.deepStrictEqual(e.espelho, { h: false, v: true });
  assert.deepStrictEqual(e.fundo, [{ x: 1, y: 0.5, t: 150 }]);
  assert.strictEqual(e.apagar.length, 0);
  assert.strictEqual(e.textos.length, 1);
  assert.strictEqual(e.textos[0].fonte, 'simples');
  assert.strictEqual(e.textos[0].cor, '#111111');
  assert.strictEqual(e.textos[0].tam, 150);
  assert.strictEqual(e.textos[0].id, 'ab');
  assert.ok(Edicao.mexeNosPixels(e));
  assert.ok(!Edicao.ehPadrao(e));
});

test('recorte da foto inteira conta como sem recorte', () => {
  assert.strictEqual(Edicao.normalizar({ recorte: { x: 0, y: 0, w: 1, h: 1 } }).recorte, null);
});

test('ponto na foto mostrada volta para a original (recorte e espelho)', () => {
  const ed = { recorte: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, espelho: { h: true } };
  assert.deepStrictEqual(Edicao.pontoNaOriginal(ed, 0, 0), { x: 1, y: 0.5 });
  assert.deepStrictEqual(Edicao.pontoNaOriginal(ed, 1, 1), { x: 0.5, y: 1 });
});

test('apagar fundo apaga só a área ligada de cor parecida', () => {
  // 4x1: branco, branco, preto, branco
  const d = new Uint8ClampedArray([255, 255, 255, 255, 250, 250, 250, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
  const n = Edicao.apagarCor(d, 4, 1, 0, 0, 20);
  assert.strictEqual(n, 2);
  assert.deepStrictEqual([d[3], d[7], d[11], d[15]], [0, 0, 255, 255]);
});

test('filtro e espelho viram CSS', () => {
  assert.strictEqual(Edicao.filtroCss({ cores: { b: 110, c: 100, s: 0 } }), 'brightness(110%) contrast(100%) saturate(0%)');
  assert.strictEqual(Edicao.espelhoCss({ espelho: { h: true } }), 'scale(-1, 1)');
});
