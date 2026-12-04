'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const D = require('../js/dados.js');
const A = require('../js/arquivos.js');
const E = require('../js/exportar.js');
const P = require('../js/planilha.js');

/* ZIP comprimido (como o Excel grava), só com o que o leitor usa */
function zip(arquivos) {
  const locais = [], central = [];
  let pos = 0;
  for (const [nome, texto] of arquivos) {
    const n = Buffer.from(nome), d = zlib.deflateRawSync(Buffer.from(texto));
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(Buffer.byteLength(texto), 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(Buffer.byteLength(texto), 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    locais.push(l, n, d); central.push(c, n); pos += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central);
  const f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(arquivos.length, 10); f.writeUInt32LE(dir.length, 12); f.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, dir, f]);
}
const planilha = (linhas, comuns) => zip([
  ['xl/workbook.xml', '<workbook xmlns:r="x"><sheets><sheet name="Gastos" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],
  ['xl/sharedStrings.xml', `<sst>${comuns.map(t => `<si><t>${t}</t></si>`).join('')}</sst>`],
  ['xl/worksheets/sheet1.xml', `<worksheet><cols><col min="1" max="1"/></cols><sheetData>${linhas}</sheetData></worksheet>`]
]);

test('planilha comprimida com título, datas seriais e só valores positivos', async () => {
  const buf = planilha(
    '<row r="1"><c r="A1" t="s"><v>0</v></c></row>' +
    '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="C3" t="s"><v>3</v></c></row>' +
    '<row r="4"><c r="A4" s="1"><v>46357</v></c><c r="B4" t="s"><v>4</v></c><c r="C4"><v>1.2340000000000002</v></c></row>' +
    '<row r="5"><c r="A5" t="str"><v>05/12/2026</v></c><c r="B5" t="inlineStr"><is><r><t>Pão </t></r><r><t>francês</t></r></is></c><c r="C5" t="str"><v>R$ 1.234,56</v></c><c r="D5" s="2"/></row>' +
    '<row r="6"><c r="B6" t="str"><v>Total</v></c><c r="C6"><v>99</v></c></row>',
    ['Meus gastos', 'Data', 'Despesa', 'Valor', 'Feira &amp; cia']);
  const r = A.lerAbas(await P.lerXLSX(buf));
  assert.deepEqual(r.itens.map(i => [i.data, i.desc, i.valor]), [['2026-12-01', 'Feira & cia', 123], ['2026-12-05', 'Pão francês', 123456]]);
  assert.equal(r.ignoradas, 1);
  assert.equal(r.semSinal, true);
});

test('colunas separadas de entrada e saída', () => {
  const r = A.lerLinhas([['Data', 'Histórico', 'Entrada', 'Saída'], ['01/12/2026', 'Salário', 5000, ''], ['02/12/2026', 'Luz', '', '120,50']]);
  assert.deepEqual(r.itens.map(i => i.valor), [500000, -12050]);
  assert.equal(r.semSinal, false);
});

test('a planilha exportada pelo app pode ser importada de volta', async () => {
  const db = D.exemplo('2026-12-03');
  const lancs = D.lancsDoMes(db, '2026-12').filter(l => l.tipo === 'despesa' || l.tipo === 'receita');
  const r = A.lerAbas(await P.lerXLSX(E.gerarXLSX(E.montarRelatorio(db, lancs, 'Dezembro'))));
  assert.equal(r.aba, 'Lançamentos');
  assert.equal(r.itens.length, lancs.length);
  assert.equal(r.itens.reduce((a, i) => a + i.valor, 0), lancs.reduce((a, l) => a + (l.tipo === 'receita' ? l.valor : -l.valor), 0));
});

test('arquivo que não é planilha dá mensagem clara', async () => {
  await assert.rejects(P.lerXLSX(Buffer.from('data;valor\n01/12/2026;10')), /xlsx/);
});
