/* Monteiro Finanças — telas */
'use strict';

const acao = (nome, ...args) => `data-acao="${nome}"${args.map((a, i) => ` data-${'abc'[i]}="${esc(a)}"`).join('')}`;
const cat = id => D.acha(db.categorias, id) || { nome: 'Sem categoria', icone: 'etiqueta', cor: '#7d7979' };
const nomeConta = id => (D.acha(db.contas, id) || D.acha(db.cartoes, id) || {}).nome || '—';
const nomeCat = id => { const c = cat(id); return c.pai ? `${cat(c.pai).nome} / ${c.nome}` : c.nome; };
const bolinha = (ic, cor) => `<span class="bolinha" style="background:${esc(cor)}">${icone(ic)}</span>`;
const barra = (p, classe = '') => `<div class="barra"><i class="${classe}" style="width:${Math.min(100, Math.max(0, p * 100))}%"></i></div>`;
const bloco = (titulo, corpo, extra = '') => `<section class="bloco"><header><h2>${esc(titulo)}</h2>${extra}</header>${corpo}</section>`;
const vazio = t => `<p class="vazio">${esc(t)}</p>`;
const numero = (rotulo, valor, classe = '') => `<div class="numero"><small>${esc(rotulo)}</small><b class="${classe}">${esc(valor)}</b></div>`;
const seletorMes = () => `<div class="mes"><button class="bt icone" ${acao('mes', -1)} aria-label="Mês anterior">${icone('esq')}</button><strong>${esc(nomeMes(ui.mes))}</strong><button class="bt icone" ${acao('mes', 1)} aria-label="Próximo mês">${icone('dir')}</button></div>`;
const olho = () => `<button class="bt icone" ${acao('ocultar')} aria-label="${db.ajustes.ocultar ? 'Mostrar' : 'Ocultar'} valores">${icone(db.ajustes.ocultar ? 'fechado' : 'olho')}</button>`;
const topo = (titulo, extra = '') => `<div class="topo"><h1>${esc(titulo)}</h1>${extra}</div>`;
const abas = (nome, atual, opcoes) => `<div class="abas">${opcoes.map(([v, r]) => `<button type="button" ${acao(nome, v)} aria-pressed="${v === atual}">${esc(r)}</button>`).join('')}</div>`;

function linhaLanc(l, opcoes = {}) {
  let ic, cor, meta, valor = din(l.valor), classe = '';
  if (l.tipo === 'transferencia') { ic = 'troca'; cor = '#5b6b7f'; meta = `${nomeConta(l.conta)} → ${nomeConta(l.destino)}`; }
  else if (l.tipo === 'pagamento') { ic = 'cartao'; cor = '#5b6b7f'; meta = `Fatura ${nomeMes(l.fatura)} · ${nomeConta(l.conta)}`; }
  else {
    const c = cat(l.categoria); ic = c.icone; cor = c.cor;
    meta = `${nomeCat(l.categoria)} · ${nomeConta(l.tipo === 'cartao' ? l.cartao : l.conta)}`;
    const entra = l.tipo === 'receita' || l.estorno;
    classe = entra ? 'rec' : 'des';
    valor = (entra ? '+ ' : '− ') + valor;
  }
  const marcas = [l.parcela && `${l.parcela[0]}/${l.parcela[1]}`, l.estorno && 'estorno', l.ignorado && 'ignorado', ...(l.tags || []).map(t => '#' + t)].filter(Boolean);
  if (opcoes.data) meta = `${diaCurto(l.data)} · ${meta}`;
  let lado;
  if (opcoes.selecionar) lado = `<input type="checkbox" data-sel="${l.id}" ${ui.selecao.has(l.id) ? 'checked' : ''} aria-label="Selecionar ${esc(l.desc)}">`;
  else if (l.tipo === 'cartao' || l.tipo === 'pagamento') lado = '';
  else lado = `<button class="marcar ${l.pago ? 'ok' : ''}" ${acao('pago', l.id)} aria-pressed="${l.pago}" aria-label="${l.pago ? 'Marcar como pendente' : l.tipo === 'receita' ? 'Marcar como recebido' : 'Marcar como pago'}">${icone('certo')}</button>`;
  return `<div class="item">${bolinha(ic, cor)}
<button class="meio" ${acao('abrir-lanc', l.id)}><span>${esc(l.desc || nomeCat(l.categoria))}</span><small>${esc(meta)}${marcas.length ? ' · ' + esc(marcas.join(' · ')) : ''}</small></button>
<span class="valor ${classe}">${esc(valor)}</span>${lado}</div>`;
}

function rosca(dados, total) {
  if (!total) return vazio('Sem dados neste mês.');
  let acum = 0;
  const R = 42, C = 2 * Math.PI * R;
  const fatias = dados.map(d => { const f = d.total / total * C; const s = `<circle r="${R}" cx="50" cy="50" fill="none" stroke="${esc(d.cor)}" stroke-width="14" stroke-dasharray="${f} ${C - f}" stroke-dashoffset="${-acum}" transform="rotate(-90 50 50)"><title>${esc(d.nome)}: ${esc(din(d.total))}</title></circle>`; acum += f; return s; }).join('');
  return `<div class="rosca"><svg viewBox="0 0 100 100" role="img" aria-label="Distribuição">${fatias}</svg><ul>${dados.map(d => `<li><i style="background:${esc(d.cor)}"></i><span>${esc(d.nome)}</span><small class="sua">${Math.round(d.total / total * 100)}%</small><b>${esc(din(d.total))}</b></li>`).join('')}</ul></div>`;
}

const PALETA = ['#3b6fd1', '#d9822b', '#2f8f5b', '#c2559f', '#7a5cc7', '#0f8a8a', '#c9405a', '#b5651d', '#5b6b7f', '#8a8f2a'];
function dadosGrupo(ym, tipo, por) {
  return D.agrupar(db, ym, tipo, por).map((g, i) => {
    if (por === 'categoria' || por === 'subcategoria') return { ...g, nome: nomeCat(g.chave), cor: cat(g.chave).cor };
    return { ...g, nome: por === 'tag' ? (g.chave ? '#' + g.chave : 'Sem tag') : nomeConta(g.chave), cor: PALETA[i % PALETA.length] };
  });
}

function linhaPendencia(p) {
  const atrasada = p.data < D.hoje();
  const quando = atrasada ? `venceu em ${diaCurto(p.data)}` : p.data === D.hoje() ? 'vence hoje' : `vence em ${diaCurto(p.data)}`;
  const c = p.tipo === 'fatura' ? { icone: 'cartao', cor: '#5b6b7f' } : p.tipo === 'transferencia' ? { icone: 'troca', cor: '#5b6b7f' } : cat(p.categoria);
  const botao = p.tipo === 'fatura' ? `<button class="bt mini" ${acao('pagar-fatura', p.id, p.fatura)}>Pagar</button>` : `<button class="bt mini" ${acao('pago', p.id)}>${p.tipo === 'receita' ? 'Receber' : 'Pagar'}</button>`;
  return `<div class="item">${bolinha(c.icone, c.cor)}<div class="meio"><span>${esc(p.desc)}</span><small class="${atrasada ? 'des' : ''}">${esc(quando)}</small></div><span class="valor ${p.tipo === 'receita' ? 'rec' : ''}">${esc(din(p.valor))}</span>${botao}</div>`;
}

function itemOrcamento(i, editavel) {
  const c = cat(i.categoria), resta = i.limite - i.gasto;
  const classe = i.status === 'estourado' ? 'des' : i.status === 'atencao' ? 'ale' : '';
  return `<div class="item">${bolinha(c.icone, c.cor)}<div class="meio"><span>${esc(nomeCat(i.categoria))}</span>${barra(i.p, classe)}<small class="${classe}">${esc(din(i.gasto))} de ${esc(din(i.limite))} · ${resta >= 0 ? 'restam ' + esc(din(resta)) : 'passou ' + esc(din(-resta))}</small></div>${editavel ? `<button class="bt mini" ${acao('orcamento', i.categoria)}>Editar</button>` : ''}</div>`;
}

/* ---------- Visão geral ---------- */
function telaInicio() {
  const r = D.resumoMes(db, ui.mes), hj = D.hoje();
  const atual = D.mesDe(hj), passado = ui.mes < atual, agora = ui.mes === atual;
  const contas = db.contas.filter(c => !c.arquivada);
  const cartoes = db.cartoes.filter(c => !c.arquivado);
  // no mês atual, o que vence nos próximos dias; nos outros, o que está em aberto daquele mês
  const pend = agora ? D.pendencias(db, hj, 15)
    : D.pendencias(db, hj, D.diasEntre(hj, D.dataNoMes(ui.mes, 31))).filter(p => D.mesDe(p.data) === ui.mes);
  const mesNome = nomeMes(ui.mes).toLowerCase();
  const saldos = agora
    ? numero('Saldo atual', din(D.saldoTotal(db))) + numero('Previsto no fim do mês', din(D.saldoPrevisto(db, ui.mes)))
    : numero(passado ? 'Saldo no fim do mês' : 'Previsto no fim do mês', din(D.saldoTotalNoFim(db, ui.mes))) + numero('Resultado do mês', din(r.sobra), r.sobra < 0 ? 'des' : 'rec');
  const orc = D.orcamento(db, ui.mes);
  const grupos = dadosGrupo(ui.mes, 'despesa', 'categoria');
  const alertas = orc.itens.filter(i => i.status !== 'ok');
  const novo = !db.lancs.length;
  return `${topo('Visão geral', seletorMes() + olho())}
${novo ? `<section class="bloco" style="margin-bottom:14px"><h2>Comece por aqui</h2><p>Cadastre suas contas e cartões, depois lance receitas e despesas no botão +. Se preferir conhecer o app antes, carregue dados de exemplo.</p><div class="acoes"><button class="bt forte" ${acao('nova-conta')}>Nova conta</button><button class="bt" ${acao('novo-cartao')}>Novo cartão</button><button class="bt" ${acao('exemplo')}>Ver com dados de exemplo</button></div></section>` : ''}
<div class="numeros">${saldos}${numero('Receitas do mês', din(r.receitas), 'rec')}${numero('Despesas do mês', din(r.despesas), 'des')}</div>
<div class="grade duas"><div class="coluna">
${bloco(agora ? 'Contas a pagar e receber' : `Em aberto em ${mesNome}`, pend.length ? pend.slice(0, 6).map(linhaPendencia).join('') + (pend.length > 6 ? `<p class="pequeno sua">e mais ${pend.length - 6}…</p>` : '') : vazio(agora ? 'Nada pendente nos próximos 15 dias.' : `Nada em aberto em ${mesNome}.`))}
${bloco('Despesas por categoria', rosca(grupos.slice(0, 8), grupos.slice(0, 8).reduce((a, g) => a + g.total, 0)), `<button class="link" ${acao('ir', 'relatorios')}>Relatórios</button>`)}
</div><div class="coluna">
${bloco(agora ? 'Contas' : passado ? `Contas no fim de ${mesNome}` : `Contas: previsto em ${mesNome}`, contas.map(c => `<div class="item">${bolinha('banco', c.cor)}<button class="meio" ${acao('ver-conta', c.id)}><span>${esc(c.nome)}</span></button><span class="valor">${esc(din(agora ? D.saldo(db, c.id) : D.saldoNoFim(db, c.id, ui.mes)))}</span></div>`).join('') || vazio('Nenhuma conta.'), `<button class="link" ${acao('ir', 'contas')}>Gerenciar</button>`)}
${bloco(`Faturas de ${mesNome}`, cartoes.map(c => { const f = D.fatura(db, c.id, ui.mes); return `<div class="item">${bolinha('cartao', c.cor)}<button class="meio" ${acao('ver-cartao', c.id, ui.mes)}><span>${esc(c.nome)}</span><small>${esc(f.status === 'vazia' ? 'Sem compras' : `Fatura ${f.status}`)} · vence ${esc(diaCurto(f.vence))}</small></button><span class="valor">${esc(din(f.total))}</span></div>`; }).join('') || vazio('Nenhum cartão cadastrado.'), `<button class="link" ${acao('ir', 'cartoes')}>Gerenciar</button>`)}
${bloco('Planejamento do mês', orc.itens.length ? `${barra(orc.gasto / orc.limite, orc.gasto > orc.limite ? 'des' : '')}<p class="pequeno sua" style="margin:0 0 6px">${esc(din(orc.gasto))} gastos de ${esc(din(orc.limite))} planejados</p>${alertas.length ? alertas.slice(0, 3).map(i => itemOrcamento(i)).join('') : '<p class="pequeno" style="margin:0">Todas as categorias dentro do limite.</p>'}` : vazio('Defina limites por categoria para acompanhar aqui.'), `<button class="link" ${acao('ir', 'planejamento')}>Abrir</button>`)}
</div></div>`;
}

/* ---------- Lançamentos ---------- */
function filtrados() {
  const q = A.semAcento(ui.busca);
  const lista = q ? db.lancs : D.lancsDoMes(db, ui.mes); // a busca olha todos os meses
  return lista.filter(l => {
    if (ui.fTipo && l.tipo !== ui.fTipo) return false;
    if (ui.fConta && l.conta !== ui.fConta && l.destino !== ui.fConta && l.cartao !== ui.fConta) return false;
    if (ui.fCat && D.catRaiz(db, l.categoria) !== ui.fCat && l.categoria !== ui.fCat) return false;
    if (ui.fStatus && (l.tipo === 'cartao' || l.pago !== (ui.fStatus === 'pago'))) return false;
    if (ui.fTag && !(l.tags || []).includes(ui.fTag)) return false;
    if (q && !A.semAcento(`${l.desc} ${l.categoria ? nomeCat(l.categoria) : ''} ${(l.tags || []).join(' ')} ${l.nota || ''}`).includes(q)) return false;
    return true;
  }).sort((a, b) => b.data.localeCompare(a.data) || b.id.length - a.id.length || b.id.localeCompare(a.id));
}

function calendario(lista) {
  const [y, m] = ui.mes.split('-').map(Number);
  const vazios = new Date(y, m - 1, 1).getDay();
  let h = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => `<b>${d}</b>`).join('') + '<span></span>'.repeat(vazios);
  for (let d = 1; d <= D.diasNoMes(ui.mes); d++) {
    const data = D.dataNoMes(ui.mes, d), do_ = lista.filter(l => l.data === data);
    h += `<button type="button" ${acao('dia', data)} aria-pressed="${ui.dia === data}" aria-label="${dataBR(data)}, ${do_.length} lançamentos" class="${data === D.hoje() ? 'hj' : ''}">${d}<span class="pontos">${do_.some(l => l.tipo === 'receita') ? '<i class="rec"></i>' : ''}${do_.some(l => l.tipo === 'despesa' || l.tipo === 'cartao') ? '<i></i>' : ''}</span></button>`;
  }
  return `<div class="calendario">${h}</div>`;
}

function listaLancamentos() {
  let lista = filtrados();
  const todos = lista;
  if (ui.calendario && ui.dia) lista = lista.filter(l => l.data === ui.dia);
  const sel = ui.selecao;
  const soma = lista.reduce((a, l) => a + (l.ignorado ? 0 : l.tipo === 'receita' ? l.valor : l.tipo === 'despesa' ? -l.valor : l.tipo === 'cartao' ? -D.sinalCartao(l) : 0), 0);
  let h = ui.calendario && !ui.busca ? calendario(todos) : '';
  if (sel) h += `<div class="lote"><b>${sel.size} selecionado(s)</b><button class="bt mini" ${acao('lote-todos')}>Todos</button><button class="bt mini" ${acao('lote-pago')}>Marcar pago</button><select data-lote-cat aria-label="Mudar categoria"><option value="">Mudar categoria…</option>${opcoesCategorias('despesa')}${opcoesCategorias('receita')}</select><button class="bt mini perigo" ${acao('lote-excluir')}>Excluir</button></div>`;
  let dia = '', visiveis = lista.slice(0, 300);
  for (const l of visiveis) {
    if (l.data !== dia) { dia = l.data; h += `<div class="dia"><span>${esc(new Date(dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }))}</span>${dia === D.hoje() ? '<span>Hoje</span>' : ''}</div>`; }
    h += linhaLanc(l, { selecionar: !!sel });
  }
  if (!lista.length) h += vazio('Nenhum lançamento encontrado.');
  else h += `<p class="pequeno sua" style="margin:12px 0 0">${lista.length} lançamento(s) · resultado ${esc(din(soma))}${lista.length > 300 ? ' · mostrando os 300 primeiros' : ''}</p>`;
  return h;
}

function opcoesCategorias(tipo, atual) {
  const cats = db.categorias.filter(c => c.tipo === tipo && (!c.arquivada || c.id === atual));
  const op = (c, prefixo = '') => `<option value="${c.id}" ${c.id === atual ? 'selected' : ''}>${prefixo}${esc(c.nome)}</option>`;
  return cats.filter(c => !c.pai).map(p => op(p) + cats.filter(c => c.pai === p.id).map(c => op(c, '— ')).join('')).join('');
}
const opcoes = (lista, atual) => lista.map(([v, r]) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(r)}</option>`).join('');

function telaLancamentos() {
  const contas = [['', 'Todas as contas'], ...db.contas.map(c => [c.id, c.nome]), ...db.cartoes.map(c => [c.id, c.nome])];
  const tags = D.todasTags(db);
  return `${topo('Lançamentos', seletorMes() + olho())}
<section class="bloco">
<div class="filtros">
<input type="search" data-filtro="busca" value="${esc(ui.busca)}" placeholder="Buscar em todos os meses" aria-label="Buscar">
<select data-filtro="fTipo" aria-label="Tipo">${opcoes([['', 'Todos os tipos'], ['receita', 'Receitas'], ['despesa', 'Despesas'], ['cartao', 'Cartão'], ['transferencia', 'Transferências'], ['pagamento', 'Pagamentos de fatura']], ui.fTipo)}</select>
<select data-filtro="fConta" aria-label="Conta ou cartão">${opcoes(contas, ui.fConta)}</select>
<select data-filtro="fCat" aria-label="Categoria"><option value="">Todas as categorias</option>${opcoesCategorias('despesa', ui.fCat)}${opcoesCategorias('receita', ui.fCat)}</select>
<select data-filtro="fStatus" aria-label="Situação">${opcoes([['', 'Pagos e pendentes'], ['pago', 'Pagos'], ['pendente', 'Pendentes']], ui.fStatus)}</select>
${tags.length ? `<select data-filtro="fTag" aria-label="Tag">${opcoes([['', 'Todas as tags'], ...tags.map(t => [t, '#' + t])], ui.fTag)}</select>` : ''}
</div>
<div class="acoes" style="margin-bottom:8px"><button class="bt mini" ${acao('calendario')} aria-pressed="${ui.calendario}">${ui.calendario ? 'Ver lista' : 'Ver calendário'}</button><button class="bt mini" ${acao('selecionar')}>${ui.selecao ? 'Cancelar seleção' : 'Selecionar vários'}</button><button class="bt mini" ${acao('foto')}>Lançar por foto</button><button class="bt mini" ${acao('importar')}>Importar planilha</button><button class="bt mini" ${acao('fatura')}>Importar fatura PDF</button><button class="bt mini" ${acao('exportar')}>Exportar</button></div>
<div id="lista">${listaLancamentos()}</div>
</section>`;
}

/* ---------- Contas ---------- */
const TIPOS_CONTA = [['corrente', 'Conta corrente'], ['poupanca', 'Poupança'], ['dinheiro', 'Dinheiro'], ['investimento', 'Investimentos'], ['outra', 'Outra']];
function telaContas() {
  const linha = c => `<div class="item">${bolinha('banco', c.cor)}<button class="meio" ${acao('ver-conta', c.id)}><span>${esc(c.nome)}</span><small>${esc((TIPOS_CONTA.find(t => t[0] === c.tipo) || [])[1] || '')}${c.somar ? '' : ' · fora do saldo total'}</small></button><span class="valor">${esc(din(D.saldo(db, c.id)))}</span><button class="bt mini" ${acao('editar-conta', c.id)}>Editar</button></div>`;
  const ativas = db.contas.filter(c => !c.arquivada), arq = db.contas.filter(c => c.arquivada);
  return `${topo('Contas', olho() + `<button class="bt" ${acao('transferir')}>${icone('troca')} Transferir</button><button class="bt forte" ${acao('nova-conta')}>Nova conta</button>`)}
<div class="numeros">${numero('Saldo total', din(D.saldoTotal(db)))}${numero('Previsto no fim do mês', din(D.saldoPrevisto(db, D.mesDe(D.hoje()))))}</div>
<div class="grade">${bloco('Minhas contas', ativas.map(linha).join('') || vazio('Nenhuma conta.'))}${arq.length ? bloco('Arquivadas', arq.map(linha).join('')) : ''}</div>`;
}

/* ---------- Cartões ---------- */
function telaCartoes() {
  const ativos = db.cartoes.filter(c => !c.arquivado), arq = db.cartoes.filter(c => c.arquivado);
  const botoes = `${olho()}<button class="bt forte" ${acao('novo-cartao')}>Novo cartão</button>`;
  const arquivados = arq.length ? bloco('Arquivados', arq.map(c => `<div class="item">${bolinha('cartao', c.cor)}<div class="meio"><span>${esc(c.nome)}</span></div><button class="bt mini" ${acao('editar-cartao', c.id)}>Editar</button></div>`).join('')) : '';
  if (!ativos.length) return `${topo('Cartões de crédito', botoes)}<div class="grade">${bloco('Nenhum cartão', vazio('Cadastre um cartão para controlar faturas, parcelas e limite.'))}${arquivados}</div>`;
  const c = D.acha(ativos, ui.cartao) || ativos[0];
  ui.cartao = c.id;
  const ym = ui.faturaMes || D.faturaPadrao(db, c.id);
  const f = D.fatura(db, c.id, ym), usado = D.limiteUsado(db, c.id);
  const status = { vazia: 'Sem compras', paga: 'Paga', vencida: 'Vencida', fechada: 'Fechada', futura: 'Futura', aberta: 'Aberta' }[f.status];
  const grupos = new Map();
  f.itens.forEach(l => { const k = D.catRaiz(db, l.categoria); grupos.set(k, (grupos.get(k) || 0) + D.sinalCartao(l)); });
  const dados = [...grupos].map(([k, total]) => ({ nome: cat(k).nome, cor: cat(k).cor, total })).filter(d => d.total > 0).sort((a, b) => b.total - a.total);
  return `${topo('Cartões de crédito', botoes)}
<div class="cartoes">${ativos.map(k => `<button class="plastico" ${acao('cartao', k.id)} aria-pressed="${k.id === c.id}" style="background:linear-gradient(135deg,${esc(k.cor)},#201e1d)"><span>${esc(k.nome)}</span><b>${esc(din(D.limiteUsado(db, k.id)))}</b><small>usado de ${esc(din(k.limite))}</small></button>`).join('')}</div>
<div class="grade duas"><div class="coluna">
<section class="bloco">
<header><div class="mes"><button class="bt icone" ${acao('fatura-mes', D.somaMes(ym, -1))} aria-label="Fatura anterior">${icone('esq')}</button><strong>${esc(nomeMes(ym))}</strong><button class="bt icone" ${acao('fatura-mes', D.somaMes(ym, 1))} aria-label="Próxima fatura">${icone('dir')}</button></div><span class="etiqueta">${status}</span></header>
<div class="numeros" style="grid-template-columns:repeat(2,minmax(0,1fr));margin:8px 0">${numero('Total da fatura', din(f.total))}${numero('Falta pagar', din(f.resta), f.resta ? 'des' : 'rec')}</div>
<p class="pequeno sua">Fecha em ${esc(dataBR(f.fecha))} · vence em ${esc(dataBR(f.vence))}</p>
<div class="acoes"><button class="bt forte" ${acao('pagar-fatura', c.id, ym)} ${f.resta ? '' : 'disabled'}>Pagar fatura</button><button class="bt" ${acao('compra-cartao', c.id, ym)}>Lançar compra</button><button class="bt" ${acao('fatura', c.id)}>Importar fatura PDF</button>${f.pagamentos.length ? `<button class="bt" ${acao('reabrir', c.id, ym)}>Reabrir</button>` : ''}<button class="bt" ${acao('editar-cartao', c.id)}>Editar cartão</button></div>
<p class="pequeno" style="margin:14px 0 0">Limite disponível: <b>${esc(din(c.limite - usado))}</b></p>${barra(c.limite ? usado / c.limite : 0, usado > c.limite * 0.8 ? 'ale' : '')}
</section>
${bloco('Fatura por categoria', rosca(dados, dados.reduce((a, d) => a + d.total, 0)))}
</div><div class="coluna">
${bloco('Compras da fatura', f.itens.map(l => linhaLanc(l, { data: true })).join('') || vazio('Nenhuma compra nesta fatura.'))}
${f.pagamentos.length ? bloco('Pagamentos', f.pagamentos.map(l => linhaLanc(l, { data: true })).join('')) : ''}
${arquivados}
</div></div>`;
}

/* ---------- Planejamento ---------- */
function telaPlanejamento() {
  const o = D.orcamento(db, ui.mes), r = D.resumoMes(db, ui.mes);
  const sem = D.agrupar(db, ui.mes, 'despesa', 'categoria').filter(g => !o.itens.some(i => D.catRaiz(db, i.categoria) === g.chave));
  const anterior = D.somaMes(ui.mes, -1);
  return `${topo('Planejamento', seletorMes() + olho())}
<div class="numeros">${numero('Planejado', din(o.limite))}${numero('Gasto no planejado', din(o.gasto), o.gasto > o.limite ? 'des' : '')}${numero('Disponível', din(o.limite - o.gasto), o.limite - o.gasto < 0 ? 'des' : 'rec')}${numero('Receitas do mês', din(r.receitas))}</div>
<div class="acoes" style="margin-bottom:14px"><button class="bt forte" ${acao('orcamento', '')}>Adicionar limite</button>${db.orcamentos[anterior] ? `<button class="bt" ${acao('copiar-orcamento', anterior)}>Copiar de ${esc(nomeMes(anterior))}</button>` : ''}</div>
<div class="grade duas">
${bloco('Limites por categoria', o.itens.map(i => itemOrcamento(i, true)).join('') || vazio('Nenhum limite neste mês.'))}
${bloco('Categorias sem limite', sem.map(g => `<div class="item">${bolinha(cat(g.chave).icone, cat(g.chave).cor)}<div class="meio"><span>${esc(cat(g.chave).nome)}</span><small>${esc(din(g.total))} gastos</small></div><button class="bt mini" ${acao('orcamento', g.chave)}>Definir limite</button></div>`).join('') || vazio('Nenhum gasto fora do planejamento.'))}
</div>`;
}

/* ---------- Objetivos ---------- */
function telaMetas() {
  const cartao = m => {
    const r = D.resumoMeta(m);
    const dica = !r.falta ? 'Objetivo alcançado!' : r.porMes ? `Guarde ${din(r.porMes)} por mês para chegar até ${nomeMes(m.prazo)}.` : m.prazo ? `Prazo encerrado. Faltam ${din(r.falta)}.` : `Faltam ${din(r.falta)}.`;
    return `<section class="bloco"><header><h2>${esc(m.nome)}</h2><button class="link" ${acao('editar-meta', m.id)}>Editar</button></header>
<p style="margin:0"><b style="font:600 24px var(--titulo)">${esc(din(r.guardado))}</b> <span class="sua">de ${esc(din(m.alvo))} · ${Math.floor(r.p * 100)}%</span></p>${barra(r.p, 'rec')}<p class="pequeno sua">${esc(dica)}</p>
<div class="acoes"><button class="bt forte" ${acao('aporte', m.id, 1)}>Guardar</button><button class="bt" ${acao('aporte', m.id, -1)} ${r.guardado > 0 ? '' : 'disabled'}>Retirar</button></div></section>`;
  };
  return `${topo('Objetivos', olho() + `<button class="bt forte" ${acao('nova-meta')}>Novo objetivo</button>`)}
<div class="grade duas">${db.metas.map(cartao).join('') || bloco('Nenhum objetivo', vazio('Crie um objetivo — reserva, viagem, casa — e acompanhe o progresso.'))}</div>`;
}

/* ---------- Relatórios ---------- */
function telaRelatorios() {
  const meses = [5, 4, 3, 2, 1, 0].map(k => D.somaMes(ui.mes, -k));
  const res = meses.map(m => D.resumoMes(db, m));
  const max = Math.max(1, ...res.flatMap(r => [r.receitas, r.despesas]));
  const grupos = dadosGrupo(ui.mes, ui.relTipo, ui.rel);
  const total = grupos.reduce((a, g) => a + g.total, 0);
  const r = res[5];

  // saldo realizado ao fim de cada mês
  const somadas = db.contas.filter(c => c.somar && !c.arquivada);
  const inicial = somadas.reduce((a, c) => a + c.inicial, 0);
  const saldoEm = fim => db.lancs.reduce((a, l) => {
    if (!l.pago || l.data > fim) return a;
    for (const c of somadas) {
      if (l.conta === c.id) a += l.tipo === 'receita' ? l.valor : -l.valor;
      if (l.destino === c.id) a += l.valor;
    }
    return a;
  }, inicial);
  const pts = meses.map(m => saldoEm(D.dataNoMes(m, 31)));
  const lo = Math.min(0, ...pts), hi = Math.max(1, ...pts);
  const xy = pts.map((v, i) => [i * 100 + 50, 130 - (v - lo) / (hi - lo || 1) * 110]);

  return `${topo('Relatórios', seletorMes() + olho() + `<button class="bt" ${acao('exportar-mes')}>Exportar</button>`)}
<div class="numeros">${numero('Receitas', din(r.receitas), 'rec')}${numero('Despesas', din(r.despesas), 'des')}${numero('Resultado', din(r.sobra), r.sobra < 0 ? 'des' : 'rec')}${numero('Economia', r.receitas ? Math.round(r.sobra / r.receitas * 100) + '%' : '—')}</div>
<div class="grade duas"><div class="coluna">
<section class="bloco">
${abas('rel-tipo', ui.relTipo, [['despesa', 'Despesas'], ['receita', 'Receitas']])}
${abas('rel', ui.rel, [['categoria', 'Categoria'], ['subcategoria', 'Subcategoria'], ['conta', 'Conta/cartão'], ['tag', 'Tag']])}
${rosca(grupos, total)}
${ui.rel === 'tag' && total ? '<p class="pequeno sua">Um lançamento com várias tags aparece em cada uma delas.</p>' : ''}
</section>
</div><div class="coluna">
${bloco('Receitas x despesas', `<div class="colunas">${meses.map((m, i) => `<button type="button" ${acao('ir-mes', m)} aria-pressed="${m === ui.mes}" aria-label="${esc(nomeMes(m))}: receitas ${esc(din(res[i].receitas))}, despesas ${esc(din(res[i].despesas))}" title="${esc(nomeMes(m))}\nReceitas ${esc(din(res[i].receitas))}\nDespesas ${esc(din(res[i].despesas))}"><span class="par"><i style="height:${res[i].receitas / max * 100}%"></i><i style="height:${res[i].despesas / max * 100}%"></i></span>${esc(mesCurto(m))}</button>`).join('')}</div><div class="legenda"><span><i style="background:var(--receita)"></i>Receitas</span><span><i style="background:var(--despesa)"></i>Despesas</span></div>`)}
${bloco('Evolução do saldo', `<svg class="linha-svg" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Saldo ao fim de cada mês"><polyline fill="none" stroke="var(--destaque)" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${xy.map(p => p.join(',')).join(' ')}"/>${xy.map((p, i) => `<rect x="${p[0] - 4}" y="${p[1] - 4}" width="8" height="8" fill="var(--destaque)"><title>${esc(nomeMes(meses[i]))}: ${esc(din(pts[i]))}</title></rect>`).join('')}</svg><div class="legenda" style="justify-content:space-between">${meses.map((m, i) => `<span>${esc(mesCurto(m))}<br><b>${esc(db.ajustes.ocultar ? '••' : (pts[i] / 100).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }))}</b></span>`).join('')}</div>`)}
</div></div>
<p class="pequeno sua">Compras no cartão contam no mês de vencimento da fatura. Transferências, pagamentos de fatura e lançamentos ignorados ficam de fora.</p>`;
}

/* ---------- Categorias e tags ---------- */
function telaCategorias() {
  const linha = c => `<div class="item" style="${c.pai ? 'padding-left:28px' : ''}">${bolinha(c.icone, c.cor)}<div class="meio"><span>${esc(c.nome)}</span>${c.arquivada ? '<small>arquivada</small>' : ''}</div><button class="bt mini" ${acao('editar-categoria', c.id)}>Editar</button></div>`;
  const grupo = tipo => db.categorias.filter(c => c.tipo === tipo && !c.pai && (ui.arqCats || !c.arquivada)).map(p => linha(p) + db.categorias.filter(c => c.pai === p.id && (ui.arqCats || !c.arquivada)).map(linha).join('')).join('');
  const tags = D.todasTags(db);
  return `${topo('Categorias e tags', `<button class="bt" ${acao('arq-cats')}>${ui.arqCats ? 'Esconder' : 'Mostrar'} arquivadas</button><button class="bt forte" ${acao('nova-categoria')}>Nova categoria</button>`)}
<div class="grade duas">${bloco('Despesas', grupo('despesa'))}<div class="coluna">${bloco('Receitas', grupo('receita'))}
${bloco('Tags', tags.map(t => `<div class="item"><div class="meio"><span>#${esc(t)}</span></div><button class="bt mini" ${acao('editar-tag', t)}>Editar</button></div>`).join('') || vazio('As tags aparecem aqui quando você as usa em um lançamento.'))}</div></div>`;
}

/* ---------- Ajustes e menu ---------- */
function telaAjustes() {
  return `${topo('Ajustes')}
<div class="grade duas">
${bloco('Aparência', `<label class="campo"><span>Tema</span><select data-ajuste="tema">${opcoes([['auto', 'Seguir o aparelho'], ['claro', 'Claro'], ['escuro', 'Escuro']], db.ajustes.tema)}</select></label>
<label class="marca-op"><input type="checkbox" data-ajuste="ocultar" ${db.ajustes.ocultar ? 'checked' : ''}> Ocultar valores</label>`)}
${bloco('Lembretes', `<label class="marca-op"><input type="checkbox" data-ajuste="avisar" ${db.ajustes.avisar ? 'checked' : ''}> Avisar sobre contas vencendo</label><p class="pequeno sua">O aviso aparece quando você abre o app (uma vez por dia). Sem servidor, não há notificação com o app fechado.</p>`)}
${Conta.ligada ? bloco('Sua conta', `<p>${esc(Conta.email)}</p><p class="pequeno sua" id="estado-nuvem">${esc(Conta.estado)}</p><div class="acoes"><button class="bt" ${acao('sincronizar')}>Sincronizar agora</button><button class="bt" ${acao('trocar-senha')}>Trocar senha</button><button class="bt perigo" ${acao('sair')}>Sair</button></div>`) : ''}
${bloco('Seus dados', `<p class="pequeno sua">${Conta.ligada ? 'Ficam neste aparelho e na sua conta na nuvem. Vale a pena baixar um backup de vez em quando.' : 'Tudo fica somente neste navegador. Faça backups com frequência: limpar os dados do navegador apaga os registros.'}</p><div class="acoes"><button class="bt forte" ${acao('backup')}>Baixar backup</button><button class="bt" ${acao('restaurar')}>Restaurar backup</button><button class="bt" ${acao('importar')}>Importar planilha</button><button class="bt" ${acao('exportar-tudo')}>Exportar tudo</button></div>`)}
${bloco('Leitura de foto com IA', `<p class="pequeno sua">Preenche o lançamento a partir da foto de um comprovante. Usa o Claude, da Anthropic, com a sua chave de API (serviço pago).</p><div class="acoes"><button class="bt" ${acao('chave-ia')}>Configurar chave</button></div>`)}
${bloco('Recomeçar', `<div class="acoes"><button class="bt" ${acao('exemplo')}>Carregar dados de exemplo</button><button class="bt perigo" ${acao('apagar')}>Apagar tudo</button></div>`)}
</div>`;
}

const SECOES = [
  ['inicio', 'Visão geral', 'casa', telaInicio], ['lancamentos', 'Lançamentos', 'lista', telaLancamentos], ['contas', 'Contas', 'banco', telaContas],
  ['cartoes', 'Cartões', 'cartao', telaCartoes], ['planejamento', 'Planejamento', 'alvo', telaPlanejamento], ['metas', 'Objetivos', 'meta', telaMetas],
  ['relatorios', 'Relatórios', 'grafico', telaRelatorios], ['categorias', 'Categorias e tags', 'etiqueta', telaCategorias], ['ajustes', 'Ajustes', 'engrenagem', telaAjustes]
];
function telaMais() {
  return `${topo('Mais')}<section class="bloco">${SECOES.slice(2).filter(s => s[0] !== 'planejamento').map(([id, nome, ic]) => `<div class="item">${icone(ic)}<button class="meio" ${acao('ir', id)}><span>${esc(nome)}</span></button>${icone('dir')}</div>`).join('')}</section>${Conta.ligada ? `<section class="bloco" style="margin-top:14px"><div class="item">${icone('sair')}<button class="meio" ${acao('sair')}><span class="des">Sair da conta</span><small>${esc(Conta.email)}</small></button></div></section>` : ''}`;
}
