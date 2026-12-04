/* Monteiro Finanças — leitura de planilha Excel (.xlsx) no próprio aparelho. Sem DOM. */
(function (root) {
'use strict';

const LIMITE = 4e7; // bytes de uma parte descompactada
const invalida = () => new Error('Não consegui ler a planilha. Salve como "Pasta de Trabalho do Excel (.xlsx)", sem senha.');

/* o .xlsx é um ZIP: devolve uma função que lê uma parte como texto */
function abrirZip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true);
  let fim = b.length - 22;
  while (fim >= 0 && u32(fim) !== 0x06054b50) fim--;
  if (fim < 0) throw invalida();
  const partes = new Map();
  let p = u32(fim + 16);
  for (let i = 0; i < u16(fim + 10); i++) {
    if (p + 46 > b.length || u32(p) !== 0x02014b50) throw invalida();
    const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + u16(p + 28)));
    partes.set(nome, { metodo: u16(p + 10), tam: u32(p + 20), real: u32(p + 24), pos: u32(p + 42) });
    p += 46 + u16(p + 28) + u16(p + 30) + u16(p + 32);
  }
  return async nome => {
    const e = partes.get(nome);
    if (!e) return '';
    if (e.real > LIMITE) throw new Error('Planilha grande demais.');
    const ini = e.pos + 30 + u16(e.pos + 26) + u16(e.pos + 28);
    let dados = b.subarray(ini, ini + e.tam);
    if (e.metodo === 8) {
      const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      dados = new Uint8Array(await new Response(fluxo).arrayBuffer());
    } else if (e.metodo !== 0) throw invalida();
    return new TextDecoder().decode(dados);
  };
}

const ENTIDADES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decodificar = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e) => {
  if (e[0] !== '#') return ENTIDADES[e.toLowerCase()];
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : '';
});

/* elementos <nome ...>corpo</nome>, com ou sem prefixo de namespace */
function* elementos(xml, nome) {
  const re = new RegExp(`<(?:\\w+:)?${nome}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${nome}>)`, 'g');
  for (const m of xml.matchAll(re)) yield { atr: m[1], corpo: m[2] || '' };
}
const atributo = (atr, nome) => (atr.match(new RegExp(`(?:^|\\s)${nome}="([^"]*)"`)) || [])[1];
const textos = xml => [...elementos(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(t => decodificar(t.corpo)).join('');
const coluna = ref => [...ref.match(/^[A-Z]*/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function lerAba(xml, comuns) {
  const linhas = [];
  for (const linha of elementos(xml, 'row')) {
    const cels = [];
    let prox = 0;
    for (const c of elementos(linha.corpo, 'c')) {
      const ref = atributo(c.atr, 'r');
      const i = ref ? coluna(ref) : prox;
      prox = i + 1;
      if (i < 0 || i > 99) continue;
      const tipo = atributo(c.atr, 't');
      const v = [...elementos(c.corpo, 'v')][0];
      let valor = '';
      if (tipo === 'inlineStr') valor = textos(c.corpo);
      else if (v && tipo === 's') valor = comuns[Number(v.corpo)] || '';
      else if (v && (tipo === 'str' || tipo === 'd')) valor = decodificar(v.corpo);
      else if (v && (!tipo || tipo === 'n') && v.corpo !== '') valor = Number(v.corpo);
      cels[i] = valor;
    }
    const cheia = Array.from(cels, x => x ?? '');
    if (cheia.some(x => x !== '')) linhas.push(cheia);
    if (linhas.length >= 20000) break;
  }
  return linhas;
}

/* → { abas: [{ nome, linhas }], base1904 }; números continuam números (datas são seriais) */
async function lerXLSX(buf) {
  const ler = abrirZip(buf);
  const livro = await ler('xl/workbook.xml');
  if (!livro) throw invalida();
  const relacoes = new Map([...elementos(await ler('xl/_rels/workbook.xml.rels'), 'Relationship')]
    .map(r => [atributo(r.atr, 'Id'), atributo(r.atr, 'Target') || '']));
  const comuns = [...elementos(await ler('xl/sharedStrings.xml'), 'si')].map(s => textos(s.corpo));
  const abas = [];
  for (const s of elementos(livro, 'sheet')) {
    const alvo = relacoes.get((s.atr.match(/\w+:id="([^"]*)"/) || [])[1]);
    if (!alvo) continue;
    const caminho = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo;
    abas.push({ nome: decodificar(atributo(s.atr, 'name') || ''), linhas: lerAba(await ler(caminho), comuns) });
  }
  return { abas, base1904: /date1904="(1|true)"/.test(livro) };
}

const api = { lerXLSX };
if (typeof module !== 'undefined') module.exports = api;
else root.Planilha = api;
})(typeof self !== 'undefined' ? self : this);
