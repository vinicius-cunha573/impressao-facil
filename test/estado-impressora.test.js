const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretar, consultar } = require('../src/main/estado-impressora');
const ok = (o) => Object.assign({ achou: true, trabalhos: [], status: 3, erro: 2, offline: false }, o);
const est = (o) => interpretar(ok(o)).estado;

test('impressora não encontrada / saída inválida', () => {
  assert.equal(interpretar(null).estado, 'desconhecido');
  assert.equal(interpretar({}).estado, 'desconhecido');
  assert.equal(interpretar({ achou: false, trabalhos: ['Printing'] }).estado, 'desconhecido');
});

test('fila vazia: [], null, ausente', () => {
  assert.deepEqual(interpretar(ok({ trabalhos: [] })), { estado: 'livre', temTrabalho: false, mensagem: '', trabalhoComErro: false, detalhe: 'status=3 erro=2 offline=false trabalhos=[]' });
  assert.equal(est({ trabalhos: null }), 'livre');
  assert.equal(est({ trabalhos: undefined }), 'livre');
});

test('JobStatus comuns (string única ou array)', () => {
  for (const s of ['Printing', 'Spooling', 'Spooling, Printing', 'Normal', '', 'Printing, Retained', 'RenderingLocally']) {
    assert.equal(est({ trabalhos: s }), 'imprimindo', s);
    assert.equal(est({ trabalhos: [s] }), 'imprimindo', s);
  }
  assert.equal(interpretar(ok({ trabalhos: 'Printing' })).temTrabalho, true);
});

test('sem papel', () => {
  for (const s of ['Error, PaperOut', 'PaperOut', 'Error, Printing, PaperOut', 'paperout']) assert.equal(est({ trabalhos: [s] }), 'sem-papel', s);
  assert.equal(est({ trabalhos: ['Printing', 'Error, PaperOut'] }), 'sem-papel');
  assert.equal(est({ erro: 4 }), 'sem-papel');
  assert.equal(est({ erro: 4, offline: true }), 'sem-papel');
});

test('desligada / offline', () => {
  assert.equal(est({ offline: true }), 'desligada');
  assert.equal(est({ status: 7 }), 'desligada');
  assert.equal(est({ erro: 9 }), 'desligada');
  assert.equal(est({ trabalhos: ['Offline, Spooling'] }), 'desligada');
});

test('erro / atenção / pausa', () => {
  for (const s of ['Error', 'Error, Printing', 'UserIntervention', 'Blocked', 'Error, Deleting']) assert.equal(est({ trabalhos: [s] }), 'erro', s);
  for (const e of [6, 7, 8, 10, 11]) assert.equal(est({ erro: e }), 'erro', 'erro=' + e);
  assert.equal(est({ trabalhos: ['Paused'] }), 'erro');
  assert.match(interpretar(ok({ trabalhos: ['Paused'] })).mensagem, /pausada/);
});

test('DetectedErrorState inofensivos', () => {
  for (const e of [0, 1, 2, 3, 5, undefined, null, 99]) assert.equal(est({ erro: e }), 'livre', 'erro=' + e);
});

test('trabalhos já impressos/retidos/apagando não deveriam prender a fila', () => {
  for (const s of ['Printed', 'Printed, Retained', 'Complete', 'Deleted', 'Retained, Complete']) {
    assert.equal(interpretar(ok({ trabalhos: [s] })).temTrabalho, false, s + ' conta como trabalho pendente');
  }
});

test('array PS 5.1 embrulhado {value:[],Count:0} não deveria virar trabalho', () => {
  assert.equal(interpretar(ok({ trabalhos: { value: [], Count: 0 } })).temTrabalho, false);
});

test('JobStatus numérico (bits do MSFT_PrintJob) também é entendido', () => {
  // 64 = PaperOut | 2 = Error
  assert.equal(est({ trabalhos: ['66'] }), 'sem-papel');
  assert.equal(est({ trabalhos: ['16'] }), 'imprimindo');
  assert.equal(est({ trabalhos: ['128'] }), 'livre');
});

test('consultar fora do Windows', async () => {
  if (process.platform === 'win32') return;
  assert.deepEqual(await consultar('EPSON'), { estado: 'livre', temTrabalho: false, mensagem: '', suportado: false });
  assert.equal((await consultar('')).suportado, false);
});

test('folha parada com problema na fila é marcada (para mandar de novo ao continuar)', () => {
  assert.equal(interpretar(ok({ trabalhos: ['PaperOut'] })).trabalhoComErro, true);
  assert.equal(interpretar(ok({ trabalhos: ['Error, Printing'] })).trabalhoComErro, true);
  assert.equal(interpretar(ok({ trabalhos: ['Printing'], erro: 4 })).trabalhoComErro, false);
});
