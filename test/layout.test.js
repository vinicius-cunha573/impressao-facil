const test = require('node:test');
const assert = require('node:assert/strict');
const Layout = require('../src/shared/layout');
const L = Layout;

test('normalizar: padrão, NaN, Infinity, strings, limites', () => {
  assert.deepEqual(L.normalizar(), { s: 1, x: 0, y: 0, r: 0 });
  assert.deepEqual(L.normalizar({ s: NaN, x: NaN, y: 'x', r: Infinity }), { s: 1, x: 0, y: 0, r: 0 });
  assert.deepEqual(L.normalizar({ s: 1e9, x: 1e9, y: -1e9, r: 1e9 }).s, 5);
  assert.equal(L.normalizar({ x: 1e9 }).x, 400);
  assert.equal(L.normalizar({ s: -3 }).s, 0.1);
  assert.equal(L.normalizar({ s: '0.5', x: '12.34' }).x, 12.3);
  assert.equal(L.normalizar({ s: 0.12345 }).s, 0.123);
});

test('normalizar: s null/"" deveria usar o padrão 1, não o mínimo', () => {
  assert.equal(L.normalizar({ s: null }).s, 1, 'Number(null)=0 vira 0.1 (foto minúscula)');
  assert.equal(L.normalizar({ s: '' }).s, 1, 'Number("")=0 vira 0.1');
});

test('normalizar: giro fica em (-180, 180]', () => {
  const casos = [[0, 0], [90, 90], [180, 180], [-180, 180], [181, -179], [270, -90], [-90, -90], [-270, 90], [360, 0], [-360, 0], [540, 180], [-540, 180], [725, 5], [-725, -5]];
  for (const [e, s] of casos) assert.ok(L.normalizar({ r: e }).r == s, 'r=' + e + ' -> ' + L.normalizar({ r: e }).r);
  for (const r of [-179.96, 179.96, -1e6, 1e6, 12345.67]) {
    const n = L.normalizar({ r }).r;
    assert.ok(n > -180 && n <= 180, 'r=' + r + ' -> ' + n);
  }
});

test('normalizar é idempotente', () => {
  for (const aj of [{ s: 0.333333, x: 1.25, y: -7.77, r: -179.99 }, { s: 7, r: 359.94 }]) {
    const a = L.normalizar(aj);
    assert.deepEqual(L.normalizar(a), a);
  }
});

test('ehPadrao', () => {
  assert.ok(L.ehPadrao(null));
  assert.ok(L.ehPadrao({ r: 360 }));
  assert.ok(!L.ehPadrao({ x: 0.1 }));
});

test('caixa: centro, escala e deslocamento em mm', () => {
  assert.deepEqual(L.caixa({}), { left: 0, top: 0, w: 210, h: 297, r: 0 });
  const c = L.caixa({ s: 0.5, x: 10, y: -20, r: -30 });
  assert.equal(c.w, 105); assert.equal(c.h, 148.5);
  assert.equal(c.left + c.w / 2, 115); assert.equal(c.top + c.h / 2, 128.5);
  assert.equal(c.r, -30);
  const g = L.caixa({ s: 1e9, x: NaN });
  assert.ok(Number.isFinite(g.left) && g.w === 1050);
});

test('grudarGiro', () => {
  assert.equal(L.grudarGiro(3), 0);
  assert.equal(L.grudarGiro(87), 90);
  assert.equal(L.grudarGiro(-92), -90);
  assert.equal(L.grudarGiro(178.5), 180);
  assert.equal(L.grudarGiro(45), 45);
  assert.equal(L.grudarGiro(85), 85); // exatamente na tolerância não gruda
  assert.equal(L.grudarGiro(10, 15), 0);
  assert.equal(L.grudarGiro(10, 0), 10);
  assert.ok(Object.is(L.grudarGiro(-3), -0) || L.grudarGiro(-3) === 0);
  assert.ok(Number.isNaN(L.grudarGiro(NaN)));
});

test('formas: normalizar, quantos cabem e posições dentro da folha', () => {
  assert.deepEqual(Layout.normalizarForma(null), { tipo: 'folha' });
  assert.deepEqual(Layout.normalizarForma({ tipo: 'xyz' }), { tipo: 'folha' });
  const c = Layout.normalizarForma({ tipo: 'circulo', w: 50, h: 10, qtd: 999 });
  assert.equal(c.h, 50);
  assert.equal(c.qtd, Layout.cabem(50, 50));
  assert.equal(Layout.normalizarForma({ tipo: 'circulo', w: 5000 }).w, Layout.MAXW);
  assert.equal(Layout.normalizarForma({ tipo: 'circulo', w: 1 }).w, Layout.MIN);
  for (const fm of [{ tipo: 'circulo', w: 40, qtd: 20 }, { tipo: 'retangulo', w: 190, h: 90, qtd: 3 }, { tipo: 'coracao', w: 190 }]) {
    const pos = Layout.posicoes(fm);
    assert.equal(pos.length, Layout.normalizarForma(fm).qtd);
    pos.forEach((p) => {
      assert.ok(p.left >= Layout.MARGEM - 0.01 && p.top >= Layout.MARGEM - 0.01);
      assert.ok(p.left + p.w <= 210 - Layout.MARGEM + 0.01 && p.top + p.h <= 297 - Layout.MARGEM + 0.01);
    });
  }
  assert.deepEqual(Layout.posicoes({ tipo: 'folha' }), []);
});

test('formas: a foto cobre o formato inteiro e o texto descreve', () => {
  const r = Layout.fotoNaForma(Layout.BASE, { tipo: 'circulo', w: 100 }, 210 / 297);
  assert.ok(r.w >= 100 - 0.01 && r.h >= 100 - 0.01);
  assert.ok(Math.abs(r.left + r.w / 2 - 50) < 0.01);
  assert.equal(Layout.descreverForma({ tipo: 'circulo', w: 190 }), 'Círculo de 19 cm');
  assert.equal(Layout.descreverForma({ tipo: 'circulo', w: 50, qtd: 6 }), '6 círculos de 5 cm');
  assert.equal(Layout.descreverForma({ tipo: 'retangulo', w: 190, h: 95 }), 'Retângulo de 19 × 9,5 cm');
  assert.equal(Layout.descreverForma({ tipo: 'folha' }), '');
});
