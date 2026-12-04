/* Monteiro Finanças — planilha Excel (.xlsx) e PDF gerados no próprio aparelho. Sem DOM. */
(function (root) {
'use strict';
const D = typeof module !== 'undefined' ? require('./dados.js') : root.Dados;

const TIPOS = { receita: 'Receita', despesa: 'Despesa', cartao: 'Cartão', transferencia: 'Transferência', pagamento: 'Pagamento de fatura' };
const dataBR = d => d.split('-').reverse().join('/');
const NF = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/* ---------- dados do relatório ---------- */
function montarRelatorio(db, lancs, titulo) {
  const nome = (lista, id) => (D.acha(lista, id) || {}).nome || '';
  const nomeCat = id => { const c = D.acha(db.categorias, id); if (!c) return ''; const p = c.pai && D.acha(db.categorias, c.pai); return p ? `${p.nome} / ${c.nome}` : c.nome; };
  const linhas = [...lancs].sort((a, b) => a.data.localeCompare(b.data)).map(l => {
    const entra = l.tipo === 'receita' || l.tipo === 'transferencia' || (l.tipo === 'cartao' && l.estorno);
    return {
      data: l.data,
      tipo: l.estorno ? 'Estorno no cartão' : TIPOS[l.tipo],
      desc: (l.desc || '') + (l.parcela ? ` (${l.parcela[0]}/${l.parcela[1]})` : ''),
      categoria: nomeCat(l.categoria),
      conta: l.tipo === 'transferencia' ? `${nome(db.contas, l.conta)} > ${nome(db.contas, l.destino)}` : l.tipo === 'cartao' ? nome(db.cartoes, l.cartao) : nome(db.contas, l.conta),
      fatura: l.fatura ? l.fatura.split('-').reverse().join('/') : '',
      situacao: l.tipo === 'cartao' ? 'Na fatura' : l.pago ? (l.tipo === 'receita' ? 'Recebido' : 'Pago') : 'Pendente',
      valor: entra ? l.valor : -l.valor,
      // transferências, pagamentos de fatura e ignorados não são receita nem despesa
      conta_no_resultado: !l.ignorado && l.tipo !== 'transferencia' && l.tipo !== 'pagamento',
      tags: (l.tags || []).join(', '),
      nota: l.nota || '',
      raiz: l.categoria ? D.catRaiz(db, l.categoria) : ''
    };
  });
  let receitas = 0, despesas = 0;
  const porCat = new Map();
  for (const x of linhas) {
    if (!x.conta_no_resultado) continue;
    if (x.tipo === TIPOS.receita) receitas += x.valor;
    else {
      despesas -= x.valor;
      porCat.set(x.raiz, (porCat.get(x.raiz) || 0) - x.valor);
    }
  }
  const categorias = [...porCat].map(([id, total]) => ({ nome: nome(db.categorias, id) || 'Sem categoria', total })).filter(c => c.total > 0).sort((a, b) => b.total - a.total);
  const contas = db.contas.filter(c => !c.arquivada).map(c => ({ nome: c.nome, saldo: D.saldo(db, c.id), somar: c.somar }));
  return { titulo, geradoEm: D.hoje(), linhas, receitas, despesas, resultado: receitas - despesas, categorias, contas, saldoTotal: D.saldoTotal(db) };
}

/* ---------- ZIP sem compressão (o .xlsx é um ZIP) ---------- */
const TABELA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABELA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function juntar(partes) {
  const tudo = new Uint8Array(partes.reduce((a, p) => a + p.length, 0));
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.length; }
  return tudo;
}
function registro(campos, extra) {
  const tam = campos.reduce((a, c) => a + c[0], 0);
  const b = new Uint8Array(tam), v = new DataView(b.buffer);
  let pos = 0;
  for (const [n, valor] of campos) { n === 2 ? v.setUint16(pos, valor, true) : v.setUint32(pos, valor, true); pos += n; }
  return extra ? juntar([b, extra]) : b;
}
function zip(arquivos) {
  const enc = new TextEncoder();
  const locais = [], central = [];
  let pos = 0;
  const DATA_DOS = 0x21; // 01/01/1980
  for (const [nome, conteudo] of arquivos) {
    const n = enc.encode(nome), d = enc.encode(conteudo), c = crc32(d);
    const local = juntar([registro([[4, 0x04034b50], [2, 20], [2, 0x800], [2, 0], [2, 0], [2, DATA_DOS], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]], n), d]);
    central.push(registro([[4, 0x02014b50], [2, 20], [2, 20], [2, 0x800], [2, 0], [2, 0], [2, DATA_DOS], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]], n));
    locais.push(local);
    pos += local.length;
  }
  const dir = juntar(central);
  return juntar([...locais, dir, registro([[4, 0x06054b50], [2, 0], [2, 0], [2, arquivos.length], [2, arquivos.length], [4, dir.length], [4, pos], [2, 0]])]);
}

/* ---------- Excel ---------- */
// texto vai como "inlineStr": o Excel nunca o interpreta como fórmula
const xml = s => String(s ?? '').replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ESTILO = { normal: 0, cabecalho: 1, dinheiro: 2, data: 3, total: 4 };
const letra = i => String.fromCharCode(65 + i);
const T = (v, s = 'normal') => ({ t: v, s });
const Din = (centavos, s = 'dinheiro') => ({ n: centavos / 100, s });
const Dat = d => ({ n: Math.round((Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5), s: 'data' });

function aba(linhas, larguras, { fixarTopo = false } = {}) {
  const corpo = linhas.map((cels, i) => `<row r="${i + 1}">${cels.map((c, j) => {
    if (!c) return '';
    const ref = `r="${letra(j)}${i + 1}" s="${ESTILO[c.s]}"`;
    return c.n !== undefined ? `<c ${ref}><v>${c.n}</v></c>` : `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${xml(c.t)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const vista = fixarTopo ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  const filtro = fixarTopo && linhas.length > 1 ? `<autoFilter ref="A1:${letra(linhas[0].length - 1)}${linhas.length}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${vista}<cols>${larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${corpo}</sheetData>${filtro}</worksheet>`;
}

function gerarXLSX(r) {
  const cab = nomes => nomes.map(n => T(n, 'cabecalho'));
  const lancamentos = [cab(['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta / cartão', 'Fatura', 'Situação', 'Valor', 'No resultado', 'Tags', 'Observação']),
    ...r.linhas.map(x => [Dat(x.data), T(x.tipo), T(x.desc), T(x.categoria), T(x.conta), T(x.fatura), T(x.situacao), Din(x.valor), T(x.conta_no_resultado ? 'sim' : 'não'), T(x.tags), T(x.nota)])];
  const resumo = [
    [T(r.titulo, 'cabecalho')], [T(`Gerado em ${dataBR(r.geradoEm)}`)], [],
    [T('Receitas'), Din(r.receitas)], [T('Despesas'), Din(r.despesas)], [T('Resultado', 'cabecalho'), Din(r.resultado, 'total')], [],
    cab(['Despesas por categoria', 'Valor']), ...r.categorias.map(c => [T(c.nome), Din(c.total)])
  ];
  const contas = [cab(['Conta', 'Saldo atual', 'No saldo total']), ...r.contas.map(c => [T(c.nome), Din(c.saldo), T(c.somar ? 'sim' : 'não')]), [T('Saldo total', 'cabecalho'), Din(r.saldoTotal, 'total')]];
  const abas = [
    ['Resumo', aba(resumo, [34, 18])],
    ['Lançamentos', aba(lancamentos, [12, 20, 36, 26, 24, 10, 12, 16, 13, 20, 36], { fixarTopo: true })],
    ['Contas', aba(contas, [30, 18, 16])]
  ];
  const NS = 'http://schemas.openxmlformats.org';
  const topo = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${topo}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${topo}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${topo}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${abas.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${topo}<Relationships xmlns="${NS}/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${topo}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]\\-&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...abas.map(([, conteudo], i) => [`xl/worksheets/sheet${i + 1}.xml`, conteudo])
  ]);
}

/* ---------- PDF (A4, fonte Helvetica embutida no leitor) ---------- */
// larguras da Helvetica para os códigos 32 a 126, em milésimos do corpo
const LARGURAS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const ESPECIAIS = { '€': 128, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '…': 133, '−': 45, '→': 62, ' ': 32, '\n': 32, '\t': 32 };
function winAnsi(texto) {
  let s = '';
  for (const c of String(texto ?? '').normalize('NFC')) {
    const n = c.codePointAt(0);
    if (ESPECIAIS[c] !== undefined) s += String.fromCharCode(ESPECIAIS[c]);
    else if ((n >= 32 && n <= 126) || (n >= 160 && n <= 255)) s += c;
    else s += '?';
  }
  return s;
}
function largura(s, corpo, negrito) {
  let t = 0;
  for (const c of s) {
    const base = c.charCodeAt(0) === 160 ? ' ' : c.normalize('NFD')[0];
    t += LARGURAS[base.charCodeAt(0) - 32] || 556;
  }
  return t / 1000 * corpo * (negrito ? 1.07 : 1);
}
function cortar(s, max, corpo, negrito) {
  if (largura(s, corpo, negrito) <= max) return s;
  while (s && largura(s + '...', corpo, negrito) > max) s = s.slice(0, -1);
  return s.trimEnd() + '...';
}

function gerarPDF(r) {
  const L = 595, A = 842, M = 40, FIM = L - M;
  const paginas = [];
  let ops, y;
  const escreve = (txt, x, { corpo = 9, negrito = false, direita = false, max = 0, cor = '0.13 0.12 0.11' } = {}) => {
    let s = winAnsi(txt);
    if (max) s = cortar(s, max, corpo, negrito);
    const px = direita ? x - largura(s, corpo, negrito) : x;
    ops.push(`BT /F${negrito ? 2 : 1} ${corpo} Tf ${cor} rg ${px.toFixed(2)} ${y.toFixed(2)} Td (${s.replace(/[\\()]/g, '\\$&')}) Tj ET`);
  };
  const risco = (dy, espessura = 0.5, cinza = 0.8) => ops.push(`${cinza} G ${espessura} w ${M} ${(y + dy).toFixed(2)} m ${FIM} ${(y + dy).toFixed(2)} l S`);
  const COLS = { data: M, desc: M + 55, cat: M + 235, conta: M + 345 };
  const cabecalhoTabela = () => {
    const o = { negrito: true, corpo: 8, cor: '0.38 0.36 0.36' };
    escreve('DATA', COLS.data, o); escreve('DESCRIÇÃO', COLS.desc, o); escreve('CATEGORIA', COLS.cat, o); escreve('CONTA / CARTÃO', COLS.conta, o);
    escreve('VALOR', FIM, { ...o, direita: true });
    risco(-5, 0.8, 0.3);
    y -= 17;
  };
  const novaPagina = () => { ops = []; paginas.push(ops); y = A - M - 10; };
  const garantir = (altura, tabela) => { if (y - altura < M + 20) { novaPagina(); if (tabela) cabecalhoTabela(); } };

  novaPagina();
  escreve('Monteiro Finanças', M, { corpo: 18, negrito: true, cor: '0 0.4 0.53' });
  escreve(`Gerado em ${dataBR(r.geradoEm)}`, FIM, { direita: true, cor: '0.38 0.36 0.36' });
  y -= 20;
  escreve(r.titulo, M, { corpo: 12, max: FIM - M });
  risco(-8, 1.5, 0.2);
  y -= 30;
  [['Receitas', r.receitas], ['Despesas', r.despesas], ['Resultado', r.resultado], ['Saldo atual em contas', r.saldoTotal]].forEach(([nome, v], i) => {
    const x = M + i * 130;
    escreve(nome, x, { corpo: 8, cor: '0.38 0.36 0.36' });
    y -= 15; escreve(NF.format(v / 100), x, { corpo: 12, negrito: true }); y += 15;
  });
  y -= 42;

  if (r.categorias.length) {
    escreve('Despesas por categoria', M, { corpo: 11, negrito: true });
    y -= 17;
    for (const c of r.categorias) {
      garantir(14);
      const parte = c.total / r.categorias.reduce((a, x) => a + x.total, 0);
      escreve(c.nome, M, { max: 180 });
      ops.push(`0 0.4 0.53 rg ${M + 190} ${(y - 1).toFixed(2)} ${(parte * 180).toFixed(2)} 7 re f`);
      escreve(`${Math.round(parte * 100)}%`, M + 420, { direita: true, cor: '0.38 0.36 0.36' });
      escreve(NF.format(c.total / 100), FIM, { direita: true });
      y -= 14;
    }
    y -= 14;
  }

  garantir(60);
  escreve(`Lançamentos (${r.linhas.length})`, M, { corpo: 11, negrito: true });
  y -= 18;
  if (!r.linhas.length) escreve('Nenhum lançamento neste período.', M);
  else {
    cabecalhoTabela();
    for (const x of r.linhas) {
      garantir(15, true);
      const marcas = [x.situacao === 'Pendente' && 'pendente', !x.conta_no_resultado && 'fora do resultado'].filter(Boolean).join(', ');
      escreve(dataBR(x.data), COLS.data);
      escreve(x.desc + (marcas ? ` [${marcas}]` : ''), COLS.desc, { max: 172 });
      escreve(x.categoria || x.tipo, COLS.cat, { max: 102 });
      escreve(x.conta, COLS.conta, { max: 92 });
      escreve(NF.format(x.valor / 100), FIM, { direita: true, cor: x.valor < 0 ? '0.7 0.13 0.31' : '0.11 0.48 0.29' });
      risco(-4);
      y -= 15;
    }
  }
  paginas.forEach((p, i) => { ops = p; y = M - 10; escreve(`Página ${i + 1} de ${paginas.length}`, FIM, { direita: true, corpo: 8, cor: '0.38 0.36 0.36' }); });

  // objetos: 1 catálogo, 2 árvore de páginas, 3 e 4 fontes, depois (página, conteúdo)
  const fonte = base => `<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`;
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`, fonte('Helvetica'), fonte('Helvetica-Bold')];
  paginas.forEach((p, i) => {
    const conteudo = p.join('\n');
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`);
  });
  // todos os caracteres são < 256, então posição na string = posição em bytes
  let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const posicoes = objetos.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = s.length;
  s += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

const api = { montarRelatorio, gerarXLSX, gerarPDF };
if (typeof module !== 'undefined') module.exports = api;
else root.Exportar = api;
})(typeof self !== 'undefined' ? self : this);
