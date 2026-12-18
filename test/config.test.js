const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Config, escolherImpressora } = require('../src/main/config');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-teste-'));
const PADRAO = { impressora: '', qualidade: 'alta', mostrarJanela: false, margem: 3, impressoraQualidade: { normal: '', alta: '', maxima: '' }, impressoras: {}, conhecidas: null };

test('config padrão sem arquivo e em pasta inexistente', () => {
  const d = path.join(tmp(), 'a', 'b');
  assert.deepEqual(new Config(d).obter(), PADRAO);
});

test('config estragada ou com tipos errados volta ao padrão', () => {
  for (const c of ['{', 'null', '[]', '"texto"', '42', '{"impressora":5,"qualidade":"ultra","mostrarJanela":"sim"}']) {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'config.json'), c);
    assert.deepEqual(new Config(d).obter(), PADRAO, c);
  }
});

test('salvar parcial, persistência e limpeza', () => {
  const d = tmp();
  const c = new Config(d);
  assert.deepEqual(c.salvar({ impressora: 'EPSON L1250 Series', mostrarJanela: true, lixo: 1 }), { impressora: 'EPSON L1250 Series', qualidade: 'alta', mostrarJanela: true, margem: 3, impressoraQualidade: { normal: '', alta: '', maxima: '' }, impressoras: {}, conhecidas: null });
  c.salvar({ qualidade: 'maxima' });
  c.salvar(null);
  assert.deepEqual(new Config(d).obter(), { impressora: 'EPSON L1250 Series', qualidade: 'maxima', mostrarJanela: true, margem: 3, impressoraQualidade: { normal: '', alta: '', maxima: '' }, impressoras: {}, conhecidas: null });
  const o = c.obter(); o.impressora = 'x';
  assert.equal(c.obter().impressora, 'EPSON L1250 Series');
});

test('impressoras: apelido, cor, usar e conhecidas são limpos', () => {
  const c = new Config(tmp());
  const v = c.salvar({
    impressoras: { 'EPSON L4150 Series': { apelido: '  Fotos  ', cor: 'l', usar: true }, 'PDF': { usar: false, cor: 'rosa', apelido: 5 }, 'X': null },
    conhecidas: ['EPSON L4150 Series', 3, 'PDF']
  });
  assert.deepEqual(v.impressoras, {
    'EPSON L4150 Series': { apelido: 'Fotos', cor: 'l', usar: true },
    PDF: { apelido: '', cor: '', usar: false },
    X: { apelido: '', cor: '', usar: null }
  });
  assert.deepEqual(v.conhecidas, ['EPSON L4150 Series', 'PDF']);
  assert.equal(c.salvar({ impressoras: { A: { apelido: 'x'.repeat(50) } } }).impressoras.A.apelido.length, 30);
});

test('escolherImpressora: prioridades', () => {
  const lista = [
    { name: 'Microsoft Print to PDF', isDefault: true },
    { name: 'EPSON L1250 Series', displayName: 'EPSON L1250 Series' },
    { name: 'HP' }
  ];
  assert.equal(escolherImpressora('HP', lista), 'HP');
  assert.equal(escolherImpressora('Sumiu', lista), 'EPSON L1250 Series');
  assert.equal(escolherImpressora('', lista), 'EPSON L1250 Series');
  assert.equal(escolherImpressora('', [{ name: 'X' }, { name: 'Y', isDefault: true }]), 'Y');
  assert.equal(escolherImpressora('', [{ name: 'X' }, { name: 'Y' }]), 'X');
  assert.equal(escolherImpressora('', [{ name: 'Fila', displayName: 'Epson l1250 (Cópia 1)' }]), 'Fila');
  assert.equal(escolherImpressora('X', []), '');
  assert.equal(escolherImpressora('X', null), '');
  // nome salvo diferencia maiúsculas (Windows não diferencia)
  assert.equal(escolherImpressora('hp', lista), 'EPSON L1250 Series');
});

test('margem da impressora: só 0, 3 ou 5 mm', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-margem-'));
  const c = new Config(d);
  assert.equal(c.salvar({ margem: 0 }).margem, 0);
  assert.equal(c.salvar({ margem: '5' }).margem, 5);
  assert.equal(c.salvar({ margem: 7 }).margem, 3);
});
