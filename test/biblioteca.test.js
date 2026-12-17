const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Biblioteca, ErroUsuario } = require('../src/main/biblioteca');
const Layout = require('../src/shared/layout');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'bib-teste-')); }
function novaBib() { const d = tmp(); return { d, b: new Biblioteca(path.join(d, 'biblioteca')) }; }
function arquivo(dir, nome, conteudo = 'x') { fs.mkdirSync(path.dirname(path.join(dir, nome)), { recursive: true }); fs.writeFileSync(path.join(dir, nome), conteudo); return path.join(dir, nome); }

test('pastas: criar, renomear, excluir e persistir', async () => {
  const { d, b } = novaBib();
  const p = b.criarPasta('  Fotos   de  Natal ');
  assert.equal(p.nome, 'Fotos de Natal');
  b.renomearPasta(p.id, 'Natal 2026');
  const b2 = new Biblioteca(path.join(d, 'biblioteca'));
  assert.equal(b2.listar().pastas[0].nome, 'Natal 2026');
  b2.excluirPasta(p.id);
  assert.equal(new Biblioteca(path.join(d, 'biblioteca')).listar().pastas.length, 0);
});

test('pastas: nome vazio, só espaços, null, muito longo', async () => {
  const { b } = novaBib();
  for (const n of ['', '   ', null, undefined, '\t\n']) assert.throws(() => b.criarPasta(n), ErroUsuario);
  assert.throws(() => b.criarPasta('a'.repeat(61)), ErroUsuario);
  assert.equal(b.criarPasta('a'.repeat(60)).nome.length, 60);
});

test('pastas: duplicado ignora maiúsculas, acentos em caixa e espaços', async () => {
  const { b } = novaBib();
  const p = b.criarPasta('Árvore de Natal');
  assert.throws(() => b.criarPasta('ÁRVORE DE NATAL'), ErroUsuario);
  assert.throws(() => b.criarPasta(' árvore  de natal '), ErroUsuario);
  // renomear para o mesmo nome (outra caixa) é permitido
  assert.equal(b.renomearPasta(p.id, 'árvore de natal').nome, 'árvore de natal');
  const q = b.criarPasta('Outra');
  assert.throws(() => b.renomearPasta(q.id, 'Árvore de Natal'), ErroUsuario);
});

test('pastas: nome NFC vs NFD é tratado como o mesmo (macOS/zip)', async () => {
  const { b } = novaBib();
  b.criarPasta('José'.normalize('NFC'));
  assert.throws(() => b.criarPasta('José'.normalize('NFD')), ErroUsuario, 'aceitou duplicado com acento decomposto');
});

test('pastas: id inexistente', async () => {
  const { b } = novaBib();
  assert.throws(() => b.renomearPasta('nao-existe', 'x'), ErroUsuario);
  assert.throws(() => b.excluirPasta('nao-existe'), ErroUsuario);
  await assert.rejects(() => b.importar('nao-existe', []), ErroUsuario);
});

test('importar: arquivos, pastas aninhadas, não-fotos, ausentes, nomes do Windows', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'origem');
  arquivo(src, 'Ação de Graças 01.JPG');
  arquivo(src, 'sub/Presépio da vovó.png');
  arquivo(src, 'sub/sub2/foto.webp');
  arquivo(src, 'sub/leia-me.txt');
  arquivo(src, 'Thumbs.db');
  arquivo(src, 'desktop.ini');
  arquivo(src, '.DS_Store');
  arquivo(src, 'sem-extensao');
  const p = b.criarPasta('P');
  const r = await b.importar(p.id, [src, path.join(d, 'nao-existe.jpg')]);
  assert.equal(r.adicionadas.length, 3);
  const nomesIg = r.ignoradas.map((x) => x.arquivo).sort();
  assert.deepEqual(nomesIg, ['leia-me.txt', 'nao-existe.jpg', 'sem-extensao'].sort());
  const fotos = b.listar().fotos;
  assert.ok(fotos.some((f) => f.nome === 'Ação de Graças 01'));
  for (const f of fotos) {
    const c = b.caminhoFoto(f.id);
    assert.ok(fs.existsSync(c));
    assert.match(path.basename(c), /^[0-9a-f-]{36}\.(jpg|png|webp)$/);
    assert.deepEqual(f.ajuste, Layout.normalizar(Layout.BASE));
  }
  assert.equal(b.listar().pastas[0].total, 3);
});

test('importar: lista vazia/null não grava e não falha', async () => {
  const { b } = novaBib();
  const p = b.criarPasta('P');
  assert.deepEqual(await b.importar(p.id, null), { adicionadas: [], ignoradas: [], repetidas: [] });
  assert.deepEqual(await b.importar(p.id, []), { adicionadas: [], ignoradas: [], repetidas: [] });
});

test('importar: pastas fundas (até 8 níveis) entram; mais fundo é avisado', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'o');
  arquivo(src, 'a/b/c/d/e/f/funda.jpg');
  arquivo(src, 'a/b/c/d/e/f/g/h/i/j/muito.jpg');
  const p = b.criarPasta('P');
  const r = await b.importar(p.id, [src]);
  assert.equal(r.adicionadas.length, 1);
  assert.equal(r.ignoradas.length, 1);
});

test('importar: a mesma foto duas vezes na mesma pasta não duplica', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'o');
  arquivo(src, 'Natal 01.jpg');
  const p = b.criarPasta('P');
  await b.importar(p.id, [path.join(src, 'Natal 01.jpg')]);
  const r = await b.importar(p.id, [path.join(src, 'Natal 01.jpg')]);
  assert.equal(r.adicionadas.length, 0);
  assert.deepEqual(r.repetidas, ['Natal 01.jpg']);
  const q = b.criarPasta('Q');
  assert.equal((await b.importar(q.id, [path.join(src, 'Natal 01.jpg')])).adicionadas.length, 1);
});

test('mover fotos para outra pasta guarda o ajuste', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'o');
  arquivo(src, 'a.jpg');
  const p = b.criarPasta('P');
  const q = b.criarPasta('Q');
  const [id] = (await b.importar(p.id, [path.join(src, 'a.jpg')])).adicionadas;
  b.salvarAjuste(id, { s: 0.9, x: 3, y: 0, r: 0 });
  assert.equal(b.moverFotos([id], q.id), 1);
  const f = b.listar().fotos.find((x) => x.id === id);
  assert.equal(f.pastaId, q.id);
  assert.equal(f.ajuste.x, 3);
});

test('dados.json estragado volta da cópia .bak', async () => {
  const { d, b } = novaBib();
  b.criarPasta('Primeira');
  b.criarPasta('Segunda');
  fs.writeFileSync(path.join(d, 'biblioteca', 'dados.json'), '{quebrado');
  const b2 = new Biblioteca(path.join(d, 'biblioteca'));
  assert.deepEqual(b2.listar().pastas.map((x) => x.nome), ['Primeira']);
});

test('importar: ordem natural (foto2 antes de foto10)', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'o');
  ['foto10.jpg', 'foto2.jpg', 'foto1.jpg'].forEach((n) => arquivo(src, n));
  const p = b.criarPasta('P');
  await b.importar(p.id, [src]);
  const ord = b.listar().fotos.sort((a, c) => a.adicionada - c.adicionada).map((f) => f.nome);
  assert.deepEqual(ord, ['foto1', 'foto2', 'foto10']);
});

test('removerFotos apaga arquivo e registro; excluirPasta apaga só as fotos dela', async () => {
  const { d, b } = novaBib();
  const src = path.join(d, 'o');
  arquivo(src, 'a.jpg'); arquivo(src, 'b.jpg');
  const p = b.criarPasta('P'); const q = b.criarPasta('Q');
  const [a, bb] = (await b.importar(p.id, [path.join(src, 'a.jpg'), path.join(src, 'b.jpg')])).adicionadas;
  const [c] = (await b.importar(q.id, [path.join(src, 'a.jpg')])).adicionadas;
  const ca = b.caminhoFoto(a);
  b.removerFotos([a, 'inexistente']);
  assert.ok(!fs.existsSync(ca));
  assert.equal(b.foto(a), null);
  assert.ok(b.foto(bb));
  b.excluirPasta(p.id);
  assert.equal(b.foto(bb), null);
  assert.ok(b.foto(c) && fs.existsSync(b.caminhoFoto(c)));
  // arquivo original nunca é tocado
  assert.ok(fs.existsSync(path.join(src, 'a.jpg')));
  b.removerFotos(null); b.removerFotos([]);
});

test('removerFotos com argumento não-array vindo do IPC', async () => {
  const { b } = novaBib();
  assert.doesNotThrow(() => b.removerFotos('abc'));
  assert.throws(() => b.removerFotos(123)); // TypeError vira "Algo deu errado"
});

test('dados.json estragado: guarda cópia e começa vazio', async () => {
  const d = tmp(); const dir = path.join(d, 'biblioteca');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'dados.json'), '{"pastas": [ {"id":');
  const b = new Biblioteca(dir);
  assert.deepEqual(b.listar(), { pastas: [], fotos: [] });
  const copias = fs.readdirSync(dir).filter((n) => n.startsWith('dados-estragado-'));
  assert.equal(copias.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, copias[0]), 'utf8'), '{"pastas": [ {"id":');
});

test('dados.json com forma errada (null, array, sem fotos) também é recuperado', async () => {
  for (const conteudo of ['null', '[]', '{"pastas":[]}', '""', '']) {
    const d = tmp(); const dir = path.join(d, 'biblioteca');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'dados.json'), conteudo);
    const b = new Biblioteca(dir);
    assert.deepEqual(b.listar(), { pastas: [], fotos: [] }, conteudo);
  }
});

test('salvar é atômico (não deixa .tmp)', async () => {
  const { d, b } = novaBib();
  b.criarPasta('x');
  const dir = path.join(d, 'biblioteca');
  assert.ok(!fs.existsSync(path.join(dir, 'dados.json.tmp')));
  JSON.parse(fs.readFileSync(path.join(dir, 'dados.json'), 'utf8'));
});

test('salvarAjuste normaliza valores ruins', async () => {
  const { d, b } = novaBib();
  arquivo(d, 'a.jpg');
  const p = b.criarPasta('P');
  const [id] = (await b.importar(p.id, [path.join(d, 'a.jpg')])).adicionadas;
  assert.deepEqual(b.salvarAjuste(id, { s: 'abc', x: Infinity, y: -1e9, r: 450 }), { s: 1, x: 0, y: -400, r: 90 });
  assert.deepEqual(b.salvarAjuste(id, null), { s: 1, x: 0, y: 0, r: 0 });
  assert.deepEqual(b.salvarAjuste(id, { s: 99, extra: 'x', __proto__: { s: 3 } }), { s: 5, x: 0, y: 0, r: 0 });
  assert.throws(() => b.salvarAjuste('nao', {}), ErroUsuario);
});

test('caminhoFoto: ids desconhecidos e arquivo adulterado com ../ são recusados', async () => {
  const { d, b } = novaBib();
  assert.equal(b.caminhoFoto('../../etc/passwd'), null);
  assert.equal(b.caminhoFoto(''), null);
  assert.equal(b.caminhoFoto(undefined), null);
  b.dados.fotos.push({ id: 'mal', pastaId: 'x', nome: 'm', arquivo: '../dados.json' });
  b.dados.fotos.push({ id: 'abs', pastaId: 'x', nome: 'm', arquivo: '/etc/passwd' });
  b.dados.fotos.push({ id: 'vazio', pastaId: 'x', nome: 'm', arquivo: '' });
  assert.equal(b.caminhoFoto('mal'), null);
  assert.ok(b.caminhoFoto('abs') === null || b.caminhoFoto('abs').startsWith(b.fotosDir + path.sep));
  assert.equal(b.caminhoFoto('vazio'), null);
});

test('foto:// usa hostname: ids gerados são minúsculos (URL padrão baixa a caixa)', async () => {
  const { d, b } = novaBib();
  arquivo(d, 'a.jpg');
  const p = b.criarPasta('P');
  const [id] = (await b.importar(p.id, [path.join(d, 'a.jpg')])).adicionadas;
  assert.equal(new URL('foto://' + encodeURIComponent(id) + '/').hostname, id);
});

test('importar: arquivos convertidos (Corel, PDF de várias páginas) e erro de conversão', async () => {
  const d = tmp();
  const chamados = [];
  const converter = async (caminho, ext) => {
    chamados.push(ext);
    if (path.basename(caminho).startsWith('ruim')) throw new ErroUsuario('o CorelDRAW não conseguiu abrir este arquivo');
    const n = ext === '.pdf' ? 3 : 1;
    return Array.from({ length: n }, (_, i) => ({ buffer: Buffer.from('png' + i), ext: '.png' }));
  };
  const b = new Biblioteca(path.join(d, 'biblioteca'), { converter, convertiveis: ['.cdr', '.pdf'] });
  const p = b.criarPasta('Corel');
  const origem = path.join(d, 'origem');
  arquivo(origem, 'bolo.cdr', 'cdr');
  arquivo(origem, 'cardapio.pdf', 'pdf');
  arquivo(origem, 'ruim.cdr', 'xx');
  arquivo(origem, 'planilha.xlsx', 'xx');
  const r = await b.importar(p.id, [origem]);
  assert.equal(r.adicionadas.length, 4);
  assert.deepEqual(r.ignoradas.map((x) => x.arquivo).sort(), ['planilha.xlsx', 'ruim.cdr']);
  assert.match(r.ignoradas.find((x) => x.arquivo === 'ruim.cdr').motivo, /CorelDRAW/);
  const nomes = b.listar().fotos.map((f) => f.nome);
  assert.ok(nomes.includes('bolo'));
  assert.ok(nomes.includes('cardapio (página 2)'));
  b.listar().fotos.forEach((f) => assert.ok(fs.existsSync(b.caminhoFoto(f.id))));
  // Importar de novo não duplica.
  const r2 = await b.importar(p.id, [path.join(origem, 'bolo.cdr'), path.join(origem, 'cardapio.pdf')]);
  assert.equal(r2.adicionadas.length, 0);
  assert.equal(r2.repetidas.length, 2);
});

test('importar: sem conversor, arquivo do Corel fica de fora com aviso', async () => {
  const { d, b } = novaBib();
  const p = b.criarPasta('X');
  const r = await b.importar(p.id, [arquivo(d, 'a.cdr')]);
  assert.equal(r.adicionadas.length, 0);
  assert.equal(r.ignoradas.length, 1);
});
