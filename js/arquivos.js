/* Monteiro Finanças — importação (planilha, CSV, OFX) e exportação (CSV). Sem DOM. */
(function (root) {
'use strict';
const D = typeof module !== 'undefined' ? require('./dados.js') : root.Dados;

/* "R$ 1.234,56", "-1234.56", "(10,00)" → centavos; null se não for número */
function centavos(txt) {
  let s = String(txt ?? '').replace(/R\$|\s/g, '');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^-|-$/.test(s)) neg = true;
  s = s.replace(/^[+-]|-$/g, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
  let dec = -1;
  if (v >= 0 && p >= 0) dec = Math.max(v, p);
  else if (v >= 0) dec = v;
  else if (p >= 0 && !/^\d{1,3}(\.\d{3})+$/.test(s)) dec = p;
  const inteiro = (dec >= 0 ? s.slice(0, dec) : s).replace(/[.,]/g, '');
  const frac = dec >= 0 ? s.slice(dec + 1).replace(/[.,]/g, '') : '';
  const n = Math.round(Number(`${inteiro || 0}.${frac || 0}`) * 100);
  return neg ? -n : n;
}

function dataDe(txt) {
  const s = String(txt ?? '').trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  const monta = (y, mo, d) => { const r = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return D.dataValida(r) ? r : null; };
  if (m) return monta(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? monta(m[1], m[2], m[3]) : null;
}

function linhasCSV(texto) {
  const t = texto.replace(/^﻿/, '');
  const cab = t.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].find(c => cab.includes(c)) || ';';
  const linhas = [];
  let linha = [], campo = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo !== '' || linha.length) { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); }
  return linhas.filter(l => l.some(x => x.trim() !== ''));
}

const semAcento = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/* serial de data do Excel (1954–2119) → AAAA-MM-DD */
function dataSerial(n, base1904) {
  const s = Math.floor(n) + (base1904 ? 1462 : 0);
  return s > 20000 && s < 80000 ? new Date(Date.UTC(1899, 11, 30) + s * 864e5).toISOString().slice(0, 10) : null;
}

/* procura a linha de títulos nas primeiras 20 linhas */
function acharCabecalho(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 20); i++) {
    const nomes = Array.from(linhas[i], x => semAcento(x ?? ''));
    const col = (...op) => { for (const o of op) { const k = nomes.findIndex(n => n.startsWith(o)); if (k >= 0) return k; } return -1; };
    const data = col('data', 'date', 'vencimento', 'dia');
    const valor = col('valor', 'amount', 'quantia', 'preco', 'total');
    // sem coluna "valor": planilhas com entradas e saídas separadas
    const entrada = valor < 0 ? col('entrada', 'receita', 'credito') : -1;
    const saida = valor < 0 ? col('saida', 'despesa', 'debito', 'gasto') : -1;
    if (data < 0 || (valor < 0 && entrada < 0 && saida < 0)) continue;
    const desc = col('desc', 'historico', 'lancamento', 'title', 'memo', 'item', 'estabelecimento', 'nome', ...(valor >= 0 ? ['despesa', 'gasto'] : []));
    return { linha: i, data, valor, entrada, saida, desc, categoria: col('categoria', 'category'), tipo: col('tipo') };
  }
  return null;
}

/* Linhas de CSV ou planilha (textos ou números) →
   { itens: [{data, desc, valor (com sinal), categoria}], ignoradas, semSinal } */
function lerLinhas(linhas, { base1904 = false } = {}) {
  const c = acharCabecalho(linhas);
  if (!c) throw new Error('A planilha precisa de uma linha de títulos com "data" e "valor" (e, de preferência, "descrição").');
  const emCentavos = x => (typeof x === 'number' ? Math.round(x * 100) : centavos(x));
  const textoDe = (l, i) => (i >= 0 ? String(l[i] ?? '').trim() : '');
  const itens = [];
  let ignoradas = 0, temTipo = false;
  for (const l of linhas.slice(c.linha + 1)) {
    const data = typeof l[c.data] === 'number' ? dataSerial(l[c.data], base1904) : dataDe(l[c.data]);
    let valor;
    if (c.valor >= 0) valor = emCentavos(l[c.valor]);
    else {
      const e = c.entrada >= 0 ? emCentavos(l[c.entrada]) : null, s = c.saida >= 0 ? emCentavos(l[c.saida]) : null;
      valor = e ? Math.abs(e) : s ? -Math.abs(s) : null;
    }
    if (!data || !valor) { ignoradas++; continue; }
    const tipo = semAcento(textoDe(l, c.tipo));
    if (tipo.startsWith('transfer') || tipo.startsWith('pagamento')) { ignoradas++; continue; }
    if (tipo.startsWith('desp') || tipo.startsWith('saida') || tipo === 'cartao') { valor = -Math.abs(valor); temTipo = true; }
    if (tipo.startsWith('rece') || tipo.startsWith('entrada')) { valor = Math.abs(valor); temTipo = true; }
    itens.push({ data, valor, desc: textoDe(l, c.desc).slice(0, 80) || 'Importado', categoria: textoDe(l, c.categoria) });
  }
  // lista só com valores positivos e nada dizendo o que é: costuma ser uma lista de gastos
  const semSinal = c.valor >= 0 && !temTipo && itens.length > 0 && itens.every(i => i.valor > 0);
  return { itens, ignoradas, semSinal };
}

function lerCSV(texto) {
  const linhas = linhasCSV(texto);
  if (!linhas.length) throw new Error('Arquivo vazio.');
  return lerLinhas(linhas);
}

/* escolhe a primeira aba que tenha lançamentos */
function lerAbas({ abas, base1904 }) {
  let vazia = null, erro = null;
  for (const a of abas) {
    try {
      const r = { ...lerLinhas(a.linhas, { base1904 }), aba: a.nome };
      if (r.itens.length) return r;
      vazia ||= r;
    } catch (e) { erro = e; }
  }
  if (vazia) return vazia;
  throw erro || new Error('A planilha está vazia.');
}

function lerOFX(texto) {
  const blocos = texto.split(/<STMTTRN>/i).slice(1);
  const campo = (b, tag) => { const m = b.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i')); return m ? m[1].trim() : ''; };
  const itens = [];
  let ignoradas = 0;
  for (const bruto of blocos) {
    const b = bruto.split(/<\/STMTTRN>/i)[0];
    const d = campo(b, 'DTPOSTED');
    const data = dataDe(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`);
    const valor = centavos(campo(b, 'TRNAMT'));
    if (!data || !valor) { ignoradas++; continue; }
    const desc = (campo(b, 'MEMO') || campo(b, 'NAME') || 'Importado').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    itens.push({ data, valor, desc, categoria: '', fitid: campo(b, 'FITID') });
  }
  if (!blocos.length) throw new Error('Nenhum lançamento encontrado no arquivo OFX.');
  return { itens, ignoradas };
}

/* destino: { conta } ou { cartao }. Não duplica o que já foi importado. */
function importar(db, itens, destino) {
  // cada lançamento existente só "absorve" um item do arquivo
  const livres = new Map();
  const chave = (data, valor, desc) => `${data}|${valor}|${semAcento(desc)}`;
  const ondeVale = l => (destino.cartao ? l.cartao === destino.cartao && l.tipo === 'cartao' : l.conta === destino.conta);
  const fitids = new Set();
  for (const l of db.lancs.filter(ondeVale)) {
    if (l.fitid) fitids.add(l.fitid);
    const sinal = l.tipo === 'receita' || (l.tipo === 'cartao' && l.estorno) ? 1 : -1;
    const k = chave(l.data, sinal * l.valor, l.desc);
    livres.set(k, (livres.get(k) || 0) + 1);
  }
  const anterior = new Map();
  for (const l of db.lancs) if (l.categoria) anterior.set(semAcento(l.desc) + '|' + (l.tipo === 'receita' ? 'r' : 'd'), l.categoria);

  let novos = 0, repetidos = 0;
  for (const it of itens) {
    if (it.fitid && fitids.has(it.fitid)) { repetidos++; continue; }
    const k = chave(it.data, it.valor, it.desc);
    if (livres.get(k) > 0) { livres.set(k, livres.get(k) - 1); repetidos++; continue; }
    const entrada = it.valor > 0;
    const tipoCat = entrada && !destino.cartao ? 'receita' : 'despesa';
    const porNome = db.categorias.find(c => c.tipo === tipoCat && semAcento(c.nome) === semAcento(it.categoria.split('/').pop()));
    const categoria = porNome ? porNome.id : anterior.get(semAcento(it.desc) + (tipoCat === 'receita' ? '|r' : '|d')) || (tipoCat === 'receita' ? 'outros-r' : 'outros-d');
    const base = { valor: Math.abs(it.valor), data: it.data, desc: it.desc, categoria: D.acha(db.categorias, categoria) ? categoria : db.categorias.find(c => c.tipo === tipoCat).id };
    const [l] = D.lancar(db, destino.cartao
      ? { ...base, tipo: 'cartao', cartao: destino.cartao, estorno: entrada }
      : { ...base, tipo: entrada ? 'receita' : 'despesa', conta: destino.conta, pago: it.data <= D.hoje() });
    if (it.fitid) { l.fitid = it.fitid; fitids.add(it.fitid); }
    novos++;
  }
  return { novos, repetidos };
}

function celula(v) {
  let s = String(v ?? '');
  // evita que planilhas interpretem texto como fórmula
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportarCSV(db, lancs) {
  const nomeCat = id => { const c = D.acha(db.categorias, id); if (!c) return ''; const p = c.pai && D.acha(db.categorias, c.pai); return p ? `${p.nome}/${c.nome}` : c.nome; };
  const nome = (lista, id) => (D.acha(lista, id) || {}).nome || '';
  const linhas = [['data', 'tipo', 'descrição', 'valor', 'categoria', 'conta', 'destino', 'cartão', 'fatura', 'pago', 'parcela', 'tags', 'nota'].join(';')];
  for (const l of [...lancs].sort((a, b) => a.data.localeCompare(b.data))) {
    const entra = l.tipo === 'receita' || l.tipo === 'transferencia' || (l.tipo === 'cartao' && l.estorno);
    const valor = (entra ? '' : '-') + (l.valor / 100).toFixed(2).replace('.', ',');
    const resto = [nomeCat(l.categoria), nome(db.contas, l.conta), nome(db.contas, l.destino), nome(db.cartoes, l.cartao), l.fatura || '', l.pago ? 'sim' : 'não', l.parcela ? l.parcela.join('/') : '', (l.tags || []).join(', '), l.nota || ''];
    linhas.push([l.data.split('-').reverse().join('/'), l.tipo, celula(l.desc), valor, ...resto.map(celula)].join(';'));
  }
  return '﻿' + linhas.join('\r\n');
}

const api = { centavos, dataDe, linhasCSV, lerCSV, lerLinhas, lerAbas, lerOFX, importar, exportarCSV, semAcento };
if (typeof module !== 'undefined') module.exports = api;
else root.Arquivos = api;
})(typeof self !== 'undefined' ? self : this);
