'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/dados.js');
const A = require('../js/arquivos.js');

const HOJE = '2026-12-03';
function banco() {
  const db = D.novoBanco();
  db.contas.push({ id: 'cc', nome: 'Corrente', tipo: 'corrente', inicial: 100000, cor: '#000000', somar: true, arquivada: false });
  db.cartoes.push({ id: 'k', nome: 'Cartão', limite: 500000, fecha: 3, vence: 10, conta: 'cc', cor: '#000000', arquivado: false });
  return db;
}
const desp = x => ({ tipo: 'despesa', valor: 1000, data: HOJE, desc: 'x', categoria: 'mercado', conta: 'cc', ...x });
const compra = x => ({ tipo: 'cartao', valor: 1000, data: HOJE, desc: 'c', categoria: 'mercado', cartao: 'k', ...x });

test('datas: soma de meses e fim de mês', () => {
  assert.equal(D.somaMes('2026-12', 1), '2027-01');
  assert.equal(D.somaMes('2026-01', -1), '2025-12');
  assert.equal(D.dataNoMes('2027-02', 31), '2027-02-28');
});

test('fatura: compra no dia do fechamento vai para a próxima', () => {
  const c = { fecha: 3, vence: 10 };
  assert.equal(D.faturaDe(c, '2026-12-02'), '2026-12');
  assert.equal(D.faturaDe(c, '2026-12-03'), '2027-01');
  assert.equal(D.faturaDe({ fecha: 25, vence: 5 }, '2026-12-10'), '2027-01');
  assert.equal(D.fechamentoDaFatura({ fecha: 25, vence: 5 }, '2027-01'), '2026-12-25');
});

test('saldo só conta o que está pago', () => {
  const db = banco();
  D.lancar(db, desp({ pago: true }));
  D.lancar(db, desp({ valor: 5000 }));
  assert.equal(D.saldo(db, 'cc'), 99000);
  assert.equal(D.saldoPrevisto(db, '2026-12', HOJE), 94000);
});

test('transferência move entre contas e não é receita nem despesa', () => {
  const db = banco();
  D.lancar(db, { tipo: 'transferencia', valor: 3000, data: HOJE, desc: 't', conta: 'cc', destino: 'carteira', pago: true });
  assert.equal(D.saldo(db, 'cc'), 97000);
  assert.equal(D.saldo(db, 'carteira'), 3000);
  assert.deepEqual(D.resumoMes(db, '2026-12'), { receitas: 0, despesas: 0, receitasPend: 0, despesasPend: 0, sobra: 0 });
  assert.throws(() => D.lancar(db, { tipo: 'transferencia', valor: 1, data: HOJE, conta: 'cc', destino: 'cc' }));
});

test('parcelas somam o total exato e seguem faturas consecutivas', () => {
  const db = banco();
  const ls = D.lancar(db, compra({ valor: 10000, repetir: 'parcelada', parcelas: 3, data: '2026-12-01' }));
  assert.deepEqual(ls.map(l => l.valor), [3334, 3333, 3333]);
  assert.deepEqual(ls.map(l => l.fatura), ['2026-12', '2027-01', '2027-02']);
  assert.equal(D.limiteUsado(db, 'k', HOJE), 10000);
  assert.equal(D.anteciparParcelas(db, ls[0].id, '2026-12'), 2);
  assert.equal(D.fatura(db, 'k', '2026-12', HOJE).total, 10000);
});

test('fixa: gera ocorrências, não recria excluídas e respeita fim', () => {
  const db = banco();
  const ls = D.lancar(db, desp({ repetir: 'fixa', data: '2026-12-31', pago: true }), HOJE);
  assert.equal(ls.length, 13);
  assert.equal(ls[2].data, '2027-02-28');
  assert.equal(ls[3].data, '2027-03-31');
  assert.deepEqual([ls[0].pago, ls[1].pago], [true, false]);
  D.excluir(db, ls[1].id, 'esta');
  assert.equal(D.gerarFixas(db, '2027-12'), 0);
  D.excluir(db, ls[4].id, 'futuras');
  D.gerarFixas(db, '2030-01');
  assert.equal(db.lancs.length, 3);
});

test('fixa: editar esta e futuras muda valor e dia', () => {
  const db = banco();
  const ls = D.lancar(db, desp({ repetir: 'fixa', data: '2026-12-10' }), HOJE);
  D.editar(db, ls[2].id, { valor: 2000, data: '2027-02-15' }, 'futuras');
  assert.deepEqual([ls[1].valor, ls[2].valor, ls[3].valor], [1000, 2000, 2000]);
  assert.equal(ls[3].data, '2027-03-15');
  D.gerarFixas(db, '2028-02');
  const ultimo = db.lancs[db.lancs.length - 1];
  assert.deepEqual([ultimo.valor, ultimo.data], [2000, '2028-02-15']);
});

test('fatura: pagamento parcial, total, reabertura e estorno', () => {
  const db = banco();
  D.lancar(db, compra({ valor: 10000, data: '2026-12-01' }));
  D.lancar(db, compra({ valor: 2000, data: '2026-12-02', estorno: true }));
  assert.equal(D.fatura(db, 'k', '2026-12', HOJE).total, 8000);
  assert.equal(D.fatura(db, 'k', '2026-12', HOJE).status, 'fechada');
  D.pagarFatura(db, 'k', '2026-12', 'cc', 3000, HOJE);
  assert.equal(D.fatura(db, 'k', '2026-12', HOJE).resta, 5000);
  assert.throws(() => D.pagarFatura(db, 'k', '2026-12', 'cc', 6000, HOJE));
  D.pagarFatura(db, 'k', '2026-12', 'cc', 5000, HOJE);
  assert.equal(D.fatura(db, 'k', '2026-12', HOJE).status, 'paga');
  assert.equal(D.saldo(db, 'cc'), 92000);
  assert.equal(D.resumoMes(db, '2026-12').despesas, 8000, 'pagamento não conta duas vezes');
  D.reabrirFatura(db, 'k', '2026-12');
  assert.equal(D.saldo(db, 'cc'), 100000);
});

test('orçamento soma subcategorias sem contar duas vezes', () => {
  const db = banco();
  db.categorias.push({ id: 'hortifruti', nome: 'Hortifrúti', tipo: 'despesa', icone: 'carrinho', cor: '#000000', pai: 'mercado' });
  D.lancar(db, desp({ valor: 900, categoria: 'hortifruti' }));
  db.orcamentos['2026-12'] = { mercado: 1000, hortifruti: 500 };
  const o = D.orcamento(db, '2026-12');
  assert.deepEqual([o.limite, o.gasto], [1000, 900]);
  assert.equal(o.itens.find(i => i.categoria === 'hortifruti').status, 'estourado');
  D.excluirCategoria(db, 'mercado', 'compras');
  assert.equal(D.acha(db.categorias, 'hortifruti').pai, 'compras');
});

test('ajuste de saldo não entra nos relatórios', () => {
  const db = banco();
  D.ajustarSaldo(db, 'cc', 150000, HOJE);
  assert.equal(D.saldo(db, 'cc'), 150000);
  assert.equal(D.resumoMes(db, '2026-12').receitas, 0);
});

test('meta calcula quanto guardar por mês', () => {
  const r = D.resumoMeta({ alvo: 100000, prazo: '2027-04', aportes: [{ valor: 20000 }] }, HOJE);
  assert.deepEqual([r.falta, r.meses, r.porMes], [80000, 4, 20000]);
});

test('valores em texto viram centavos', () => {
  for (const [t, v] of [['R$ 1.234,56', 123456], ['-1234.56', -123456], ['1,234.56', 123456], ['1.234', 123400], ['(10,00)', -1000], ['45', 4500]]) assert.equal(A.centavos(t), v, t);
  assert.equal(A.centavos('abc'), null);
  assert.equal(A.dataDe('31/02/2026'), null);
});

test('CSV: importa, não duplica e mantém compras iguais do mesmo dia', () => {
  const db = banco();
  const { itens } = A.lerCSV('data;descrição;valor\n01/12/2026;Café;-5,00\n01/12/2026;Café;-5,00\n02/12/2026;"Venda; extra";10,00');
  assert.deepEqual(A.importar(db, itens, { conta: 'cc' }), { novos: 3, repetidos: 0 });
  assert.deepEqual(A.importar(db, itens, { conta: 'cc' }), { novos: 0, repetidos: 3 });
});

test('CSV exportado neutraliza fórmulas', () => {
  const db = banco();
  D.lancar(db, desp({ desc: '=HYPERLINK("x")' }));
  assert.ok(A.exportarCSV(db, db.lancs).includes('"\'=HYPERLINK(""x"")"'));
});

test('OFX: lê e não duplica pelo FITID', () => {
  const db = banco();
  const { itens } = A.lerOFX('<OFX><STMTTRN><DTPOSTED>20261201120000<TRNAMT>-12.50<FITID>abc<MEMO>Padaria</STMTTRN></OFX>');
  assert.deepEqual([itens[0].data, itens[0].valor, itens[0].desc], ['2026-12-01', -1250, 'Padaria']);
  A.importar(db, itens, { conta: 'cc' });
  assert.equal(A.importar(db, itens, { conta: 'cc' }).repetidos, 1);
});

test('backup: aceita o próprio formato e recusa lixo', () => {
  const db = D.exemplo(HOJE);
  assert.equal(D.validar(JSON.parse(JSON.stringify(db))).lancs.length, db.lancs.length);
  assert.throws(() => D.validar({ v: 2 }));
  const ruim = JSON.parse(JSON.stringify(db));
  ruim.contas[0].id = '"><img>';
  assert.throws(() => D.validar(ruim));
});

test('saldo no fim do mês: realizado no passado, previsto no futuro', () => {
  const db = D.novoBanco();
  db.contas[0].inicial = 1000;
  db.cartoes.push({ id: 'k1', nome: 'Cartão', limite: 1, fecha: 1, vence: 10, conta: 'carteira', cor: '#000000', arquivado: false });
  const lanca = (data, tipo, valor, pago) => D.lancar(db, { tipo, valor, data, desc: 'x', conta: 'carteira', categoria: 'outros-d', pago }, '2026-12-03');
  lanca('2026-10-05', 'receita', 500, true);
  lanca('2026-11-05', 'despesa', 200, true);
  lanca('2027-01-05', 'despesa', 100, false);
  D.lancar(db, { tipo: 'cartao', cartao: 'k1', fatura: '2027-01', valor: 50, data: '2026-12-20', desc: 'y', categoria: 'outros-d' });
  assert.equal(D.saldoNoFim(db, 'carteira', '2026-10', '2026-12-03'), 1500);
  assert.equal(D.saldoNoFim(db, 'carteira', '2026-11', '2026-12-03'), 1300);
  assert.equal(D.saldoNoFim(db, 'carteira', '2026-12', '2026-12-03'), 1300);
  assert.equal(D.saldoNoFim(db, 'carteira', '2027-01', '2026-12-03'), 1150);
  assert.equal(D.saldoTotalNoFim(db, '2026-10', '2026-12-03'), 1500);
  assert.equal(D.saldoTotalNoFim(db, '2027-01', '2026-12-03'), 1150);
});
