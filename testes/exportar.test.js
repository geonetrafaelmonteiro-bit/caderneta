'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/dados.js');
const E = require('../js/exportar.js');

const db = D.exemplo('2026-12-03');
const doMes = D.lancsDoMes(db, '2026-12');

test('totais do relatório batem com os da tela', () => {
  const r = E.montarRelatorio(db, doMes, 'Dezembro');
  const tela = D.resumoMes(db, '2026-12');
  assert.deepEqual([r.receitas, r.despesas, r.resultado], [tela.receitas, tela.despesas, tela.sobra]);
  assert.equal(r.categorias.reduce((a, c) => a + c.total, 0), r.despesas);
});

test('xlsx é um ZIP e descrição nunca vira fórmula', () => {
  const r = E.montarRelatorio(db, [{ ...doMes[0], desc: '=1+1 <x>' }], 't');
  const texto = Buffer.from(E.gerarXLSX(r)).toString('utf8');
  assert.equal(texto.slice(0, 2), 'PK');
  assert.ok(texto.includes('>=1+1 &lt;x&gt;'));
  assert.ok(!texto.includes('<f>'));
});

test('pdf tem índice correto e pagina listas longas', () => {
  const s = Buffer.from(E.gerarPDF(E.montarRelatorio(db, db.lancs, 'Tudo (com parênteses)'))).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.endsWith('%%EOF'));
  const inicio = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.equal(s.slice(inicio, inicio + 4), 'xref');
  [...s.matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => assert.ok(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
  assert.ok(Number(s.match(/\/Count (\d+)/)[1]) > 1);
  assert.ok(s.includes('\(com par'));
});
