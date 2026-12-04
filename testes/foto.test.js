'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/foto.js');

const categorias = [{ id: 'mercado', nome: 'Mercado' }, { id: 'outros-d', nome: 'Outros' }];
const base = { chave: 'chave-de-teste', imagem: 'AAAA', categorias, hoje: '2026-12-03' };
const resposta = dados => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(dados) }] });
const lido = { eh_comprovante: true, valor: 87.9, data: '2026-12-01', descricao: 'Mercado Bom', categoria: 'mercado' };

test('pedido: imagem, formato JSON e cabeçalhos do navegador', () => {
  const p = F.montarPedido(base);
  assert.equal(p.corpo.model, 'claude-opus-5-5');
  assert.equal(p.corpo.fallbacks, 'default');
  assert.equal(p.cabecalhos['anthropic-dangerous-direct-browser-access'], 'true');
  assert.deepEqual(p.corpo.output_config.format.schema.properties.categoria.enum, ['mercado', 'outros-d']);
  assert.equal(p.corpo.messages[0].content[0].source.data, 'AAAA');
  const barato = F.montarPedido({ ...base, modelo: 'claude-haiku-5-5' });
  assert.equal(barato.corpo.fallbacks, undefined);
  assert.equal(barato.cabecalhos['anthropic-beta'], undefined);
});

test('resposta vira lançamento a confirmar', () => {
  const r = F.interpretar(resposta(lido), base);
  assert.deepEqual([r.tipo, r.valor, r.data, r.desc, r.categoria, r.pago], ['despesa', 8790, '2026-12-01', 'Mercado Bom', 'mercado', true]);
});

test('o que não foi lido fica para o usuário', () => {
  const r = F.interpretar(resposta({ ...lido, valor: 0, data: '', categoria: 'inventada' }), base);
  assert.deepEqual([r.valor, r.data, r.categoria], [0, '2026-12-03', '']);
  assert.match(r.aviso, /valor.*data/);
});

test('recusa, imagem errada e erros da API têm mensagem clara', async () => {
  assert.throws(() => F.interpretar({ stop_reason: 'refusal', content: [] }, base), /recusou/);
  assert.throws(() => F.interpretar(resposta({ ...lido, eh_comprovante: false }), base), /comprovante/);
  const falha = (status, message) => F.ler({ ...base, buscar: async () => ({ ok: false, status, json: async () => ({ error: { message } }) }) });
  await assert.rejects(falha(401, 'invalid x-api-key'), /Chave/);
  await assert.rejects(falha(400, 'Your credit balance is too low'), /créditos/);
  await assert.rejects(F.ler({ ...base, buscar: async () => { throw new TypeError('x'); } }), /conexão/);
});
