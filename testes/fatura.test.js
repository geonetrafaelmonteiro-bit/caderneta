'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/dados.js');
const F = require('../js/fatura.js');

const categorias = [{ id: 'mercado', nome: 'Mercado' }, { id: 'compras', nome: 'Compras' }, { id: 'outros-d', nome: 'Outras despesas' }];
const base = { chave: 'chave-de-teste', pdf: 'AAAA', categorias, hoje: '2027-01-10' };
const item = (data, descricao, valor, parcela = '', categoria = 'compras') => ({ data, descricao, valor, parcela, categoria });
const lida = {
  eh_fatura: true, vencimento: '2027-01-08', total: 250.5,
  itens: [item('2026-12-02', 'MERCADO BOM', 150.5, '', 'mercado'), item('2026-10-15', 'LOJA X', 120, '3/10'), item('2026-12-20', 'ESTORNO LOJA Y', -20), item('', 'SEM DATA', 5), item('2027-12-28', 'ANO ERRADO', 10)]
};

/* resposta em eventos, picada em pedaços pequenos (inclusive no meio de acentos) */
function eventos(texto, parada = 'end_turn', completo = true) {
  const linhas = [{ type: 'message_start' }, ...texto.match(/[\s\S]{1,7}/g).map(t => ({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })), { type: 'message_delta', delta: { stop_reason: parada } }, ...(completo ? [{ type: 'message_stop' }] : [])];
  const bytes = new TextEncoder().encode(linhas.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
  return new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 13) c.enqueue(bytes.slice(i, i + 13)); c.close(); } });
}
const buscar = (dados, ...args) => async () => ({ ok: true, body: eventos(JSON.stringify(dados), ...args) });

test('pedido manda o PDF como documento e pede resposta em partes', () => {
  const p = F.montarPedido(base);
  assert.equal(p.corpo.stream, true);
  assert.deepEqual(p.corpo.messages[0].content[0], { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'AAAA' } });
  assert.equal(p.corpo.output_config.format.schema.properties.itens.items.additionalProperties, false);
});

test('lê a fatura: parcela, estorno, linha sem data e ano deduzido errado', async () => {
  let vistos = 0;
  const r = await F.ler({ ...base, buscar: buscar({ ...lida, itens: [...lida.itens, item('2026-12-05', 'PADARIA SÃO JOÃO', 8)] }), aoProgresso: n => { vistos = n; } });
  assert.equal(r.vencimento, '2027-01-08');
  assert.equal(r.total, 25050);
  assert.equal(r.ignorados, 1);
  assert.equal(vistos, 6);
  assert.deepEqual(r.itens.map(i => [i.data, i.desc, i.valor]), [
    ['2026-12-02', 'MERCADO BOM', 15050], ['2026-10-15', 'LOJA X 3/10', 12000], ['2026-12-20', 'ESTORNO LOJA Y', -2000], ['2026-12-28', 'ANO ERRADO', 1000], ['2026-12-05', 'PADARIA SÃO JOÃO', 800]
  ]);
});

test('importa para o cartão na fatura escolhida e não duplica na segunda vez', async () => {
  const db = D.novoBanco();
  db.cartoes.push({ id: 'k1', nome: 'Cartão', limite: 500000, fecha: 1, vence: 8, conta: 'carteira', cor: '#000000', arquivado: false });
  const { itens } = await F.ler({ ...base, buscar: buscar(lida) });
  assert.deepEqual(F.marcarRepetidos(db, 'k1', '2027-01', itens), ['', '', '', '']);
  F.importar(db, 'k1', '2027-01', itens);
  assert.ok(db.lancs.every(l => l.tipo === 'cartao' && l.fatura === '2027-01'));
  assert.equal(D.fatura(db, 'k1', '2027-01').total, 15050 + 12000 - 2000 + 1000);
  assert.deepEqual(F.marcarRepetidos(db, 'k1', '2027-01', itens), ['igual', 'igual', 'igual', 'igual']);
});

test('compra já lançada à mão aparece como parecida, uma vez só', () => {
  const db = D.novoBanco();
  db.cartoes.push({ id: 'k1', nome: 'Cartão', limite: 1, fecha: 1, vence: 8, conta: 'carteira', cor: '#000000', arquivado: false });
  D.lancar(db, { tipo: 'cartao', cartao: 'k1', fatura: '2027-01', data: '2026-12-01', valor: 5000, desc: 'feira', categoria: 'mercado' });
  const itens = [{ data: '2026-12-02', desc: 'MERCADO 123', valor: 5000 }, { data: '2026-12-03', desc: 'OUTRA', valor: 5000 }];
  assert.deepEqual(F.marcarRepetidos(db, 'k1', '2027-01', itens), ['parecido', '']);
  assert.deepEqual(F.marcarRepetidos(db, 'k1', '2027-02', itens), ['', '']);
});

test('usa a categoria que a pessoa já deu ao mesmo estabelecimento', () => {
  const db = D.novoBanco();
  db.lancs.push({ id: 'x', tipo: 'cartao', desc: 'Loja X 2/10', categoria: 'lazer', valor: 1, data: '2026-11-15' });
  const itens = F.aplicarHistorico(db, [{ desc: 'LOJA X 3/10', categoria: 'compras' }, { desc: 'Nova', categoria: 'compras' }]);
  assert.deepEqual(itens.map(i => i.categoria), ['lazer', 'compras']);
});

test('resposta cortada, recusada ou que não é fatura vira mensagem', async () => {
  await assert.rejects(F.ler({ ...base, buscar: buscar(lida, 'end_turn', false) }), /interrompida/);
  await assert.rejects(F.ler({ ...base, buscar: buscar(lida, 'max_tokens') }), /grande demais/);
  await assert.rejects(F.ler({ ...base, buscar: buscar(lida, 'refusal') }), /recusou/);
  await assert.rejects(F.ler({ ...base, buscar: buscar({ ...lida, eh_fatura: false }) }), /fatura/);
  await assert.rejects(F.ler({ ...base, buscar: async () => ({ ok: false, status: 401, json: async () => ({}) }) }), /Chave/);
});
