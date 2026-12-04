/* Monteiro Finanças — utilidades de interface, estado e persistência */
'use strict';
const D = window.Dados, A = window.Arquivos;
const CHAVE_BASE = 'caderneta.v2';
// com login, cada conta tem a sua própria chave (ver conta.js)
let chaveDados = CHAVE_BASE;

const TRACOS = {
  casa: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  pontos: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
  banco: '<path d="M3 10 12 4l9 6M4 10h16M6 10v8M10 10v8M14 10v8M18 10v8M3 20h18"/>',
  cartao: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  grafico: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>',
  meta: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  etiqueta: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  fechado: '<path d="m3 3 18 18M10 5.2A9 9 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6 6.6A17 17 0 0 0 2 12s4 7 10 7a9 9 0 0 0 4-1"/>',
  esq: '<path d="m15 5-7 7 7 7"/>', dir: '<path d="m9 5 7 7-7 7"/>',
  certo: '<path d="m5 12 5 5 9-10"/>',
  troca: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  xis: '<path d="M6 6l12 12M18 6 6 18"/>',
  sair: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
  talher: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M18 3c-3 1-4 4-4 9h4v9"/>',
  carrinho: '<path d="M3 4h2l2 12h11l2-8H6"/><circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  carro: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2M7 17h10M3 12h18"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
  saude: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  livro: '<path d="M12 6c-2-2-5-2-9-1v14c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zv14"/>',
  estrela: '<path d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.500l6.300-.7z"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M8 3l4 3 4-3"/>',
  sacola: '<path d="M5 8h14l-1 13H6zM9 10V6a3 3 0 0 1 6 0v4"/>',
  maleta: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>',
  notebook: '<rect x="5" y="5" width="14" height="10" rx="1"/><path d="M2 19h20"/>'
};
const icone = (n, extra = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${TRACOS[n] || TRACOS.etiqueta}</svg>`;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl = c => NF.format(c / 100);
/* respeita o botão "ocultar valores" */
const din = c => (db.ajustes.ocultar ? 'R$ ••••' : brl(c));
const nomeMes = ym => { const [y, m] = ym.split('-').map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
const mesCurto = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); };
const dataBR = d => d.split('-').reverse().join('/');
const diaCurto = d => d.slice(8) + '/' + d.slice(5, 7);

/* ---------- estado ---------- */
let db;
let falhouLer = false;
function carregar() {
  let bruto = null;
  try { bruto = localStorage.getItem(chaveDados); } catch (e) { /* armazenamento bloqueado */ }
  if (bruto) {
    try { return D.validar(JSON.parse(bruto)); } catch (e) {
      // não sobrescreve dados que não conseguiu ler
      falhouLer = true;
      try { localStorage.setItem(chaveDados + '.recuperar', bruto); } catch (_) { /* sem espaço */ }
    }
  }
  return D.novoBanco();
}
function salvar() {
  const novo = JSON.stringify(db);
  try {
    if (localStorage.getItem(chaveDados) === novo) return;
    localStorage.setItem(chaveDados, novo);
  } catch (e) { return avisar('Não foi possível salvar neste navegador. Faça um backup em Ajustes.'); }
  Conta.alterou();
}

const ui = {
  tela: 'inicio', mes: D.mesDe(D.hoje()),
  busca: '', fTipo: '', fConta: '', fCat: '', fStatus: '', fTag: '', calendario: false, dia: '', selecao: null,
  cartao: '', faturaMes: '', rel: 'categoria', relTipo: 'despesa', arqCats: false
};

/* aplica uma mudança, salva e redesenha */
function mudar(fn) {
  const r = fn ? fn() : undefined;
  D.gerarFixas(db, D.somaMes(ui.mes > D.mesDe(D.hoje()) ? ui.mes : D.mesDe(D.hoje()), 12));
  salvar();
  desenhar();
  return r;
}

let relogio;
function avisar(texto, desfazer) {
  const el = document.getElementById('aviso');
  el.innerHTML = `<div><span>${esc(texto)}</span>${desfazer ? '<button type="button">Desfazer</button>' : ''}</div>`;
  if (desfazer) el.querySelector('button').onclick = () => { el.innerHTML = ''; desfazer(); };
  // dentro de um diálogo aberto o aviso precisa estar na mesma camada
  const folha = document.getElementById('folha');
  (folha.open ? folha : document.body).appendChild(el);
  clearTimeout(relogio);
  relogio = setTimeout(() => { el.innerHTML = ''; }, desfazer ? 6000 : 3000);
}
/* executa uma ação destrutiva oferecendo "Desfazer" */
function comDesfazer(texto, fn) {
  const antes = JSON.stringify(db);
  mudar(fn);
  avisar(texto, () => { db = D.validar(JSON.parse(antes)); mudar(); });
}

function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
