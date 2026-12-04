/* Monteiro Finanças — formulários (abertos no <dialog>) */
'use strict';

const folha = document.getElementById('folha');

/* abre o diálogo; aoSalvar recebe os campos e pode lançar Error com a mensagem */
function abrirFolha(titulo, corpo, { aoSalvar, rotulo = 'Salvar', extras = '' } = {}) {
  soltarAviso(); // senão o innerHTML abaixo apagaria o elemento
  folha.innerHTML = `<div class="folha-corpo"><header><h2 id="folha-titulo">${esc(titulo)}</h2><button type="button" class="bt icone" data-fechar aria-label="Fechar">${icone('xis')}</button></header>
<form novalidate>${corpo}<p class="erro" role="alert"></p><div class="acoes">${aoSalvar ? `<button type="submit" class="bt forte" style="flex:1">${esc(rotulo)}</button>` : ''}${extras}</div></form></div>`;
  const form = folha.querySelector('form');
  folha.querySelector('[data-fechar]').onclick = fecharFolha;
  form.onsubmit = e => {
    e.preventDefault();
    if (!aoSalvar) return;
    const antes = JSON.stringify(db);
    try {
      const msg = aoSalvar(Object.fromEntries(new FormData(form)), form);
      fecharFolha();
      mudar();
      if (msg) avisar(msg);
    } catch (erro) {
      db = D.validar(JSON.parse(antes));
      form.querySelector('.erro').textContent = erro.message;
    }
  };
  if (!folha.open) folha.showModal();
  return form;
}
function soltarAviso() { document.body.appendChild(document.getElementById('aviso')); }
function fecharFolha() {
  soltarAviso();
  folha.close();
}
folha.addEventListener('close', () => { if (!folha.open) soltarAviso(); });
folha.addEventListener('click', e => { if (e.target === folha) fecharFolha(); });

/* confirmação com botões; opcoes: [[valor, rótulo, classe]] */
function perguntar(titulo, texto, lista, escolher) {
  abrirFolha(titulo, `<p>${esc(texto)}</p>`, { extras: lista.map(([v, r, c = '']) => `<button type="button" class="bt ${c}" data-escolha="${v}" style="flex:1">${esc(r)}</button>`).join('') });
  folha.querySelectorAll('[data-escolha]').forEach(b => { b.onclick = () => { fecharFolha(); escolher(b.dataset.escolha); }; });
}

const campo = (rotulo, controle) => `<label class="campo"><span>${esc(rotulo)}</span>${controle}</label>`;
const texto = (nome, valor = '', extra = '') => `<input type="text" name="${nome}" value="${esc(valor)}" maxlength="80" ${extra}>`;
const dinheiro = (nome, centavos, extra = '') => `<input type="text" name="${nome}" inputmode="decimal" value="${centavos ? (centavos / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00" autocomplete="off" ${extra}>`;
const marca = (nome, rotulo, ligado) => `<label class="marca-op"><input type="checkbox" name="${nome}" ${ligado ? 'checked' : ''}> ${esc(rotulo)}</label>`;
const selecao = (nome, itens, extra = '') => `<select name="${nome}" ${extra}>${itens}</select>`;
const cor = (valor) => `<input type="color" name="cor" value="${esc(valor)}">`;
function lerValor(t, { zero = false, negativo = false } = {}) {
  const v = A.centavos(t || (zero ? '0' : ''));
  if (v === null || (!zero && v === 0) || (!negativo && v < 0) || Math.abs(v) > 1e13) throw new Error('Informe um valor válido, como 1.234,56.');
  return v;
}
const obrigatorio = (t, msg) => { const s = (t || '').trim(); if (!s) throw new Error(msg); return s; };
const contasAtivas = atual => db.contas.filter(c => !c.arquivada || c.id === atual).map(c => [c.id, c.nome]);
const cartoesAtivos = atual => db.cartoes.filter(c => !c.arquivado || c.id === atual).map(c => [c.id, c.nome]);

/* ---------- lançamento ---------- */
function formLanc(inicial = {}) {
  const original = inicial.id ? D.acha(db.lancs, inicial.id) : null;
  if (original && original.tipo === 'pagamento') {
    return perguntar('Pagamento de fatura', `${brl(original.valor)} em ${dataBR(original.data)}, pela conta ${nomeConta(original.conta)}.`, [['excluir', 'Excluir pagamento', 'perigo']], () => comDesfazer('Pagamento excluído', () => D.excluir(db, original.id)));
  }
  // rascunho preservado ao trocar o tipo
  const r = original
    ? { ...original, tags: (original.tags || []).join(', ') }
    : { tipo: 'despesa', data: D.hoje(), pago: true, tags: '', repetir: 'nao', parcelas: 2, freq: 'mensal', ...inicial };

  function desenharForm() {
    const t = r.tipo, ehCartao = t === 'cartao', transf = t === 'transferencia';
    const catTipo = t === 'receita' ? 'receita' : 'despesa';
    const contas = contasAtivas(r.conta);
    const meses = ehCartao ? [-2, -1, 0, 1, 2, 3].map(k => D.somaMes(r.fatura || D.mesDe(D.hoje()), k)) : [];
    const tipos = original
      ? ''
      : `<div class="abas">${[['despesa', 'Despesa'], ['receita', 'Receita'], ['cartao', 'Cartão'], ['transferencia', 'Transferir']].map(([v, n]) => `<button type="button" data-tipo="${v}" aria-pressed="${v === t}">${n}</button>`).join('')}</div>`;
    const semCartao = ehCartao && !cartoesAtivos(r.cartao).length;
    const corpo = `${r.aviso ? `<p class="aviso-foto">${esc(r.aviso)}</p>` : original ? '' : '<div class="acoes" style="margin-bottom:12px"><button type="button" class="bt" data-foto style="flex:1">Preencher com uma foto</button></div>'}
${tipos}
${semCartao ? '<p>Cadastre um cartão em <b>Cartões</b> para lançar compras no crédito.</p>' : ''}
<div class="valorzao">${campo(r.repetir === 'parcelada' && !original ? 'Valor total da compra' : 'Valor', dinheiro('valor', r.valor))}</div>
${campo('Descrição', texto('desc', r.desc, 'list="descs" autocomplete="off"') + `<datalist id="descs">${[...new Set(db.lancs.filter(l => l.tipo === t).map(l => l.desc))].slice(-60).map(d => `<option value="${esc(d)}">`).join('')}</datalist>`)}
<div class="dupla">${campo(ehCartao ? 'Data da compra' : 'Data', `<input type="date" name="data" value="${esc(r.data)}">`)}
${transf ? campo('De', selecao('conta', opcoes(contas, r.conta))) : campo('Categoria', selecao('categoria', opcoesCategorias(catTipo, r.categoria)))}</div>
${transf ? campo('Para', selecao('destino', opcoes(contas, r.destino || (contas[1] || [])[0]))) : ''}
${ehCartao ? `<div class="dupla">${campo('Cartão', selecao('cartao', opcoes(cartoesAtivos(r.cartao), r.cartao)))}${campo('Fatura', selecao('fatura', `${original ? '' : '<option value="">Automática pela data</option>'}${opcoes(meses.map(m => [m, nomeMes(m)]), r.fatura)}`))}</div>${marca('estorno', 'É um estorno (devolução)', r.estorno)}` : ''}
${!ehCartao && !transf ? campo('Conta', selecao('conta', opcoes(contas, r.conta))) : ''}
${!ehCartao ? marca('pago', t === 'receita' ? 'Já recebi' : transf ? 'Já transferi' : 'Já paguei', r.pago) : ''}
${!original ? `<div class="dupla">${campo('Repetição', selecao('repetir', opcoes([['nao', 'Não repete'], ['fixa', 'Fixa (sempre)'], ...(transf ? [] : [['parcelada', 'Parcelada']])], r.repetir)))}
${r.repetir === 'fixa' ? campo('Frequência', selecao('freq', opcoes([['semanal', 'Semanal'], ['mensal', 'Mensal'], ['anual', 'Anual']], r.freq))) : r.repetir === 'parcelada' ? campo('Parcelas (mensais)', `<input type="number" name="parcelas" min="2" max="360" value="${esc(r.parcelas)}">`) : '<span></span>'}</div>` : ''}
${campo('Tags (separadas por vírgula)', texto('tags', r.tags))}
${campo('Observação', `<textarea name="nota" maxlength="500">${esc(r.nota || '')}</textarea>`)}
${!transf ? marca('ignorado', 'Ignorar nos relatórios e no planejamento', r.ignorado) : ''}`;

    const extras = original ? `<button type="button" class="bt" data-duplicar>Duplicar</button>${original.parcela && ehCartao ? '<button type="button" class="bt" data-antecipar>Antecipar parcelas</button>' : ''}<button type="button" class="bt perigo" data-excluir>Excluir</button>` : '';

    const form = abrirFolha(original ? 'Editar lançamento' : 'Novo lançamento', corpo, {
      extras,
      aoSalvar: v => {
        const dados = {
          tipo: r.tipo, valor: lerValor(v.valor), desc: (v.desc || '').trim(), data: v.data,
          categoria: v.categoria, conta: v.conta, destino: v.destino, cartao: v.cartao, fatura: v.fatura || undefined,
          pago: !!v.pago, estorno: !!v.estorno, ignorado: !!v.ignorado, nota: (v.nota || '').trim(),
          tags: [...new Set((v.tags || '').split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean))],
          repetir: v.repetir || 'nao', freq: v.freq, parcelas: Number(v.parcelas)
        };
        if (!dados.desc) dados.desc = transf ? 'Transferência' : cat(dados.categoria).nome;
        if (!D.dataValida(dados.data)) throw new Error('Informe uma data válida.');
        if (transf && dados.destino === dados.conta) throw new Error('Escolha uma conta de destino diferente.');
        if (ehCartao && !dados.cartao) throw new Error('Cadastre um cartão primeiro.');
        if (!ehCartao && !dados.conta) throw new Error('Cadastre uma conta primeiro.');
        if (!original) { D.lancar(db, dados); return dados.tipo === 'transferencia' ? 'Transferência lançada' : 'Lançamento salvo'; }
        if (!original.serie) { D.editar(db, original.id, dados); return 'Alterações salvas'; }
        setTimeout(() => perguntarEscopo('Salvar alterações', original, escopo => { mudar(() => D.editar(db, original.id, dados, escopo)); avisar('Alterações salvas'); }), 0);
        return '';
      }
    });

    const foto = form.querySelector('[data-foto]');
    if (foto) foto.onclick = () => formFoto();
    // a categoria só se perde ao trocar entre despesa e receita
    const ehReceita = t => t === 'receita';
    form.querySelectorAll('[data-tipo]').forEach(b => { b.onclick = () => { guardar(form); if (ehReceita(r.tipo) !== ehReceita(b.dataset.tipo)) r.categoria = ''; r.tipo = b.dataset.tipo; if (r.tipo === 'transferencia' && r.repetir === 'parcelada') r.repetir = 'nao'; desenharForm(); }; });
    const rep = form.querySelector('[name=repetir]');
    if (rep) rep.onchange = () => { guardar(form); desenharForm(); };

    const dup = form.querySelector('[data-duplicar]');
    if (dup) dup.onclick = () => { const { id, serie, parcela, fatura, fitid, ...resto } = original; fecharFolha(); formLanc({ ...resto, data: D.hoje(), tags: (original.tags || []).join(', '), repetir: 'nao', pago: original.tipo !== 'cartao' }); };
    const ant = form.querySelector('[data-antecipar]');
    if (ant) ant.onclick = () => {
      const n = db.lancs.filter(x => x.serie === original.serie && x.fatura > original.fatura).length;
      if (!n) { form.querySelector('.erro').textContent = 'Não há parcelas depois desta.'; return; }
      perguntar('Antecipar parcelas', `Trazer as ${n} parcela(s) seguintes para a fatura de ${nomeMes(original.fatura)}?`, [['sim', 'Antecipar', 'forte']], () => comDesfazer(`${n} parcela(s) antecipada(s)`, () => D.anteciparParcelas(db, original.id, original.fatura)));
    };
    const exc = form.querySelector('[data-excluir]');
    if (exc) exc.onclick = () => {
      const fazer = escopo => comDesfazer('Lançamento excluído', () => D.excluir(db, original.id, escopo));
      if (original.serie) perguntarEscopo('Excluir lançamento', original, fazer);
      else { fecharFolha(); fazer('esta'); }
    };
  }
  function guardar(form) {
    const v = Object.fromEntries(new FormData(form));
    const lido = A.centavos(v.valor);
    Object.assign(r, v, { valor: lido > 0 ? lido : 0, pago: form.elements.pago ? !!v.pago : r.pago, estorno: !!v.estorno, ignorado: !!v.ignorado });
  }
  desenharForm();
}

function perguntarEscopo(titulo, l, fazer) {
  const oque = l.parcela ? 'parcela' : 'ocorrência';
  perguntar(titulo, `Este lançamento se repete. Aplicar a quais?`, [['esta', `Só esta ${oque}`, 'forte'], ['futuras', 'Esta e as próximas'], ['todas', 'Todas']], fazer);
}

/* ---------- lançamento por foto (IA) ---------- */
// a chave fica fora de db, para nunca ir junto em backups e exportações
const CHAVE_IA = 'monteiro.ia';
function lerIA() { try { return JSON.parse(localStorage.getItem(CHAVE_IA)) || {}; } catch (e) { return {}; } }

function formChaveIA(depois) {
  const ia = lerIA();
  const form = abrirFolha('Leitura de foto com IA', `
<p class="pequeno sua">Para ler fotos, o app usa o Claude, da Anthropic. É um serviço pago à parte (a assinatura do Claude.ai não inclui). Crie uma conta e uma chave em <a href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer">platform.claude.com</a>, de preferência com um limite de gasto baixo.</p>
${campo('Sua chave de API', `<input type="password" name="chave" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${ia.chave ? 'Já salva (deixe em branco para manter)' : 'sk-ant-…'}">`)}
${campo('Modelo', selecao('modelo', opcoes(Foto.MODELOS, ia.modelo || Foto.MODELOS[0][0])))}
<p class="pequeno sua">A chave fica salva somente neste navegador e não entra no backup. Cada leitura envia à Anthropic a foto e os nomes das suas categorias de despesa.</p>`, {
    extras: ia.chave ? '<button type="button" class="bt perigo" data-remover>Remover chave</button>' : '',
    aoSalvar: v => {
      const chave = (v.chave || '').trim() || ia.chave;
      if (!chave || /\s/.test(chave) || !/^[\x21-\x7e]+$/.test(chave)) throw new Error('Cole a chave de API, sem espaços.');
      try { localStorage.setItem(CHAVE_IA, JSON.stringify({ chave, modelo: v.modelo })); }
      catch (e) { throw new Error('Não foi possível salvar a chave neste navegador.'); }
      if (depois) setTimeout(depois, 0);
      return 'Chave salva';
    }
  });
  const rem = form.querySelector('[data-remover]');
  if (rem) rem.onclick = () => { localStorage.removeItem(CHAVE_IA); fecharFolha(); desenhar(); avisar('Chave removida'); };
}

/* reduz a foto antes de enviar: menos dados e custo menor, ainda legível */
async function prepararImagem(arquivo) {
  let img;
  try { img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); }
  catch (e) { throw new Error('Não consegui abrir essa imagem. Use uma foto JPG ou PNG.'); }
  const f = Math.min(1, 1568 / Math.max(img.width, img.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(img.width * f)); tela.height = Math.max(1, Math.round(img.height * f));
  const c = tela.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, tela.width, tela.height); // PNG transparente não vira fundo preto
  c.drawImage(img, 0, 0, tela.width, tela.height);
  img.close();
  return tela.toDataURL('image/jpeg', 0.85).split(',')[1];
}

function formFoto() {
  if (!lerIA().chave) return formChaveIA(formFoto);
  const form = abrirFolha('Lançar por foto', `
<p class="pequeno sua">Fotografe o cupom, a nota ou o comprovante. A foto é enviada à Anthropic para leitura (serviço pago) e nada é salvo antes de você conferir.</p>
${campo('Tirar foto agora', '<input type="file" name="camera" accept="image/*" capture="environment">')}
${campo('Ou escolher uma imagem', '<input type="file" name="imagem" accept="image/*">')}
<p class="pequeno" role="status" data-estado></p>`, { extras: '<button type="button" class="bt" data-chave>Configurar chave</button>' });
  form.querySelector('[data-chave]').onclick = () => formChaveIA(formFoto);
  const campos = [...form.querySelectorAll('input[type=file]')];
  const estado = form.querySelector('[data-estado]'), erro = form.querySelector('.erro');
  const aberto = () => form.isConnected && folha.open;
  campos.forEach(entrada => { entrada.onchange = async () => {
    const arquivo = entrada.files[0];
    if (!arquivo) return;
    const ia = lerIA(), parada = new AbortController(), parar = () => parada.abort();
    const limite = setTimeout(parar, 90000);
    folha.addEventListener('close', parar);
    erro.textContent = ''; estado.textContent = 'Lendo a foto…'; campos.forEach(c => { c.disabled = true; });
    try {
      const categorias = db.categorias.filter(c => c.tipo === 'despesa' && !c.arquivada).map(c => ({ id: c.id, nome: nomeCat(c.id) }));
      const lido = await Foto.ler({ chave: ia.chave, modelo: ia.modelo, imagem: await prepararImagem(arquivo), categorias, hoje: D.hoje(), sinal: parada.signal });
      if (aberto()) formLanc(lido);
    } catch (x) {
      if (aberto()) erro.textContent = x.message;
    } finally {
      clearTimeout(limite);
      folha.removeEventListener('close', parar);
      if (form.isConnected) { estado.textContent = ''; campos.forEach(c => { c.disabled = false; c.value = ''; }); }
    }
  }; });
}

/* ---------- fatura de cartão em PDF (IA) ---------- */
let ultimaFatura = null; // para não pagar outra leitura se a conferência for fechada sem querer

async function prepararPDF(arquivo) {
  if (arquivo.size > 10e6) throw new Error('PDF grande demais (máximo 10 MB).');
  const bruto = new TextDecoder('latin1').decode(await arquivo.arrayBuffer());
  if (!bruto.slice(0, 1024).includes('%PDF-')) throw new Error('Este arquivo não é um PDF.');
  if (bruto.includes('/Encrypt')) throw new Error('Este PDF é protegido por senha. Abra a fatura, use Imprimir → "Salvar como PDF" e escolha a nova cópia.');
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1]);
    leitor.onerror = () => falha(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

function formFatura(cartaoId) {
  if (!cartoesAtivos().length) return perguntar('Importar fatura', 'Cadastre primeiro o cartão desta fatura.', [['sim', 'Novo cartão', 'forte']], () => formCartao());
  if (!lerIA().chave) return formChaveIA(() => formFatura(cartaoId));
  const form = abrirFolha('Importar fatura em PDF', `
<p class="pequeno sua">O <b>PDF inteiro</b> é enviado à Anthropic para leitura, inclusive o que ele mostrar de seus dados pessoais. É um serviço pago e uma fatura custa mais que uma foto. Nada é salvo antes de você conferir.</p>
${campo('Cartão', selecao('cartao', opcoes(cartoesAtivos(), cartaoId || ui.cartao)))}
${campo('Fatura (PDF)', '<input type="file" name="arquivo" accept=".pdf,application/pdf">')}
<p class="pequeno" role="status" data-estado></p>`, {
    extras: `<button type="button" class="bt forte" data-ler style="flex:1">Ler fatura</button>${ultimaFatura ? '<button type="button" class="bt" data-ultima>Ver última leitura</button>' : ''}`
  });
  const botao = form.querySelector('[data-ler]'), estado = form.querySelector('[data-estado]'), erro = form.querySelector('.erro');
  const aberto = () => form.isConnected && folha.open;
  const ultima = form.querySelector('[data-ultima]');
  if (ultima) ultima.onclick = () => formConferirFatura(ultimaFatura, form.elements.cartao.value);
  botao.onclick = async () => {
    const arquivo = form.elements.arquivo.files[0], cartao = form.elements.cartao.value, ia = lerIA();
    if (!arquivo) { erro.textContent = 'Escolha o PDF da fatura.'; return; }
    const parada = new AbortController(), parar = () => parada.abort();
    const limite = setTimeout(parar, 300000);
    folha.addEventListener('close', parar);
    erro.textContent = ''; estado.textContent = 'Lendo a fatura… pode levar um ou dois minutos.'; botao.disabled = true;
    try {
      const categorias = db.categorias.filter(c => c.tipo === 'despesa' && !c.arquivada).map(c => ({ id: c.id, nome: nomeCat(c.id) }));
      // "outras despesas" por último: é a reserva quando a categoria não vem
      categorias.sort((a, b) => (a.id === 'outros-d') - (b.id === 'outros-d'));
      const lida = await Fatura.ler({
        chave: ia.chave, modelo: ia.modelo, pdf: await prepararPDF(arquivo), categorias, hoje: D.hoje(), sinal: parada.signal,
        aoProgresso: n => { if (n) estado.textContent = `Lendo a fatura… ${n} lançamento(s) até agora.`; }
      });
      Fatura.aplicarHistorico(db, lida.itens);
      ultimaFatura = lida;
      if (aberto()) formConferirFatura(lida, cartao);
    } catch (x) {
      if (aberto()) { erro.textContent = x.message; estado.textContent = ''; }
    } finally {
      clearTimeout(limite);
      folha.removeEventListener('close', parar);
      botao.disabled = false;
    }
  };
}

function formConferirFatura(lida, cartaoId) {
  const cartao = D.acha(db.cartoes, cartaoId);
  const mesInicial = lida.vencimento ? D.mesDe(lida.vencimento) : D.faturaPadrao(db, cartaoId);
  const meses = [-2, -1, 0, 1, 2].map(k => D.somaMes(mesInicial, k));
  const somaLida = lida.itens.reduce((a, i) => a + i.valor, 0);
  const diferenca = lida.total && lida.total !== somaLida
    ? `<p class="aviso-foto">Os itens lidos somam <b>${esc(brl(somaLida))}</b> e o total da fatura é <b>${esc(brl(lida.total))}</b>. Confira se falta algum lançamento (pagamentos e saldo anterior não entram).</p>` : '';
  const linhas = lida.itens.map((it, i) => `<div class="conferir">
<label class="marca-op"><input type="checkbox" name="usar${i}"> <span>${esc(it.desc)}</span><b class="${it.valor < 0 ? 'rec' : ''}">${it.valor < 0 ? '+ ' : ''}${esc(brl(Math.abs(it.valor)))}</b></label>
<div class="dupla"><small>Compra em ${esc(dataBR(it.data))}<br><span data-marca="${i}"></span></small>${selecao('cat' + i, opcoesCategorias('despesa', it.categoria), `aria-label="Categoria de ${esc(it.desc)}"`)}</div></div>`).join('');

  const form = abrirFolha('Conferir fatura', `
<div class="dupla">${campo('Cartão', selecao('cartao', opcoes(cartoesAtivos(), cartao.id)))}${campo('Fatura de', selecao('fatura', opcoes(meses.map(m => [m, nomeMes(m)]), mesInicial)))}</div>
${diferenca}${lida.ignorados ? `<p class="pequeno sua">${lida.ignorados} linha(s) sem data ou valor ficaram de fora.</p>` : ''}
<p class="pequeno" data-resumo></p>
${linhas}`, {
    rotulo: 'Importar marcados',
    aoSalvar: v => {
      const escolhidos = lida.itens.map((it, i) => ({ ...it, categoria: v['cat' + i], usar: !!v['usar' + i] })).filter(i => i.usar);
      if (!escolhidos.length) throw new Error('Marque ao menos um lançamento.');
      const n = Fatura.importar(db, v.cartao, v.fatura, escolhidos);
      ultimaFatura = null;
      ui.cartao = v.cartao; ui.faturaMes = v.fatura;
      return `${n} lançamento(s) importado(s) na fatura de ${nomeMes(v.fatura)}`;
    }
  });

  const el = form.elements;
  const resumir = () => {
    const marcados = lida.itens.filter((_, i) => el['usar' + i].checked);
    form.querySelector('[data-resumo]').innerHTML = `<b>${marcados.length} de ${lida.itens.length}</b> marcados · ${esc(brl(marcados.reduce((a, i) => a + i.valor, 0)))}`;
  };
  // o que já está lançado vem desmarcado
  const marcar = () => {
    Fatura.marcarRepetidos(db, el.cartao.value, el.fatura.value, lida.itens).forEach((m, i) => {
      el['usar' + i].checked = !m;
      form.querySelector(`[data-marca="${i}"]`).textContent = m === 'igual' ? 'já lançado' : m === 'parecido' ? 'parece já lançado (mesmo valor)' : '';
    });
    resumir();
  };
  el.cartao.onchange = marcar;
  el.fatura.onchange = marcar;
  form.addEventListener('change', e => {
    if (e.target.type === 'checkbox') resumir();
    else if (e.target.name.startsWith('cat'))lida.itens[Number(e.target.name.slice(3))].categoria = e.target.value;
  });
  marcar();
}

/* ---------- conta ---------- */
function formConta(id) {
  const c = id ? D.acha(db.contas, id) : { nome: '', tipo: 'corrente', inicial: 0, cor: '#3b6fd1', somar: true, arquivada: false };
  const form = abrirFolha(id ? 'Editar conta' : 'Nova conta', `
${campo('Nome', texto('nome', c.nome))}
<div class="dupla">${campo('Tipo', selecao('tipo', opcoes(TIPOS_CONTA, c.tipo)))}${campo('Cor', cor(c.cor))}</div>
${campo('Saldo inicial (use - se negativo)', dinheiro('inicial', c.inicial))}
${id ? campo(`Ajustar saldo atual (hoje: ${brl(D.saldo(db, id))})`, dinheiro('ajuste', 0, '')) : ''}
${marca('somar', 'Incluir no saldo total', c.somar)}
${id ? marca('arquivada', 'Arquivar conta', c.arquivada) : ''}`, {
    extras: id ? '<button type="button" class="bt perigo" data-excluir>Excluir</button>' : '',
    aoSalvar: v => {
      const dados = { nome: obrigatorio(v.nome, 'Dê um nome à conta.'), tipo: v.tipo, cor: v.cor, inicial: lerValor(v.inicial, { zero: true, negativo: true }), somar: !!v.somar, arquivada: !!v.arquivada };
      if (!id) { db.contas.push({ id: D.novoId(db, 'c'), ...dados }); return 'Conta criada'; }
      Object.assign(D.acha(db.contas, id), dados); // busca de novo: db pode ter sido recarregado
      if ((v.ajuste || '').trim()) D.ajustarSaldo(db, id, lerValor(v.ajuste, { zero: true, negativo: true }));
      return 'Conta salva';
    }
  });
  const exc = form.querySelector('[data-excluir]');
  if (exc) exc.onclick = () => {
    const n = db.lancs.filter(l => l.conta === id || l.destino === id).length;
    perguntar('Excluir conta', `"${c.nome}" e ${n} lançamento(s) ligados a ela serão apagados. Para manter o histórico, arquive a conta.`, [['arquivar', 'Arquivar', 'forte'], ['excluir', 'Excluir', 'perigo']],
      op => comDesfazer(op === 'excluir' ? 'Conta excluída' : 'Conta arquivada', () => (op === 'excluir' ? D.excluirConta(db, id) : (D.acha(db.contas, id).arquivada = true))));
  };
}

/* ---------- cartão ---------- */
function formCartao(id) {
  const c = id ? D.acha(db.cartoes, id) : { nome: '', limite: 0, fecha: 1, vence: 10, conta: (db.contas[0] || {}).id, cor: '#5b6b7f', arquivado: false };
  const dia = (nome, v) => `<input type="number" name="${nome}" min="1" max="31" value="${v}">`;
  const form = abrirFolha(id ? 'Editar cartão' : 'Novo cartão', `
${campo('Nome', texto('nome', c.nome))}
<div class="dupla">${campo('Limite', dinheiro('limite', c.limite))}${campo('Cor', cor(c.cor))}</div>
<div class="dupla">${campo('Dia do fechamento', dia('fecha', c.fecha))}${campo('Dia do vencimento', dia('vence', c.vence))}</div>
${campo('Conta que paga a fatura', selecao('conta', opcoes(contasAtivas(c.conta), c.conta)))}
${id ? marca('arquivado', 'Arquivar cartão', c.arquivado) : ''}`, {
    extras: id ? '<button type="button" class="bt perigo" data-excluir>Excluir</button>' : '',
    aoSalvar: v => {
      const fecha = Number(v.fecha), vence = Number(v.vence);
      if (![fecha, vence].every(d => Number.isInteger(d) && d >= 1 && d <= 31)) throw new Error('Os dias devem estar entre 1 e 31.');
      const dados = { nome: obrigatorio(v.nome, 'Dê um nome ao cartão.'), limite: lerValor(v.limite), fecha, vence, conta: v.conta || '', cor: v.cor, arquivado: !!v.arquivado };
      if (id) Object.assign(D.acha(db.cartoes, id), dados);
      else { const novo = { id: D.novoId(db, 'k'), ...dados }; db.cartoes.push(novo); ui.cartao = novo.id; ui.faturaMes = ''; }
      return id ? 'Cartão salvo. Compras já lançadas continuam nas mesmas faturas.' : 'Cartão criado';
    }
  });
  const exc = form.querySelector('[data-excluir]');
  if (exc) exc.onclick = () => perguntar('Excluir cartão', `"${c.nome}", suas compras e pagamentos serão apagados. Para manter o histórico, arquive.`, [['arquivar', 'Arquivar', 'forte'], ['excluir', 'Excluir', 'perigo']],
    op => comDesfazer(op === 'excluir' ? 'Cartão excluído' : 'Cartão arquivado', () => (op === 'excluir' ? D.excluirCartao(db, id) : (D.acha(db.cartoes, id).arquivado = true))));
}

function formPagarFatura(cartaoId, ym) {
  const c = D.acha(db.cartoes, cartaoId), f = D.fatura(db, cartaoId, ym);
  abrirFolha(`Pagar fatura · ${c.nome}`, `<p class="sua">Fatura de ${esc(nomeMes(ym))}: falta ${esc(brl(f.resta))}. Para pagamento parcial, altere o valor.</p>
${campo('Valor', dinheiro('valor', f.resta))}
<div class="dupla">${campo('Data', `<input type="date" name="data" value="${D.hoje()}">`)}${campo('Pagar com', selecao('conta', opcoes(contasAtivas(), c.conta)))}</div>`, {
    rotulo: 'Confirmar pagamento',
    aoSalvar: v => {
      if (!D.dataValida(v.data)) throw new Error('Informe uma data válida.');
      D.pagarFatura(db, cartaoId, ym, v.conta, lerValor(v.valor), v.data);
      return 'Pagamento registrado';
    }
  });
}

/* ---------- orçamento ---------- */
function formOrcamento(categoria) {
  const mes = ui.mes, atual = (db.orcamentos[mes] || {})[categoria];
  const form = abrirFolha(`Limite · ${nomeMes(mes)}`, `
${campo('Categoria', selecao('categoria', opcoesCategorias('despesa', categoria)))}
${campo('Limite de gasto no mês', dinheiro('valor', atual))}
${marca('repetir', 'Aplicar também aos próximos 11 meses', false)}`, {
    extras: atual ? '<button type="button" class="bt perigo" data-excluir>Remover</button>' : '',
    aoSalvar: v => {
      const valor = lerValor(v.valor);
      for (let k = 0; k <= (v.repetir ? 11 : 0); k++) {
        const m = D.somaMes(mes, k);
        (db.orcamentos[m] ||= {})[v.categoria] = valor;
      }
      return 'Limite salvo';
    }
  });
  const exc = form.querySelector('[data-excluir]');
  if (exc) exc.onclick = () => { fecharFolha(); comDesfazer('Limite removido', () => { delete db.orcamentos[mes][categoria]; }); };
}

/* ---------- objetivos ---------- */
function formMeta(id) {
  const m = id ? D.acha(db.metas, id) : { nome: '', alvo: 0, prazo: '', cor: '#2f8f5b', aportes: [] };
  const form = abrirFolha(id ? 'Editar objetivo' : 'Novo objetivo', `
${campo('Nome', texto('nome', m.nome))}
<div class="dupla">${campo('Quanto quer juntar', dinheiro('alvo', m.alvo))}${campo('Prazo (opcional)', `<input type="month" name="prazo" value="${esc(m.prazo || '')}">`)}</div>
${id ? '' : campo('Já guardado (opcional)', dinheiro('inicial', 0))}`, {
    extras: id ? '<button type="button" class="bt perigo" data-excluir>Excluir</button>' : '',
    aoSalvar: v => {
      if (v.prazo && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.prazo)) throw new Error('Prazo inválido. Use o formato AAAA-MM.');
      const dados = { nome: obrigatorio(v.nome, 'Dê um nome ao objetivo.'), alvo: lerValor(v.alvo), prazo: v.prazo || '' };
      if (id) Object.assign(D.acha(db.metas, id), dados);
      else {
        const ini = lerValor(v.inicial, { zero: true });
        db.metas.push({ id: D.novoId(db, 'm'), ...dados, cor: m.cor, aportes: ini ? [{ data: D.hoje(), valor: ini }] : [] });
      }
      return 'Objetivo salvo';
    }
  });
  const exc = form.querySelector('[data-excluir]');
  if (exc) exc.onclick = () => { fecharFolha(); comDesfazer('Objetivo excluído', () => { db.metas = db.metas.filter(x => x.id !== id); }); };
}

function formAporte(id, sinal) {
  const m = D.acha(db.metas, id);
  const historico = m.aportes.slice(-5).reverse().map(a => `<div class="item"><div class="meio"><span>${a.valor > 0 ? 'Guardado' : 'Retirado'}</span><small>${esc(dataBR(a.data))}</small></div><span class="valor">${esc(din(Math.abs(a.valor)))}</span></div>`).join('');
  abrirFolha(`${sinal > 0 ? 'Guardar em' : 'Retirar de'} ${m.nome}`, `${campo('Valor', dinheiro('valor', 0))}<p class="pequeno sua">Registra só o progresso do objetivo; não movimenta o saldo das contas.</p>${historico}`, {
    aoSalvar: v => {
      const valor = lerValor(v.valor);
      if (sinal < 0 && valor > D.resumoMeta(D.acha(db.metas, id)).guardado) throw new Error('Não é possível retirar mais do que foi guardado.');
      D.acha(db.metas, id).aportes.push({ data: D.hoje(), valor: valor * sinal });
      return sinal > 0 ? 'Valor guardado' : 'Valor retirado';
    }
  });
}

/* ---------- categorias e tags ---------- */
const NOMES_ICONES = [['etiqueta', 'Etiqueta'], ['talher', 'Alimentação'], ['carrinho', 'Mercado'], ['casa', 'Casa'], ['carro', 'Carro'], ['saude', 'Saúde'], ['livro', 'Estudo'], ['estrela', 'Lazer'], ['tv', 'Assinatura'], ['sacola', 'Compras'], ['maleta', 'Trabalho'], ['notebook', 'Computador'], ['grafico', 'Investimento']];
function formCategoria(id) {
  const c = id ? D.acha(db.categorias, id) : { nome: '', tipo: 'despesa', icone: 'etiqueta', cor: '#3b6fd1', pai: null, arquivada: false };
  const temFilhas = db.categorias.some(x => x.pai === id);
  let tipo = c.tipo;
  const pais = () => `<option value="">Nenhuma (categoria principal)</option>${opcoes(db.categorias.filter(x => x.tipo === tipo && !x.pai && x.id !== id && !x.arquivada).map(x => [x.id, x.nome]), c.pai)}`;
  const form = abrirFolha(id ? 'Editar categoria' : 'Nova categoria', `
${campo('Nome', texto('nome', c.nome))}
${id ? '' : campo('Tipo', selecao('tipo', opcoes([['despesa', 'Despesa'], ['receita', 'Receita']], tipo)))}
${temFilhas ? '' : campo('Subcategoria de', selecao('pai', pais()))}
<div class="dupla">${campo('Ícone', selecao('icone', opcoes(NOMES_ICONES, c.icone)))}${campo('Cor', cor(c.cor))}</div>
${id ? marca('arquivada', 'Arquivar (não aparece em novos lançamentos)', c.arquivada) : ''}`, {
    extras: id ? '<button type="button" class="bt perigo" data-excluir>Excluir</button>' : '',
    aoSalvar: v => {
      const dados = { nome: obrigatorio(v.nome, 'Dê um nome à categoria.'), pai: v.pai || null, icone: v.icone, cor: v.cor, arquivada: !!v.arquivada };
      if (id) Object.assign(D.acha(db.categorias, id), dados);
      else db.categorias.push({ id: D.novoId(db, 'g'), tipo: v.tipo, ...dados });
      return 'Categoria salva';
    }
  });
  const sel = form.querySelector('[name=tipo]');
  if (sel) sel.onchange = () => { tipo = sel.value; form.querySelector('[name=pai]').innerHTML = pais(); };
  const exc = form.querySelector('[data-excluir]');
  if (exc) exc.onclick = () => {
    const destinos = db.categorias.filter(x => x.tipo === c.tipo && x.id !== id && x.pai !== id);
    if (!destinos.length) { form.querySelector('.erro').textContent = 'É preciso manter ao menos uma categoria deste tipo.'; return; }
    abrirFolha('Excluir categoria', `<p>Para onde vão os lançamentos de "${esc(c.nome)}"?</p>${campo('Mover para', selecao('destino', opcoes(destinos.map(x => [x.id, nomeCat(x.id)]), '')))}`, {
      rotulo: 'Mover e excluir',
      aoSalvar: v => { D.excluirCategoria(db, id, v.destino); ui.fCat = ''; return 'Categoria excluída'; }
    });
  };
}

function formTag(tag) {
  const form = abrirFolha('Editar tag', campo('Nome', texto('nome', tag)), {
    extras: '<button type="button" class="bt perigo" data-excluir>Remover</button>',
    aoSalvar: v => { D.renomearTag(db, tag, obrigatorio(v.nome, 'Digite o nome.').replace(/[#,]/g, '')); ui.fTag = ''; return 'Tag renomeada'; }
  });
  form.querySelector('[data-excluir]').onclick = () => { fecharFolha(); comDesfazer('Tag removida dos lançamentos', () => { D.renomearTag(db, tag, ''); ui.fTag = ''; }); };
}

/* ---------- exportação ---------- */
function formExportar(lancs, titulo, sufixo) {
  perguntar('Exportar', `${titulo} · ${lancs.length} lançamento(s). Os valores saem visíveis no arquivo.`, [['xlsx', 'Excel', 'forte'], ['pdf', 'PDF', 'forte'], ['csv', 'CSV']], formato => {
    const nome = `monteiro-financas-${sufixo}.${formato}`;
    if (formato === 'csv') baixar(nome, A.exportarCSV(db, lancs), 'text/csv;charset=utf-8');
    else {
      const r = Exportar.montarRelatorio(db, lancs, titulo);
      if (formato === 'pdf') baixar(nome, Exportar.gerarPDF(r), 'application/pdf');
      else baixar(nome, Exportar.gerarXLSX(r), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
    avisar(`Arquivo ${nome} gerado`);
  });
}

/* ---------- importação e backup ---------- */
async function lerArquivo(arquivo) {
  if (arquivo.size > 8e6) throw new Error('Arquivo grande demais (máximo 8 MB).');
  const buf = await arquivo.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder('windows-1252').decode(buf); } // comum em extratos de banco
}

/* planilha .xlsx, CSV ou OFX → { itens, ignoradas, semSinal } */
async function lerExtrato(arquivo) {
  if (/\.xls$/i.test(arquivo.name)) throw new Error('Formato antigo (.xls). No Excel, use "Salvar como" e escolha .xlsx.');
  if (/\.xlsx$/i.test(arquivo.name)) {
    if (arquivo.size > 8e6) throw new Error('Arquivo grande demais (máximo 8 MB).');
    return A.lerAbas(await Planilha.lerXLSX(await arquivo.arrayBuffer()));
  }
  const t = await lerArquivo(arquivo);
  return /<OFX>|<STMTTRN>/i.test(t) ? A.lerOFX(t) : A.lerCSV(t);
}

/* o que vai entrar, para conferir antes de importar */
function previa(itens, ignoradas) {
  if (!itens.length) return `<p class="vazio">Nenhum lançamento encontrado${ignoradas ? ` (${ignoradas} linha(s) sem data ou valor)` : ''}.</p>`;
  const resumo = (lista, nome) => `${lista.length} ${nome} (${din(lista.reduce((a, i) => a + Math.abs(i.valor), 0))})`;
  const linhas = itens.slice(0, 5).map(i => `<div class="item"><div class="meio"><span>${esc(i.desc)}</span><small>${esc(dataBR(i.data))}${i.categoria ? ' · ' + esc(i.categoria) : ''}</small></div><span class="valor ${i.valor > 0 ? 'rec' : 'des'}">${i.valor > 0 ? '+ ' : '− '}${esc(din(Math.abs(i.valor)))}</span></div>`).join('');
  return `<p class="pequeno"><b>${esc(resumo(itens.filter(i => i.valor < 0), 'despesa(s)'))}</b> · <b>${esc(resumo(itens.filter(i => i.valor > 0), 'receita(s)'))}</b>${ignoradas ? ` · ${ignoradas} linha(s) ignorada(s)` : ''}</p>${linhas}${itens.length > 5 ? `<p class="pequeno sua">e mais ${itens.length - 5}…</p>` : ''}`;
}

function formImportar() {
  const destinos = [...db.contas.filter(c => !c.arquivada).map(c => ['conta:' + c.id, 'Conta: ' + c.nome]), ...db.cartoes.filter(c => !c.arquivado).map(c => ['cartao:' + c.id, 'Cartão: ' + c.nome])];
  let lido = null, pedido = 0;
  const ajustados = inverter => (inverter ? lido.itens.map(i => ({ ...i, valor: -i.valor })) : lido.itens);
  const form = abrirFolha('Importar planilha ou extrato', `
<p class="pequeno sua">Aceita planilha Excel (.xlsx), CSV ou OFX do banco. Na planilha, use uma linha de títulos com <b>Data</b>, <b>Descrição</b>, <b>Valor</b> e, se quiser, <b>Categoria</b> e <b>Tipo</b> (receita ou despesa). Itens já lançados são ignorados.</p>
${campo('Arquivo', '<input type="file" name="arquivo" accept=".xlsx,.xls,.csv,.ofx,.txt">')}
${campo('Importar para', selecao('destino', opcoes(destinos, '')))}
${marca('inverter', 'Inverter sinais (trocar despesas e receitas)', false)}
<div data-previa></div>`, {
    rotulo: 'Importar',
    aoSalvar: v => {
      if (!lido || !lido.itens.length) throw new Error('Escolha um arquivo com lançamentos.');
      const [tipo, id] = (v.destino || '').split(':');
      if (!id) throw new Error('Escolha a conta ou o cartão.');
      const r = A.importar(db, ajustados(v.inverter), { [tipo]: id });
      return `${r.novos} importado(s), ${r.repetidos} já existiam`;
    }
  });
  const inverter = form.querySelector('[name=inverter]'), area = form.querySelector('[data-previa]');
  const mostrar = () => {
    if (!lido) { area.innerHTML = ''; return; }
    const nota = lido.semSinal ? '<p class="pequeno sua">Todos os valores vieram positivos, então marquei como despesas. Se forem receitas, desmarque "Inverter sinais".</p>' : '';
    area.innerHTML = nota + previa(ajustados(inverter.checked), lido.ignoradas);
  };
  inverter.onchange = mostrar;
  form.querySelector('[name=arquivo]').onchange = async e => {
    const erro = form.querySelector('.erro'), vez = ++pedido;
    lido = null; erro.textContent = ''; inverter.checked = false; mostrar();
    const arq = e.target.files[0];
    if (!arq) return;
    try {
      const r = await lerExtrato(arq);
      if (vez !== pedido) return;
      lido = r; inverter.checked = !!r.semSinal; mostrar();
    } catch (x) { if (vez === pedido) erro.textContent = x.message; }
  };
}

function formRestaurar() {
  let novo = null;
  const form = abrirFolha('Restaurar backup', `<p class="pequeno sua">Substitui todos os dados atuais pelos do arquivo.</p>${campo('Arquivo .json', '<input type="file" name="arquivo" accept=".json,application/json">')}`, {
    rotulo: 'Substituir meus dados',
    aoSalvar: () => {
      if (!novo) throw new Error('Escolha um arquivo de backup válido.');
      db = novo; ui.cartao = ''; ui.faturaMes = '';
      return 'Backup restaurado';
    }
  });
  form.querySelector('[name=arquivo]').onchange = async e => {
    const erro = form.querySelector('.erro');
    novo = null; erro.textContent = '';
    if (!e.target.files[0]) return;
    try { novo = D.validar(JSON.parse(await lerArquivo(e.target.files[0]))); }
    catch (x) { erro.textContent = 'Não foi possível ler: arquivo não é um backup válido.'; }
  };
}
