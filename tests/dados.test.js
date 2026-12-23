const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { carregar } = require('./_navegador');

// nucleo.js + sincronizacao.js: as funções partilham o âmbito global, por isso corro expressões no contexto
const ctx = carregar(['nucleo.js', 'sincronizacao.js']);
const correr = (codigo) => vm.runInContext(codigo, ctx);
const fundir = (b, l, r) => { ctx.__a = [b, l, r]; return json(correr('fundir(__a[0], __a[1], __a[2])')); };
const normalizar = (d) => { ctx.__d = d; return json(correr('normalizar(__d)')); };
const json = (x) => JSON.parse(JSON.stringify(x));

test('normalizar: dados vazios ficam com a estrutura completa', () => {
  const d = normalizar(null);
  assert.deepEqual(Object.keys(d).sort(), ['casalOpcional', 'claudia', 'investimentos', 'lojas', 'orcamentos', 'tiago']);
  assert.deepEqual(d.investimentos.casal, { ativos: [], retirados: [] });
});

test('normalizar: investimentos no formato antigo (lista de ativos) passam para o Tiago', () => {
  const d = normalizar({ investimentos: { ativos: [{ id: 'a1', nome: 'ETF', valor: 100 }], retirados: [] } });
  assert.equal(d.investimentos.tiago.ativos[0].nome, 'ETF');
  assert.deepEqual(d.investimentos.claudia, { ativos: [], retirados: [] });
});

test('normalizar: campos em falta nos itens recebem valores por omissão e nada é perdido', () => {
  const d = normalizar({
    tiago: { '2026-10': { salario: 1500, fixo: [{ id: 'f1', nome: 'Renda', valor: 500 }], opcional: [] } },
    investimentos: { tiago: { ativos: [{ id: 'a1', nome: 'X', valor: 10 }], retirados: [{ id: 'r1', nome: 'Y' }] } }
  });
  const m = d.tiago['2026-10'];
  assert.equal(m.salario, 1500);
  assert.equal(m.fixo[0].categoria, 'outros');
  assert.equal(m.fixo[0].data, '');
  assert.deepEqual(m.poupanca, []);
  assert.deepEqual(m.investido, []);
  assert.equal(d.investimentos.tiago.ativos[0].ticker, '');
  assert.equal(d.investimentos.tiago.retirados[0].dataInvestido, '');
});

test('normalizar: não altera categoria nem data já existentes e é idempotente', () => {
  const original = { tiago: { '2026-10': { salario: 1, fixo: [{ id: 'f', nome: 'a', valor: 1, categoria: 'comida', data: '2026-10-05' }], opcional: [], poupanca: [], investido: [] } } };
  const uma = normalizar(json(original));
  assert.equal(uma.tiago['2026-10'].fixo[0].categoria, 'comida');
  assert.equal(uma.tiago['2026-10'].fixo[0].data, '2026-10-05');
  assert.deepEqual(normalizar(json(uma)), uma);
});

test('fundir: alteração só aqui mantém-se; alteração só no servidor mantém-se', () => {
  const base = { n: 1, t: 'a' };
  assert.deepEqual(fundir(base, { n: 2, t: 'a' }, base), { n: 2, t: 'a' });
  assert.deepEqual(fundir(base, base, { n: 1, t: 'b' }), { n: 1, t: 'b' });
});

test('fundir: alterações em campos diferentes juntam-se', () => {
  const base = { a: 1, b: 1 };
  assert.deepEqual(fundir(base, { a: 2, b: 1 }, { a: 1, b: 3 }), { a: 2, b: 3 });
});

test('fundir: itens novos de cada lado são todos conservados (listas com id)', () => {
  const base = [{ id: 'x', valor: 1 }];
  const aqui = [{ id: 'x', valor: 1 }, { id: 'novoAqui', valor: 5 }];
  const servidor = [{ id: 'x', valor: 1 }, { id: 'novoLa', valor: 7 }];
  const ids = fundir(base, aqui, servidor).map((i) => i.id).sort();
  assert.deepEqual(ids, ['novoAqui', 'novoLa', 'x']);
});

test('fundir: apagado aqui e não editado no servidor fica apagado', () => {
  const base = [{ id: 'x', valor: 1 }, { id: 'y', valor: 2 }];
  const r = fundir(base, [{ id: 'y', valor: 2 }], base);
  assert.deepEqual(r.map((i) => i.id), ['y']);
});

test('fundir: apagado aqui mas editado no servidor não perde a edição', () => {
  const base = [{ id: 'x', valor: 1 }];
  assert.deepEqual(fundir(base, [], [{ id: 'x', valor: 99 }]), [{ id: 'x', valor: 99 }]);
});

test('fundir: o mesmo item editado nos dois lados em campos diferentes junta as duas edições', () => {
  const base = [{ id: 'x', nome: 'a', valor: 1 }];
  const r = fundir(base, [{ id: 'x', nome: 'b', valor: 1 }], [{ id: 'x', nome: 'a', valor: 9 }]);
  assert.deepEqual(r, [{ id: 'x', nome: 'b', valor: 9 }]);
});

test('fundir: não altera as entradas (devolve cópias)', () => {
  const l = { a: [{ id: '1', v: 1 }] }, r = { a: [{ id: '2', v: 2 }] }, b = { a: [] };
  const copiaL = json(l), copiaR = json(r);
  fundir(b, l, r);
  assert.deepEqual(l, copiaL);
  assert.deepEqual(r, copiaR);
});

test('somaLista, esc e chave', () => {
  ctx.__l = [{ valor: 1.5 }, { valor: '2' }, { valor: 'abc' }, {}];
  assert.equal(correr('somaLista(__l)'), 3.5);
  ctx.__s = '<b onclick="x()">&\'';
  assert.equal(correr('esc(__s)'), '&lt;b onclick=&quot;x()&quot;&gt;&amp;&#39;');
  assert.equal(correr('esc(null)'), '');
  assert.equal(correr('chave(2026, 0)'), '2026-01');
});

test('receitas: registar soma ao salário e guarda o registo; apagar desconta e tira da lista', () => {
  const r = json(correr(`(function(){
    var m = { salario: 1000, fixo: [], opcional: [], poupanca: [], investido: [] };
    var a = registarReceita(m, 150.5, 'Venda', '2026-12-05');
    registarReceita(m, 20, '', '2026-12-06');
    var depois = { salario: m.salario, n: m.receitas.length, nomes: m.receitas.map(function(x){ return x.nome; }), valor: a.valor, data: a.data };
    var ok = apagarReceita(m, a.id), falha = apagarReceita(m, 'nao-existe');
    return { depois: depois, ok: ok, falha: falha, salario: m.salario, n: m.receitas.length };
  })()`));
  assert.deepEqual(r.depois, { salario: 1170.5, n: 2, nomes: ['Venda', 'Receita'], valor: 150.5, data: '2026-12-05' });
  assert.equal(r.ok, true);
  assert.equal(r.falha, false);
  assert.equal(r.salario, 1020);
  assert.equal(r.n, 1);
});

test('receitas: mês antigo sem o campo funciona e o salário nunca fica negativo', () => {
  const r = json(correr(`(function(){
    var m = { salario: 0, fixo: [], opcional: [], poupanca: [], investido: [] };
    var nada = apagarReceita(m, 'x');
    var a = registarReceita(m, 50, 'Extra', '');
    m.salario = 10;   // salário mudado à mão depois da receita
    apagarReceita(m, a.id);
    return { nada: nada, salario: m.salario };
  })()`));
  assert.equal(r.nada, false);
  assert.equal(r.salario, 0);
});

test('receitas antigas: cada subida do salário entre cópias é candidata; registadas e já recuperadas não contam', () => {
  const pontos = [
    { quando: '2026-12-01T10:00:00Z', salarios: { tiago: {} } },                                    // mês ainda não existia
    { quando: '2026-12-02T10:00:00Z', salarios: { tiago: { '2026-12': { s: 1200, r: 0 } } } },      // salário escrito
    { quando: '2026-12-03T10:00:00Z', salarios: { tiago: { '2026-12': { s: 1500, r: 0 } } } },      // +300 sem registo
    { quando: '2026-12-04T10:00:00Z', salarios: { tiago: { '2026-12': { s: 1450, r: 0 } } } },      // descida: ignorada
    { quando: 'agora', salarios: { tiago: { '2026-12': { s: 1530, r: 80 } } } }                     // +80 já registada pelo botão
  ];
  ctx.__p = pontos;
  const r = json(correr(`receitasNasCopias(__p, 'tiago', '2026-12', [])`));
  assert.deepEqual(r.map((x) => x.valor), [1200, 300]);
  assert.equal(r[1].chave, '2026-12-02T10:00:00Z|2026-12-03T10:00:00Z');
  const depois = json(correr(`(function(){
    var m = { salario: 1530, receitas: [{ id: 'a', nome: 'x', valor: 80, data: '' }] };
    var achadas = receitasNasCopias(__p, 'tiago', '2026-12', m.receitas);
    recuperarReceita(m, achadas[1].valor, '2026-12-02', achadas[1].chave);
    var resto = receitasNasCopias(__p, 'tiago', '2026-12', m.receitas).map(function(x){ return x.valor; });
    var id = m.receitas[1].id;
    apagarReceita(m, id);   // tirar o registo de uma recuperada não mexe no salário
    return { resto: resto, salario: m.salario, n: m.receitas.length };
  })()`));
  assert.deepEqual(depois, { resto: [1200], salario: 1530, n: 1 });
  assert.deepEqual(json(correr(`receitasNasCopias(__p, 'claudia', '2026-12', [])`)), []);
});

// ---------- mês esvaziado de um lado ----------
const item = (id, valor) => ({ id, nome: id, valor, categoria: 'outros', data: '' });
const mesCom = (o) => Object.assign({ salario: 0, fixo: [], opcional: [], poupanca: [], investido: [] }, o);

test('fundir: apagar o último item do mês não leva o que o outro aparelho acrescentou', () => {
  const casal = (...ids) => ({ casalOpcional: { '2026-12': { opcional: ids.map((i) => item(i, 1)), poupanca: [], investido: [] } } });
  const vazio = { casalOpcional: {} };
  const ids = (r) => r.casalOpcional['2026-12'].opcional.map((i) => i.id);
  assert.deepEqual(ids(fundir(casal('A'), vazio, casal('A', 'B'))), ['B']);
  // ao contrário: esvaziado no servidor, acrescentado aqui (o A apagado não volta)
  assert.deepEqual(ids(fundir(casal('A'), casal('A', 'B'), vazio)), ['B']);
  // sem novidades do outro lado, continua apagado
  assert.deepEqual(fundir(casal('A'), vazio, casal('A')), vazio);
});

test('fundir: mês pessoal esvaziado mantém a estrutura completa', () => {
  const k = '2026-12';
  const r = fundir({ [k]: mesCom({ fixo: [item('A', 5)] }) }, {}, { [k]: mesCom({ fixo: [item('A', 5)], opcional: [item('B', 7)] }) });
  assert.deepEqual(r[k], mesCom({ opcional: [item('B', 7)] }));
});

// ---------- salário com receitas nos dois aparelhos ----------
test('fundir: receitas lançadas em dois aparelhos ao mesmo tempo contam as duas no salário', () => {
  const rec = (id, valor) => ({ id, nome: id, valor, data: '' });
  const b = mesCom({ salario: 1000 });
  const l = mesCom({ salario: 1100, receitas: [rec('r1', 100)] });
  const r = mesCom({ salario: 1050, receitas: [rec('r2', 50)] });
  assert.equal(fundir(b, l, r).salario, 1150);
  assert.equal(fundir(b, r, l).salario, 1150);
  // salário corrigido à mão aqui e receita no outro
  assert.equal(fundir(b, mesCom({ salario: 1200 }), r).salario, 1250);
  // receita apagada aqui e outra lançada lá
  const b2 = mesCom({ salario: 1100, receitas: [rec('r1', 100)] });
  assert.equal(fundir(b2, mesCom({ salario: 1000, receitas: [] }), mesCom({ salario: 1150, receitas: [rec('r1', 100), rec('r2', 50)] })).salario, 1050);
  // recuperadas das cópias já estavam no salário: não somam outra vez
  const velha = Object.assign(rec('v', 30), { recuperada: 'x|y' });
  assert.equal(fundir(b, mesCom({ salario: 1000, receitas: [velha] }), r).salario, 1050);
  // mês novo nos dois lados
  assert.equal(fundir(undefined, l, r).salario, 1150);
});

test('tirarItem e reporItem: anular repõe no mesmo sítio e nunca duplica', () => {
  const r = json(correr(`(function(){
    var m = { fixo: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
    var t = tirarItem(m, 'fixo', 'b'), depois = m.fixo.map(function(i){ return i.id; });
    reporItem(m, 'fixo', t); reporItem(m, 'fixo', t);
    var outro = {}; reporItem(outro, 'fixo', t);
    return [depois, m.fixo.map(function(i){ return i.id; }), outro.fixo.length, tirarItem(m, 'fixo', 'zzz')];
  })()`));
  assert.deepEqual(r, [['a', 'c'], ['a', 'b', 'c'], 1, null]);
});
