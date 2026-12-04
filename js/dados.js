/* Monteiro Finanças — regras de negócio (sem DOM). Valores sempre em centavos inteiros. */
(function (root) {
'use strict';

/* ---------- datas ('AAAA-MM-DD' e 'AAAA-MM') ---------- */
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hoje = () => iso(new Date());
const mesDe = data => data.slice(0, 7);
const diasNoMes = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const somaMes = (ym, k) => { const [y, m] = ym.split('-').map(Number); const t = y * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}`; };
const dataNoMes = (ym, dia) => `${ym}-${p2(Math.min(dia, diasNoMes(ym)))}`;
const somaDias = (data, k) => { const [y, m, d] = data.split('-').map(Number); return iso(new Date(y, m - 1, d + k)); };
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const dataValida = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number(s.slice(5, 7)) >= 1 && Number(s.slice(5, 7)) <= 12 && Number(s.slice(8)) >= 1 && Number(s.slice(8)) <= diasNoMes(s.slice(0, 7));

/* ---------- base ---------- */
const CATEGORIAS_PADRAO = [
  ['alimentacao', 'Alimentação', 'despesa', 'talher', '#d9822b'],
  ['mercado', 'Mercado', 'despesa', 'carrinho', '#2f8f5b'],
  ['moradia', 'Moradia', 'despesa', 'casa', '#3b6fd1'],
  ['transporte', 'Transporte', 'despesa', 'carro', '#7a5cc7'],
  ['saude', 'Saúde', 'despesa', 'saude', '#c9405a'],
  ['educacao', 'Educação', 'despesa', 'livro', '#0f8a8a'],
  ['lazer', 'Lazer', 'despesa', 'estrela', '#c2559f'],
  ['assinaturas', 'Assinaturas', 'despesa', 'tv', '#5b6b7f'],
  ['compras', 'Compras', 'despesa', 'sacola', '#b5651d'],
  ['outros-d', 'Outras despesas', 'despesa', 'etiqueta', '#7d7979'],
  ['salario', 'Salário', 'receita', 'maleta', '#2f8f5b'],
  ['freela', 'Renda extra', 'receita', 'notebook', '#0088b0'],
  ['rendimentos', 'Rendimentos', 'receita', 'grafico', '#7a5cc7'],
  ['outros-r', 'Outras receitas', 'receita', 'etiqueta', '#7d7979']
];

function novoBanco() {
  return {
    v: 2, seq: 1,
    contas: [{ id: 'carteira', nome: 'Carteira', tipo: 'dinheiro', inicial: 0, cor: '#2f8f5b', somar: true, arquivada: false }],
    cartoes: [],
    categorias: CATEGORIAS_PADRAO.map(([id, nome, tipo, icone, cor]) => ({ id, nome, tipo, icone, cor, pai: null, arquivada: false })),
    lancs: [], series: [], orcamentos: {}, metas: [],
    ajustes: { ocultar: false, tema: 'auto', avisar: false, avisadoEm: '' }
  };
}
const novoId = (db, p) => `${p}${(db.seq++).toString(36)}`;
const acha = (lista, id) => lista.find(x => x.id === id);

/* ---------- cartão: em qual fatura cai uma compra ---------- */
// A fatura é identificada pelo mês do vencimento.
function faturaDe(cartao, data) {
  const ym = mesDe(data);
  const fecha = Math.min(cartao.fecha, diasNoMes(ym));
  const mesFecha = Number(data.slice(8)) < fecha ? ym : somaMes(ym, 1);
  return cartao.vence > cartao.fecha ? mesFecha : somaMes(mesFecha, 1);
}
const fechamentoDaFatura = (cartao, ym) => dataNoMes(cartao.vence > cartao.fecha ? ym : somaMes(ym, -1), cartao.fecha);
const vencimentoDaFatura = (cartao, ym) => dataNoMes(ym, cartao.vence);

/* ---------- lançamentos ---------- */
const COPIAVEIS = ['tipo', 'valor', 'desc', 'categoria', 'conta', 'destino', 'cartao', 'tags', 'nota', 'ignorado', 'estorno'];
const pega = (obj, chaves) => chaves.reduce((o, k) => { if (obj[k] !== undefined) o[k] = Array.isArray(obj[k]) ? [...obj[k]] : obj[k]; return o; }, {});

function montar(db, base, data, extra) {
  const l = { id: novoId(db, 'l'), ...pega(base, COPIAVEIS), data, pago: false, ...extra };
  if (l.tipo === 'cartao') {
    if (!l.fatura) l.fatura = faturaDe(acha(db.cartoes, l.cartao), data);
    l.pago = false;
  }
  return l;
}

function ocorrencia(serie, k) {
  if (serie.freq === 'semanal') return somaDias(serie.inicio, 7 * k);
  return dataNoMes(somaMes(mesDe(serie.inicio), k * (serie.freq === 'anual' ? 12 : 1)), serie.dia);
}

/* Gera as ocorrências das despesas/receitas fixas até o mês informado. */
function gerarFixas(db, ate) {
  let n = 0;
  for (const s of db.series) {
    for (;;) {
      const data = ocorrencia(s, s.prox);
      if (mesDe(data) > ate || (s.fim && data > s.fim)) break;
      db.lancs.push(montar(db, s.modelo, data, { serie: s.id }));
      s.prox++; n++;
    }
  }
  return n;
}

/* e: campos do lançamento + repetir ('nao'|'fixa'|'parcelada'), freq, parcelas */
function lancar(db, e, refHoje = hoje()) {
  if (!(e.valor > 0)) throw new Error('Informe um valor maior que zero.');
  if (!dataValida(e.data)) throw new Error('Informe uma data válida.');
  if (e.tipo === 'cartao' && !acha(db.cartoes, e.cartao)) throw new Error('Escolha um cartão.');
  if (e.tipo !== 'cartao' && !acha(db.contas, e.conta)) throw new Error('Escolha uma conta.');
  if (e.tipo === 'transferencia' && (!acha(db.contas, e.destino) || e.destino === e.conta)) throw new Error('Escolha uma conta de destino diferente.');
  const base = { ...e, desc: (e.desc || '').trim(), tags: e.tags || [] };

  if (e.repetir === 'parcelada') {
    const n = Math.floor(e.parcelas);
    if (!(n >= 2 && n <= 360)) throw new Error('Informe de 2 a 360 parcelas.');
    if (e.valor < n) throw new Error('Valor pequeno demais para essa quantidade de parcelas.');
    const cada = Math.floor(e.valor / n), resto = e.valor - cada * n;
    const grupo = novoId(db, 'p'), dia = Number(e.data.slice(8));
    const primeira = e.tipo === 'cartao' ? (e.fatura || faturaDe(acha(db.cartoes, e.cartao), e.data)) : null;
    const criados = [];
    for (let i = 0; i < n; i++) {
      const data = dataNoMes(somaMes(mesDe(e.data), i), dia);
      const extra = { serie: grupo, parcela: [i + 1, n], pago: i === 0 && !!e.pago };
      if (primeira) extra.fatura = somaMes(primeira, i);
      const l = montar(db, { ...base, valor: cada + (i === 0 ? resto : 0) }, data, extra);
      if (l.tipo !== 'cartao') l.pago = extra.pago;
      db.lancs.push(l); criados.push(l);
    }
    return criados;
  }

  if (e.repetir === 'fixa') {
    const s = { id: novoId(db, 's'), freq: e.freq || 'mensal', inicio: e.data, dia: Number(e.data.slice(8)), prox: 0, fim: null, modelo: pega(base, COPIAVEIS) };
    db.series.push(s);
    const antes = db.lancs.length;
    const ate = somaMes(mesDe(e.data > refHoje ? e.data : refHoje), 12);
    gerarFixas(db, ate);
    const criados = db.lancs.slice(antes).filter(l => l.serie === s.id);
    const primeiro = criados[0];
    if (primeiro && primeiro.tipo !== 'cartao') primeiro.pago = !!e.pago;
    if (primeiro && e.fatura && primeiro.tipo === 'cartao') primeiro.fatura = e.fatura;
    return criados;
  }

  const l = montar(db, base, e.data, e.fatura ? { fatura: e.fatura } : {});
  if (l.tipo !== 'cartao') l.pago = !!e.pago;
  db.lancs.push(l);
  return [l];
}

const alvos = (db, l, escopo) => {
  if (!l.serie || escopo === 'esta') return [l];
  return db.lancs.filter(x => x.serie === l.serie && (escopo === 'todas' || x.data >= l.data));
};

/* escopo: 'esta' | 'futuras' | 'todas' */
function editar(db, id, mud, escopo = 'esta') {
  const l = acha(db.lancs, id);
  if (!l) return;
  const lista = alvos(db, l, escopo);
  const comum = pega(mud, COPIAVEIS);
  const dataAntiga = l.data, faturaAntiga = l.fatura;
  const mudouData = mud.data && mud.data !== dataAntiga;
  const mudouCartao = mud.cartao && mud.cartao !== l.cartao;
  const serie = acha(db.series, l.serie);
  for (const x of lista) {
    const eAlvo = x.id === l.id;
    Object.assign(x, pega(comum, COPIAVEIS));
    if (mudouData) {
      if (eAlvo) x.data = mud.data;
      else if (serie && serie.freq === 'semanal') x.data = somaDias(x.data, diasEntre(dataAntiga, mud.data));
      else x.data = dataNoMes(mesDe(x.data), Number(mud.data.slice(8)));
    }
    if (eAlvo && mud.pago !== undefined) x.pago = !!mud.pago;
    if (x.tipo === 'cartao') {
      x.pago = false;
      if (eAlvo && mud.fatura && mud.fatura !== faturaAntiga) x.fatura = mud.fatura;
      else if ((mudouData || mudouCartao || !x.fatura) && !x.parcela) x.fatura = faturaDe(acha(db.cartoes, x.cartao), x.data);
    } else delete x.fatura;
  }
  if (serie && escopo !== 'esta') {
    Object.assign(serie.modelo, comum);
    if (mudouData) {
      if (serie.freq === 'semanal') serie.inicio = somaDias(serie.inicio, diasEntre(dataAntiga, mud.data));
      else serie.dia = Number(mud.data.slice(8));
    }
  }
}

function excluir(db, id, escopo = 'esta') {
  const l = acha(db.lancs, id);
  if (!l) return [];
  const ids = new Set(alvos(db, l, escopo).map(x => x.id));
  const fora = db.lancs.filter(x => ids.has(x.id));
  db.lancs = db.lancs.filter(x => !ids.has(x.id));
  const serie = acha(db.series, l.serie);
  if (serie && escopo === 'futuras') serie.fim = somaDias(l.data, -1);
  if (serie && escopo === 'todas') db.series = db.series.filter(s => s !== serie);
  return fora;
}

/* ---------- faturas ---------- */
const sinalCartao = l => (l.estorno ? -l.valor : l.valor);

function fatura(db, cartaoId, ym, ref = hoje()) {
  const c = acha(db.cartoes, cartaoId);
  const itens = db.lancs.filter(l => l.tipo === 'cartao' && l.cartao === cartaoId && l.fatura === ym).sort((a, b) => b.data.localeCompare(a.data));
  const pagamentos = db.lancs.filter(l => l.tipo === 'pagamento' && l.cartao === cartaoId && l.fatura === ym);
  const total = itens.reduce((a, l) => a + (l.ignorado ? 0 : sinalCartao(l)), 0);
  const pago = pagamentos.reduce((a, l) => a + l.valor, 0);
  const resta = Math.max(0, total - pago);
  const fecha = fechamentoDaFatura(c, ym), vence = vencimentoDaFatura(c, ym);
  let status;
  if (total <= 0 && !pago) status = 'vazia';
  else if (resta === 0) status = 'paga';
  else if (ref > vence) status = 'vencida';
  else if (ref >= fecha) status = 'fechada';
  else if (ym > faturaDe(c, ref)) status = 'futura';
  else status = 'aberta';
  return { ym, itens, pagamentos, total, pago, resta, fecha, vence, status };
}

const mesesComFatura = (db, cartaoId) => [...new Set(db.lancs.filter(l => l.cartao === cartaoId && l.fatura).map(l => l.fatura))].sort();

/* Fatura mostrada por padrão: a mais antiga em aberto; senão, a atual. */
function faturaPadrao(db, cartaoId, ref = hoje()) {
  const atual = faturaDe(acha(db.cartoes, cartaoId), ref);
  const pendente = mesesComFatura(db, cartaoId).find(ym => ym < atual && fatura(db, cartaoId, ym, ref).resta > 0);
  return pendente || atual;
}

function limiteUsado(db, cartaoId, ref = hoje()) {
  const fixas = new Set(db.series.map(s => s.id));
  let v = 0;
  for (const l of db.lancs) {
    if (l.cartao !== cartaoId) continue;
    // despesas fixas ainda não cobradas não ocupam limite; parcelas futuras ocupam
    if (l.tipo === 'cartao' && !l.ignorado && !(fixas.has(l.serie) && l.data > ref)) v += sinalCartao(l);
    if (l.tipo === 'pagamento') v -= l.valor;
  }
  return Math.max(0, v);
}

function pagarFatura(db, cartaoId, ym, conta, valor, data) {
  const f = fatura(db, cartaoId, ym, data);
  if (!acha(db.contas, conta)) throw new Error('Escolha a conta que paga a fatura.');
  if (!(valor > 0) || valor > f.resta) throw new Error('O valor deve ser maior que zero e no máximo o que falta pagar.');
  const c = acha(db.cartoes, cartaoId);
  db.lancs.push({ id: novoId(db, 'l'), tipo: 'pagamento', valor, data, desc: `Pagamento da fatura ${c.nome}`, conta, cartao: cartaoId, fatura: ym, pago: true, tags: [] });
}
function reabrirFatura(db, cartaoId, ym) {
  db.lancs = db.lancs.filter(l => !(l.tipo === 'pagamento' && l.cartao === cartaoId && l.fatura === ym));
}
/* Traz as parcelas futuras de uma compra para a fatura informada. */
function anteciparParcelas(db, id, ym) {
  const l = acha(db.lancs, id);
  if (!l || !l.parcela || l.tipo !== 'cartao') return 0;
  const futuras = db.lancs.filter(x => x.serie === l.serie && x.fatura > ym);
  futuras.forEach(x => { x.fatura = ym; });
  return futuras.length;
}

/* ---------- saldos ---------- */
function efeito(l, conta) {
  if (l.tipo === 'receita') return l.conta === conta ? l.valor : 0;
  if (l.tipo === 'despesa' || l.tipo === 'pagamento') return l.conta === conta ? -l.valor : 0;
  if (l.tipo === 'transferencia') return (l.conta === conta ? -l.valor : 0) + (l.destino === conta ? l.valor : 0);
  return 0;
}
function saldo(db, contaId) {
  return db.lancs.reduce((a, l) => a + (l.pago ? efeito(l, contaId) : 0), acha(db.contas, contaId).inicial);
}
const contasSomadas = db => db.contas.filter(c => c.somar && !c.arquivada);
const saldoTotal = db => contasSomadas(db).reduce((a, c) => a + saldo(db, c.id), 0);

/* Saldo previsto no fim do mês: atual + pendências + faturas a vencer até lá. */
function saldoPrevisto(db, ym, ref = hoje()) {
  const fim = dataNoMes(ym, 31);
  const contas = contasSomadas(db);
  let v = saldoTotal(db);
  for (const l of db.lancs) {
    if (l.pago || l.tipo === 'cartao' || l.data > fim) continue;
    for (const c of contas) v += efeito(l, c.id);
  }
  for (const cartao of db.cartoes) {
    if (cartao.arquivado) continue;
    for (const m of mesesComFatura(db, cartao.id)) {
      const f = fatura(db, cartao.id, m, ref);
      if (f.vence <= fim) v -= f.resta;
    }
  }
  return v;
}

/* Saldo de uma conta no fim do mês: realizado em meses passados; previsto no atual e nos futuros. */
function saldoNoFim(db, contaId, ym, ref = hoje()) {
  const fim = dataNoMes(ym, 31);
  const passado = ym < mesDe(ref);
  let v = acha(db.contas, contaId).inicial;
  for (const l of db.lancs) {
    const conta = l.pago ? !passado || l.data <= fim : !passado && l.tipo !== 'cartao' && l.data <= fim;
    if (conta) v += efeito(l, contaId);
  }
  if (!passado) {
    for (const cartao of db.cartoes) {
      if (cartao.arquivado || cartao.conta !== contaId) continue;
      for (const m of mesesComFatura(db, cartao.id)) {
        const f = fatura(db, cartao.id, m, ref);
        if (f.vence <= fim) v -= f.resta;
      }
    }
  }
  return v;
}
const saldoTotalNoFim = (db, ym, ref = hoje()) => (ym < mesDe(ref) ? contasSomadas(db).reduce((a, c) => a + saldoNoFim(db, c.id, ym, ref), 0) : saldoPrevisto(db, ym, ref));

/* Ajuste de saldo: cria um lançamento com a diferença. */
function ajustarSaldo(db, contaId, novo, data = hoje()) {
  const dif = novo - saldo(db, contaId);
  if (!dif) return null;
  const tipo = dif > 0 ? 'receita' : 'despesa';
  return lancar(db, { tipo, valor: Math.abs(dif), data, desc: 'Ajuste de saldo', conta: contaId, categoria: dif > 0 ? 'outros-r' : 'outros-d', pago: true, ignorado: true })[0];
}

/* ---------- resumos ---------- */
// Despesa no cartão conta no mês da fatura.
const competencia = l => (l.tipo === 'cartao' ? l.fatura : mesDe(l.data));
const lancsDoMes = (db, ym) => db.lancs.filter(l => competencia(l) === ym);
const ehDespesa = l => l.tipo === 'despesa' || l.tipo === 'cartao';
const valorDespesa = l => (l.tipo === 'cartao' ? sinalCartao(l) : l.valor);

function resumoMes(db, ym) {
  const r = { receitas: 0, despesas: 0, receitasPend: 0, despesasPend: 0 };
  const quitada = {};
  for (const l of lancsDoMes(db, ym)) {
    if (l.ignorado) continue;
    if (l.tipo === 'receita') { r.receitas += l.valor; if (!l.pago) r.receitasPend += l.valor; }
    else if (ehDespesa(l)) {
      r.despesas += valorDespesa(l);
      let pago = l.pago;
      if (l.tipo === 'cartao') {
        if (quitada[l.cartao] === undefined) quitada[l.cartao] = fatura(db, l.cartao, ym).resta === 0;
        pago = quitada[l.cartao];
      }
      if (!pago) r.despesasPend += valorDespesa(l);
    }
  }
  r.sobra = r.receitas - r.despesas;
  return r;
}

const catRaiz = (db, id) => { const c = acha(db.categorias, id); return c && c.pai ? c.pai : id; };

/* Totais por chave. por: 'categoria' | 'subcategoria' | 'conta' | 'tag' */
function agrupar(db, ym, tipo = 'despesa', por = 'categoria') {
  const m = new Map();
  const soma = (k, v) => m.set(k, (m.get(k) || 0) + v);
  for (const l of lancsDoMes(db, ym)) {
    if (l.ignorado || !(tipo === 'despesa' ? ehDespesa(l) : l.tipo === 'receita')) continue;
    const v = tipo === 'despesa' ? valorDespesa(l) : l.valor;
    if (por === 'categoria') soma(catRaiz(db, l.categoria), v);
    else if (por === 'subcategoria') soma(l.categoria, v);
    else if (por === 'conta') soma(l.tipo === 'cartao' ? l.cartao : l.conta, v);
    else (l.tags && l.tags.length ? l.tags : ['']).forEach(t => soma(t, v));
  }
  return [...m.entries()].map(([chave, total]) => ({ chave, total })).filter(x => x.total > 0).sort((a, b) => b.total - a.total);
}

/* ---------- orçamento ---------- */
function orcamento(db, ym) {
  const lim = db.orcamentos[ym] || {};
  const gastos = {};
  for (const g of agrupar(db, ym, 'despesa', 'subcategoria')) {
    gastos[g.chave] = (gastos[g.chave] || 0) + g.total;
    const raiz = catRaiz(db, g.chave);
    if (raiz !== g.chave) gastos[raiz] = (gastos[raiz] || 0) + g.total;
  }
  const itens = Object.keys(lim).filter(id => acha(db.categorias, id)).map(id => {
    const limite = lim[id], gasto = gastos[id] || 0, p = limite ? gasto / limite : 0;
    return { categoria: id, limite, gasto, p, status: p > 1 ? 'estourado' : p >= 0.8 ? 'atencao' : 'ok' };
  }).sort((a, b) => b.p - a.p);
  // subcategoria dentro de um pai também orçado não entra duas vezes no total
  const topo = itens.filter(i => { const raiz = catRaiz(db, i.categoria); return raiz === i.categoria || lim[raiz] === undefined; });
  return { itens, limite: topo.reduce((a, i) => a + i.limite, 0), gasto: topo.reduce((a, i) => a + i.gasto, 0) };
}
function copiarOrcamento(db, de, para) {
  if (!db.orcamentos[de]) return false;
  db.orcamentos[para] = { ...db.orcamentos[de], ...(db.orcamentos[para] || {}) };
  return true;
}

/* ---------- metas ---------- */
function resumoMeta(meta, ref = hoje()) {
  const guardado = meta.aportes.reduce((a, x) => a + x.valor, 0);
  const falta = Math.max(0, meta.alvo - guardado);
  let meses = null;
  if (meta.prazo) {
    const [y1, m1] = ref.split('-').map(Number), [y2, m2] = meta.prazo.split('-').map(Number);
    meses = (y2 - y1) * 12 + (m2 - m1);
  }
  return { guardado, falta, p: meta.alvo ? guardado / meta.alvo : 0, meses, porMes: meses > 0 ? Math.ceil(falta / meses) : null };
}

/* ---------- contas a pagar / receber ---------- */
function pendencias(db, ref = hoje(), dias = 30) {
  const ate = somaDias(ref, dias);
  const lista = db.lancs.filter(l => !l.pago && (l.tipo === 'despesa' || l.tipo === 'receita' || l.tipo === 'transferencia') && l.data <= ate)
    .map(l => ({ tipo: l.tipo, id: l.id, desc: l.desc, categoria: l.categoria, valor: l.valor, data: l.data }));
  for (const c of db.cartoes) {
    if (c.arquivado) continue;
    for (const ym of mesesComFatura(db, c.id)) {
      const f = fatura(db, c.id, ym, ref);
      if (f.resta > 0 && f.vence <= ate) lista.push({ tipo: 'fatura', id: c.id, fatura: ym, desc: `Fatura ${c.nome}`, valor: f.resta, data: f.vence });
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}

/* ---------- exclusões de cadastro ---------- */
function excluirConta(db, id) {
  db.lancs = db.lancs.filter(l => l.conta !== id && l.destino !== id);
  db.series = db.series.filter(s => s.modelo.conta !== id && s.modelo.destino !== id);
  db.contas = db.contas.filter(c => c.id !== id);
  db.cartoes.forEach(c => { if (c.conta === id) c.conta = ''; });
}
function excluirCartao(db, id) {
  db.lancs = db.lancs.filter(l => l.cartao !== id);
  db.series = db.series.filter(s => s.modelo.cartao !== id);
  db.cartoes = db.cartoes.filter(c => c.id !== id);
}
/* Move lançamentos e subcategorias para outra categoria antes de excluir. */
function excluirCategoria(db, id, destino) {
  const c = acha(db.categorias, id), d = acha(db.categorias, destino);
  if (!c || !d || d.id === id || d.tipo !== c.tipo || d.pai === id) throw new Error('Escolha outra categoria do mesmo tipo.');
  db.lancs.forEach(l => { if (l.categoria === id) l.categoria = destino; });
  db.series.forEach(s => { if (s.modelo.categoria === id) s.modelo.categoria = destino; });
  const novoPai = d.pai || d.id;
  db.categorias.forEach(x => { if (x.pai === id) x.pai = novoPai; });
  Object.values(db.orcamentos).forEach(o => { delete o[id]; });
  db.categorias = db.categorias.filter(x => x.id !== id);
}

const todasTags = db => [...new Set(db.lancs.flatMap(l => l.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
function renomearTag(db, de, para) {
  const troca = obj => { if (obj.tags && obj.tags.includes(de)) obj.tags = [...new Set(obj.tags.map(t => (t === de ? para : t)).filter(Boolean))]; };
  db.lancs.forEach(troca);
  db.series.forEach(s => troca(s.modelo));
}

/* ---------- restauração de backup (entrada não confiável) ---------- */
function validar(obj) {
  const erro = () => { throw new Error('Arquivo não é um backup válido do Monteiro Finanças.'); };
  if (!obj || obj.v !== 2) erro();
  for (const k of ['contas', 'cartoes', 'categorias', 'lancs', 'series', 'metas']) if (!Array.isArray(obj[k])) erro();
  const idOk = s => typeof s === 'string' && /^[\w-]{1,40}$/.test(s);
  const corOk = s => (typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#7d7979');
  for (const k of ['contas', 'cartoes', 'categorias', 'lancs', 'series', 'metas']) {
    for (const x of obj[k]) {
      if (!x || !idOk(x.id)) erro();
      if ('cor' in x) x.cor = corOk(x.cor);
    }
  }
  for (const l of obj.lancs) {
    if (!['receita', 'despesa', 'transferencia', 'cartao', 'pagamento'].includes(l.tipo) || !Number.isSafeInteger(l.valor) || !dataValida(String(l.data))) erro();
    if (l.fatura && !/^\d{4}-\d{2}$/.test(l.fatura)) erro();
  }
  for (const c of obj.contas) if (!Number.isSafeInteger(c.inicial)) erro();
  for (const c of obj.cartoes) if (!Number.isSafeInteger(c.limite) || !(c.fecha >= 1 && c.fecha <= 31) || !(c.vence >= 1 && c.vence <= 31)) erro();
  for (const s of obj.series) if (!s.modelo || !dataValida(String(s.inicio)) || !Number.isSafeInteger(s.prox)) erro();
  for (const m of obj.metas) if (!Number.isSafeInteger(m.alvo) || !Array.isArray(m.aportes)) erro();
  const base = novoBanco();
  return { ...base, ...obj, seq: Number.isSafeInteger(obj.seq) ? obj.seq : 1e6, orcamentos: obj.orcamentos || {}, ajustes: { ...base.ajustes, ...(obj.ajustes || {}) } };
}

/* ---------- dados de exemplo, relativos à data de hoje ---------- */
function exemplo(ref = hoje()) {
  const db = novoBanco();
  db.contas = [
    { id: 'corrente', nome: 'Conta corrente', tipo: 'corrente', inicial: 250000, cor: '#3b6fd1', somar: true, arquivada: false },
    { id: 'poupanca', nome: 'Poupança', tipo: 'poupanca', inicial: 800000, cor: '#7a5cc7', somar: true, arquivada: false },
    { id: 'carteira', nome: 'Carteira', tipo: 'dinheiro', inicial: 20000, cor: '#2f8f5b', somar: true, arquivada: false }
  ];
  db.cartoes = [{ id: 'cartao1', nome: 'Cartão principal', limite: 600000, fecha: 3, vence: 10, conta: 'corrente', cor: '#5b6b7f', arquivado: false }];
  const inicio = somaMes(mesDe(ref), -5);
  const add = e => lancar(db, { repetir: 'nao', tags: [], ...e }, ref);
  const fixa = (tipo, desc, valor, categoria, dia) => {
    const criados = add({ tipo, desc, valor, categoria, conta: 'corrente', data: dataNoMes(inicio, dia), repetir: 'fixa' });
    criados.forEach(l => { l.pago = l.data < ref; });
  };
  fixa('receita', 'Salário', 680000, 'salario', 5);
  fixa('despesa', 'Aluguel', 180000, 'moradia', 10);
  fixa('despesa', 'Energia e água', 26040, 'moradia', 12);
  fixa('despesa', 'Internet', 9990, 'assinaturas', 8);
  for (let i = 0; i <= 5; i++) {
    const ym = somaMes(inicio, i);
    const um = (dia, desc, valor, categoria, cartao) => {
      const data = dataNoMes(ym, dia);
      if (data > ref) return;
      add(cartao ? { tipo: 'cartao', desc, valor, categoria, cartao: 'cartao1', data } : { tipo: 'despesa', desc, valor, categoria, conta: 'corrente', data, pago: true });
    };
    um(2, 'Supermercado', 41277 + i * 900, 'mercado', true);
    um(3, 'Recarga do transporte', 18000, 'transporte');
    um(1, 'Restaurante', 11890 + i * 1300, 'alimentacao', true);
    um(18, 'Farmácia', 8990, 'saude');
    um(21, 'Cinema', 4800 + i * 700, 'lazer', true);
    um(26, 'Feira', 18432, 'mercado', true);
  }
  add({ tipo: 'cartao', desc: 'Notebook', valor: 360000, categoria: 'compras', cartao: 'cartao1', data: dataNoMes(somaMes(mesDe(ref), -2), 15), repetir: 'parcelada', parcelas: 10, tags: ['trabalho'] });
  // faturas já vencidas ficam pagas
  for (const ym of mesesComFatura(db, 'cartao1')) {
    const f = fatura(db, 'cartao1', ym, ref);
    if (f.vence < ref && f.resta > 0) pagarFatura(db, 'cartao1', ym, 'corrente', f.resta, f.vence);
  }
  db.orcamentos[mesDe(ref)] = { mercado: 90000, alimentacao: 40000, moradia: 220000, transporte: 30000, lazer: 20000 };
  db.metas = [
    { id: 'meta1', nome: 'Reserva de emergência', alvo: 2400000, prazo: somaMes(mesDe(ref), 14), cor: '#2f8f5b', aportes: [{ data: ref, valor: 980000 }] },
    { id: 'meta2', nome: 'Viagem', alvo: 800000, prazo: somaMes(mesDe(ref), 8), cor: '#0088b0', aportes: [{ data: ref, valor: 315000 }] }
  ];
  return db;
}

const api = {
  hoje, iso, mesDe, somaMes, somaDias, dataNoMes, diasNoMes, diasEntre, dataValida,
  novoBanco, novoId, acha, validar, exemplo,
  faturaDe, fechamentoDaFatura, vencimentoDaFatura, fatura, faturaPadrao, mesesComFatura, limiteUsado, pagarFatura, reabrirFatura, anteciparParcelas,
  lancar, editar, excluir, gerarFixas,
  saldo, saldoTotal, saldoPrevisto, saldoNoFim, saldoTotalNoFim, ajustarSaldo,
  competencia, lancsDoMes, resumoMes, agrupar, catRaiz, sinalCartao,
  orcamento, copiarOrcamento, resumoMeta, pendencias,
  excluirConta, excluirCartao, excluirCategoria, todasTags, renomearTag
};
if (typeof module !== 'undefined') module.exports = api;
else root.Dados = api;
})(typeof self !== 'undefined' ? self : this);
