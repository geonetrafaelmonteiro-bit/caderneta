/* Monteiro Finanças — navegação, eventos e inicialização */
'use strict';

const app = document.getElementById('app');
const temaEscuro = matchMedia('(prefers-color-scheme: dark)');

function aplicarTema() {
  const t = db.ajustes.tema;
  const escuro = t === 'escuro' || (t === 'auto' && temaEscuro.matches);
  document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
}

/* antes de entrar ainda não há preferências salvas */
function aplicarTemaPadrao() {
  document.documentElement.dataset.tema = temaEscuro.matches ? 'escuro' : 'claro';
}

function menu() {
  const b = (id, nome, ic, classe = '') => {
    const ativo = ui.tela === id || (id === 'mais' && !['inicio', 'lancamentos', 'planejamento'].includes(ui.tela));
    return `<button class="${classe}" ${acao('ir', id)} ${ativo ? 'aria-current="page"' : ''}>${icone(ic)}<span>${esc(nome)}</span></button>`;
  };
  const novo = `<button class="novo" ${acao('novo')} aria-label="Novo lançamento"><span class="bola">${icone('mais')}</span><span>Novo<span class="so-largo">&nbsp;lançamento</span></span></button>`;
  const largo = SECOES.map(([id, nome, ic]) => b(id, nome, ic, ['inicio', 'lancamentos', 'planejamento'].includes(id) ? '' : 'so-largo'));
  const sair = Conta.ligada ? `<button class="so-largo sair" ${acao('sair')}>${icone('sair')}<span>Sair</span></button>` : '';
  // celular: Início · Lançamentos · [+] · Planejamento · Mais
  return `<nav class="menu" aria-label="Principal"><span class="marca">Monteiro Finanças</span>${largo[0]}${largo[1]}${novo}${largo.slice(2).join('')}${b('mais', 'Mais', 'pontos', 'so-estreito')}${sair}</nav>`;
}

function desenhar() {
  aplicarTema();
  const tela = ui.tela === 'mais' ? telaMais : (SECOES.find(s => s[0] === ui.tela) || SECOES[0])[3];
  const ativo = document.activeElement && app.contains(document.activeElement) ? document.activeElement : null;
  const marcaFoco = ativo && ativo.dataset.acao ? `[data-acao="${ativo.dataset.acao}"]${ativo.dataset.a !== undefined ? `[data-a="${CSS.escape(ativo.dataset.a)}"]` : ''}` : null;
  app.innerHTML = `<main id="conteudo">${tela()}</main>${menu()}`;
  if (marcaFoco) app.querySelector(marcaFoco)?.focus({ preventScroll: true });
}

function ir(tela) {
  ui.tela = tela; ui.selecao = null; ui.dia = '';
  history.replaceState(null, '', '#' + tela);
  desenhar();
  scrollTo(0, 0);
}

const ACOES = {
  ir: a => ir(a),
  novo: () => {
    const inicial = {};
    if (ui.tela === 'cartoes' && ui.cartao) Object.assign(inicial, { tipo: 'cartao', cartao: ui.cartao });
    formLanc(inicial);
  },
  mes: a => mudar(() => { ui.mes = D.somaMes(ui.mes, Number(a)); ui.dia = ''; ui.selecao?.clear(); }),
  'ir-mes': a => mudar(() => { ui.mes = a; }),
  ocultar: () => mudar(() => { db.ajustes.ocultar = !db.ajustes.ocultar; }),
  'abrir-lanc': id => formLanc({ id }),
  pago: id => mudar(() => { const l = D.acha(db.lancs, id); l.pago = !l.pago; avisar(l.pago ? (l.tipo === 'receita' ? 'Marcado como recebido' : 'Marcado como pago') : 'Marcado como pendente'); }),
  calendario: () => { ui.calendario = !ui.calendario; ui.dia = ''; desenhar(); },
  dia: d => { ui.dia = ui.dia === d ? '' : d; desenhar(); },
  selecionar: () => { ui.selecao = ui.selecao ? null : new Set(); desenhar(); },
  'lote-todos': () => { const v = filtrados().filter(l => !ui.dia || l.data === ui.dia).slice(0, 300); const tudo = v.every(l => ui.selecao.has(l.id)); ui.selecao = new Set(tudo ? [] : v.map(l => l.id)); desenhar(); },
  'lote-pago': () => {
    const ids = [...ui.selecao];
    if (!ids.length) return avisar('Selecione ao menos um lançamento.');
    comDesfazer('Marcados como pagos', () => { ids.forEach(id => { const l = D.acha(db.lancs, id); if (l && l.tipo !== 'cartao') l.pago = true; }); ui.selecao = null; });
  },
  'lote-excluir': () => {
    const ids = [...ui.selecao];
    if (!ids.length) return avisar('Selecione ao menos um lançamento.');
    perguntar('Excluir selecionados', `Excluir ${ids.length} lançamento(s)?`, [['sim', 'Excluir', 'perigo']], () => comDesfazer(`${ids.length} lançamento(s) excluído(s)`, () => { ids.forEach(id => D.excluir(db, id)); ui.selecao = null; }));
  },
  importar: () => formImportar(),
  foto: () => formFoto(),
  'chave-ia': () => formChaveIA(),
  fatura: id => formFatura(id),
  exportar: () => {
    // exatamente o que está na lista: filtros, busca e dia do calendário
    const lista = filtrados().filter(l => !(ui.calendario && ui.dia) || l.data === ui.dia);
    const periodo = ui.busca ? `Busca: ${ui.busca}` : ui.calendario && ui.dia ? dataBR(ui.dia) : nomeMes(ui.mes);
    const filtrado = ui.fTipo || ui.fConta || ui.fCat || ui.fStatus || ui.fTag;
    formExportar(lista, periodo + (filtrado ? ' (com filtros)' : ''), ui.busca ? 'busca' : ui.mes);
  },
  'exportar-mes': () => formExportar(D.lancsDoMes(db, ui.mes), nomeMes(ui.mes), ui.mes),
  // sem as ocorrências fixas que ainda vão acontecer além do mês atual
  'exportar-tudo': () => formExportar(db.lancs.filter(l => D.competencia(l) <= D.somaMes(D.mesDe(D.hoje()), 1) || !D.acha(db.series, l.serie)), 'Todos os lançamentos', 'completo'),
  backup: () => baixar(`monteiro-financas-backup-${D.hoje()}.json`, JSON.stringify(db), 'application/json'),
  restaurar: () => formRestaurar(),
  exemplo: () => {
    const carregarExemplo = () => comDesfazer('Dados de exemplo carregados', () => { const aj = db.ajustes; db = D.exemplo(); db.ajustes = aj; ui.cartao = ''; ui.faturaMes = ''; });
    if (!db.lancs.length) return carregarExemplo();
    perguntar('Carregar exemplo', 'Seus dados atuais serão substituídos. Faça um backup antes, se quiser mantê-los.', [['sim', 'Substituir', 'perigo']], carregarExemplo);
  },
  sincronizar: () => Conta.sincronizarAgora(),
  'trocar-senha': () => Conta.trocarSenha(),
  sair: () => perguntar('Sair da conta', 'Os dados continuam salvos na nuvem. Neste aparelho eles são apagados, junto com a chave de IA, se houver. Para voltar, entre de novo com e-mail e senha.', [['sim', 'Sair', 'forte']], () => Conta.sair()),
  apagar: () => perguntar('Apagar tudo', `Todas as contas, cartões, lançamentos, limites e objetivos serão apagados${Conta.ligada ? ', também da sua conta na nuvem' : ''}.`, [['sim', 'Apagar tudo', 'perigo']], () => comDesfazer('Dados apagados', () => { db = D.novoBanco(); ui.cartao = ''; ui.faturaMes = ''; })),
  'nova-conta': () => formConta(),
  'editar-conta': id => formConta(id),
  'ver-conta': id => { Object.assign(ui, { fConta: id, fTipo: '', fCat: '', fStatus: '', fTag: '', busca: '' }); ir('lancamentos'); },
  transferir: () => formLanc({ tipo: 'transferencia' }),
  'novo-cartao': () => formCartao(),
  'editar-cartao': id => formCartao(id),
  'ver-cartao': (id, ym) => { ui.cartao = id; ui.faturaMes = ym || ''; ir('cartoes'); },
  cartao: id => { ui.cartao = id; ui.faturaMes = ''; desenhar(); },
  'fatura-mes': m => mudar(() => { ui.faturaMes = m; D.gerarFixas(db, m); }),
  'pagar-fatura': (id, ym) => formPagarFatura(id, ym),
  reabrir: (id, ym) => perguntar('Reabrir fatura', 'Os pagamentos desta fatura serão removidos e o saldo volta para a conta.', [['sim', 'Reabrir', 'forte']], () => comDesfazer('Fatura reaberta', () => D.reabrirFatura(db, id, ym))),
  'compra-cartao': (id, ym) => formLanc({ tipo: 'cartao', cartao: id, fatura: ym === D.faturaDe(D.acha(db.cartoes, id), D.hoje()) ? undefined : ym }),
  orcamento: id => formOrcamento(id),
  'copiar-orcamento': de => mudar(() => { D.copiarOrcamento(db, de, ui.mes); avisar('Limites copiados'); }),
  'nova-meta': () => formMeta(),
  'editar-meta': id => formMeta(id),
  aporte: (id, s) => formAporte(id, Number(s)),
  'rel-tipo': t => { ui.relTipo = t; desenhar(); },
  rel: t => { ui.rel = t; desenhar(); },
  'nova-categoria': () => formCategoria(),
  'editar-categoria': id => formCategoria(id),
  'arq-cats': () => { ui.arqCats = !ui.arqCats; desenhar(); },
  'editar-tag': t => formTag(t)
};

app.addEventListener('click', e => {
  if (!db) return; // tela de login
  const el = e.target.closest('[data-acao]');
  if (el && !el.disabled) ACOES[el.dataset.acao]?.(el.dataset.a, el.dataset.b);
});

// a busca redesenha só a lista, para não perder o foco do teclado
app.addEventListener('input', e => {
  if (e.target.dataset.filtro !== 'busca') return;
  ui.busca = e.target.value; ui.selecao?.clear();
  document.getElementById('lista').innerHTML = listaLancamentos();
});

app.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.filtro && el.dataset.filtro !== 'busca') { ui[el.dataset.filtro] = el.value; ui.selecao?.clear(); desenhar(); }
  else if (el.dataset.sel) {
    el.checked ? ui.selecao.add(el.dataset.sel) : ui.selecao.delete(el.dataset.sel);
    document.getElementById('lista').innerHTML = listaLancamentos();
  } else if (el.hasAttribute('data-lote-cat') && el.value) {
    const alvo = D.acha(db.categorias, el.value);
    const ids = [...ui.selecao].filter(id => { const l = D.acha(db.lancs, id); return l && (alvo.tipo === 'receita' ? l.tipo === 'receita' : l.tipo === 'despesa' || l.tipo === 'cartao'); });
    if (!ids.length) { el.value = ''; return avisar('Nenhum selecionado aceita essa categoria.'); }
    comDesfazer(`Categoria alterada em ${ids.length}`, () => { ids.forEach(id => { D.acha(db.lancs, id).categoria = alvo.id; }); ui.selecao = null; });
  } else if (el.dataset.ajuste === 'tema') mudar(() => { db.ajustes.tema = el.value; });
  else if (el.dataset.ajuste === 'ocultar') mudar(() => { db.ajustes.ocultar = el.checked; });
  else if (el.dataset.ajuste === 'avisar') ligarAvisos(el.checked);
});

async function ligarAvisos(ligar) {
  if (ligar) {
    const ok = 'Notification' in window && (await Notification.requestPermission()) === 'granted';
    if (!ok) { avisar('O navegador não permitiu notificações.'); return desenhar(); }
  }
  mudar(() => { db.ajustes.avisar = ligar; db.ajustes.avisadoEm = ''; });
  lembrar();
}
function lembrar() {
  const hj = D.hoje();
  if (!db.ajustes.avisar || db.ajustes.avisadoEm === hj || !('Notification' in window) || Notification.permission !== 'granted') return;
  const venc = D.pendencias(db, hj, 2).filter(p => p.tipo !== 'receita');
  if (!venc.length) return;
  const corpo = venc.slice(0, 4).map(p => `${p.desc} — ${diaCurto(p.data)}`).join('\n');
  navigator.serviceWorker?.ready.then(r => r.showNotification(`${venc.length} conta(s) a pagar`, { body: corpo, icon: 'icons/icon-192.png' })).catch(() => {});
  db.ajustes.avisadoEm = hj;
  salvar();
}

temaEscuro.addEventListener('change', () => { if (db) desenhar(); });
// outra aba alterou os dados
addEventListener('storage', e => { if (db && e.key === chaveDados) { db = carregar(); desenhar(); } });

const inicialTela = location.hash.slice(1);
if (SECOES.some(s => s[0] === inicialTela) || inicialTela === 'mais') ui.tela = inicialTela;

function mostrarApp() {
  D.gerarFixas(db, D.somaMes(D.mesDe(D.hoje()), 12));
  desenhar();
  if (falhouLer) avisar('Não consegui ler os dados salvos. Uma cópia foi guardada neste navegador.');
}
if (Conta.ligada) {
  aplicarTemaPadrao();
  Conta.iniciar(mostrarApp);
} else {
  db = carregar();
  mostrarApp();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(() => { if (db) lembrar(); }).catch(() => {}));
}
