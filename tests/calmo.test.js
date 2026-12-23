const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { carregar } = require('./_navegador');

// teclado do valor (adicionar.js) e agrupamento por dia (movimentos.js)
const ctx = carregar(['nucleo.js', 'adicionar.js', 'movimentos.js']);
const json = (x) => JSON.parse(JSON.stringify(x));
const teclas = (...ts) => { ctx.__t = ts; return vm.runInContext("__t.reduce(function(s, t){ return teclaValor(s, t); }, '')", ctx); };

test('teclaValor: vírgula, duas casas, zeros à esquerda, limite e apagar', () => {
  assert.equal(teclas('2', '4', ',', '9', '0'), '24,90');
  assert.equal(teclas('2', '4', ',', '9', '0', '5'), '24,90');
  assert.equal(teclas(',', '5'), '0,5');
  assert.equal(teclas('1', ',', ',', '5'), '1,5');
  assert.equal(teclas('0', '0', '7'), '7');
  assert.equal(teclas('1', '2', 'apagar', 'apagar', 'apagar'), '');
  assert.equal(teclas(...'1234567890'.split('')), '123456789');
});

test('gruposPorDia: junta por data pela ordem recebida, com o total arredondado', () => {
  ctx.__i = [{ id: 1, data: '2026-12-22', valor: 0.1 }, { id: 2, data: '2026-12-22', valor: 0.2 }, { id: 3, data: '', valor: 5 }, { id: 4, data: '2026-12-22', valor: 1 }];
  const g = json(vm.runInContext('gruposPorDia(__i)', ctx));
  assert.deepEqual(g.map((x) => [x.data, x.itens.length, x.total]), [['2026-12-22', 3, 1.3], ['', 1, 5]]);
});

test('nomeDoDia: hoje, dia da semana e datas em falta', () => {
  const n = (d) => { ctx.__d = d; return vm.runInContext('nomeDoDia(__d)', ctx); };
  assert.equal(n(vm.runInContext('hojeISO()', ctx)), 'Hoje');
  assert.equal(n('2020-12-22'), 'Terça, 22/12');
  assert.equal(n(''), 'Sem data');
  assert.equal(n('lixo'), 'Sem data');
});
