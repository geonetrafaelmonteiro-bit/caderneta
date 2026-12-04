/* Monteiro Finanças — tela de login e sincronização com a nuvem */
'use strict';

const Conta = (() => {
  const ligada = Boolean(NUVEM.apiKey && NUVEM.projectId);
  const SESSAO = 'monteiro.sessao';
  const servidor = ligada ? Nuvem.criar(NUVEM) : null;

  let usuario = null;   // { uid, email, refreshToken }
  let acesso = null;    // { idToken, expira } — só em memória
  let meta = { versao: null, pendente: false };
  let revisao = 0;      // conta as alterações feitas enquanto um envio está no ar
  let fila = Promise.resolve();
  let temporizador, aoEntrar, aberto = false, conflitoAdiado = false;
  let estado = '';

  const ler = chave => { try { return JSON.parse(localStorage.getItem(chave)); } catch (e) { return null; } };
  const gravar = (chave, v) => { try { localStorage.setItem(chave, JSON.stringify(v)); } catch (e) { /* sem espaço */ } };
  const chaveDe = uid => `${CHAVE_BASE}.u.${uid}`;
  const chaveMeta = () => `monteiro.sync.${usuario.uid}`;
  const guardarMeta = () => gravar(chaveMeta(), meta);

  function mostrarEstado(texto) {
    if (estado === texto) return;
    estado = texto;
    const el = document.getElementById('estado-nuvem');
    if (el) el.textContent = texto;
  }

  /* aponta o app para os dados deste usuário */
  function usar(s) {
    usuario = { uid: s.uid, email: s.email, refreshToken: s.refreshToken };
    acesso = s.idToken ? { idToken: s.idToken, expira: s.expira } : null;
    gravar(SESSAO, usuario);
    chaveDados = chaveDe(s.uid);
    CHAVE_IA = `monteiro.ia.${s.uid}`;
    meta = ler(chaveMeta()) || { versao: null, pendente: false };
  }

  async function token() {
    if (acesso && Date.now() < acesso.expira - 60000) return acesso.idToken;
    const novo = await servidor.renovar(usuario.refreshToken);
    acesso = { idToken: novo.idToken, expira: novo.expira };
    usuario.refreshToken = novo.refreshToken;
    gravar(SESSAO, usuario);
    return acesso.idToken;
  }

  /* ---------- sincronização ---------- */
  function adotar(remoto) {
    const novo = D.validar(JSON.parse(remoto.texto));
    db = novo;
    localStorage.setItem(chaveDados, JSON.stringify(db));
    meta = { versao: remoto.versao, pendente: false };
    guardarMeta();
    if (aberto) { D.gerarFixas(db, D.somaMes(D.mesDe(D.hoje()), 12)); ui.cartao = ''; ui.faturaMes = ''; ui.selecao = null; desenhar(); }
  }

  async function enviar(versao) {
    const na = revisao;
    const nova = await servidor.enviar(usuario.uid, await token(), localStorage.getItem(chaveDados) || JSON.stringify(db), versao);
    meta = { versao: nova, pendente: revisao !== na };
    guardarMeta();
    if (meta.pendente) agendar();
  }

  function resolverConflito(remoto) {
    conflitoAdiado = true;
    mostrarEstado('Dados diferentes na nuvem: toque em "Sincronizar agora" para escolher.');
    perguntar('Dados diferentes', 'Esta conta foi alterada em outro aparelho e este aparelho também tem alterações. Qual versão manter? A outra será descartada.', [['nuvem', 'Usar a da nuvem', 'forte'], ['aqui', 'Usar a deste aparelho']], escolha => {
      conflitoAdiado = false;
      if (escolha === 'nuvem') {
        try { localStorage.setItem(chaveDados + '.conflito', localStorage.getItem(chaveDados)); } catch (e) { /* sem espaço */ }
        adotar(remoto);
        mostrarEstado('Tudo salvo na nuvem.');
      } else {
        meta = { versao: remoto.versao, pendente: true };
        guardarMeta();
        sincronizar();
      }
    });
  }

  async function passo() {
    const remoto = await servidor.baixar(usuario.uid, await token());
    // um formulário aberto guarda referências aos dados: espera ele fechar para trocar
    if (aberto && folha.open) return;
    const que = Nuvem.decidir(remoto, meta);
    if (que === 'enviar') await enviar(remoto ? meta.versao : null);
    else if (que === 'baixar') adotar(remoto);
    else if (que === 'conflito') {
      if (localStorage.getItem(chaveDados) === remoto.texto) { meta = { versao: remoto.versao, pendente: false }; guardarMeta(); }
      else return resolverConflito(remoto);
    }
    mostrarEstado(meta.pendente ? 'Enviando…' : 'Tudo salvo na nuvem.');
  }

  /* uma sincronização por vez; devolve o erro, se houver */
  function sincronizar() {
    const vez = fila.then(async () => {
      if (!usuario || conflitoAdiado) return null;
      try {
        try { await passo(); }
        catch (e) { if (!e.conflito) throw e; await passo(); } // a nuvem mudou no meio do envio
        return null;
      } catch (e) {
        if (e.sessaoPerdida) { esquecerSessao(); location.reload(); return e; }
        mostrarEstado(e.codigo === 'REDE' ? 'Sem conexão: as alterações serão enviadas depois.' : e.message);
        return e;
      }
    });
    fila = vez;
    return vez;
  }

  function agendar() {
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, 1500);
  }

  /* chamado por salvar() sempre que os dados mudam de fato */
  function alterou() {
    if (!usuario) return;
    revisao++;
    meta.pendente = true;
    guardarMeta();
    mostrarEstado('Enviando…');
    agendar();
  }

  /* ---------- entrada ---------- */
  function abrir() {
    aberto = true;
    aoEntrar();
  }

  const temDados = x => x.lancs.length || x.cartoes.length || x.contas.length > 1 || x.contas.some(c => c.inicial);

  /* dados usados antes de existir login: oferece levar para a conta recém-aberta */
  function oferecerAntigos() {
    let antigo;
    try { antigo = D.validar(JSON.parse(localStorage.getItem(CHAVE_BASE))); } catch (e) { return Promise.resolve(null); }
    if (!temDados(antigo)) return Promise.resolve(null);
    return new Promise(resolve => {
      perguntar('Dados neste aparelho', `Este aparelho já tem ${antigo.lancs.length} lançamento(s) salvos sem login. Levar para a conta ${usuario.email}?`, [['sim', 'Sim, levar', 'forte'], ['nao', 'Não']], r => resolve(r === 'sim' ? antigo : null));
      folha.addEventListener('close', () => setTimeout(() => resolve(null), 0), { once: true });
    });
  }

  /* primeira vez desta conta neste aparelho: traz os dados antes de mostrar o app */
  async function primeiraCarga() {
    painel('<p class="vazio">Carregando seus dados…</p>');
    try {
      const remoto = await servidor.baixar(usuario.uid, await token());
      if (remoto) adotar(remoto);
      else {
        const antigo = await oferecerAntigos();
        db = antigo || D.novoBanco();
        localStorage.setItem(chaveDados, JSON.stringify(db));
        if (antigo) { localStorage.removeItem(CHAVE_BASE); localStorage.removeItem('monteiro.ia'); }
        meta = { versao: null, pendente: true };
        guardarMeta();
      }
      abrir();
      sincronizar();
    } catch (e) {
      painel(`<p class="erro" role="alert">${esc(e.message)}</p><div class="acoes"><button type="button" class="bt forte" data-de-novo>Tentar de novo</button><button type="button" class="bt" data-voltar>Voltar</button></div>`);
      app.querySelector('[data-de-novo]').onclick = primeiraCarga;
      app.querySelector('[data-voltar]').onclick = () => { esquecerSessao(); telaEntrar(); };
    }
  }

  function esquecerSessao() {
    clearTimeout(temporizador);
    localStorage.removeItem(SESSAO);
    usuario = null; acesso = null;
  }

  function painel(corpo) {
    app.innerHTML = `<main class="entrada"><section class="bloco"><h1>Monteiro Finanças</h1>${corpo}</section></main>`;
  }

  function telaEntrar(modo = 'entrar', email = '') {
    const novo = modo === 'criar';
    painel(`<div class="abas" role="group"><button type="button" data-modo="entrar" aria-pressed="${!novo}">Entrar</button><button type="button" data-modo="criar" aria-pressed="${novo}">Criar conta</button></div>
<form novalidate>
<label class="campo"><span>E-mail (seu login)</span><input type="email" name="email" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(email)}"></label>
<label class="campo"><span>Senha${novo ? ' (mínimo de 8 caracteres)' : ''}</span><input type="password" name="senha" autocomplete="${novo ? 'new-password' : 'current-password'}"></label>
${novo ? '<label class="campo"><span>Repita a senha</span><input type="password" name="senha2" autocomplete="new-password"></label>' : ''}
<p class="erro" role="alert"></p>
<div class="acoes"><button type="submit" class="bt forte" style="flex:1">${novo ? 'Criar conta' : 'Entrar'}</button></div>
</form>
${novo ? '' : '<button type="button" class="link" data-esqueci>Esqueci minha senha</button>'}
<p class="pequeno sua">Seus lançamentos ficam salvos na nuvem (Google Firebase), ligados à sua conta, e podem ser vistos por quem administra este app.</p>`);
    const form = app.querySelector('form'), erro = form.querySelector('.erro');
    app.querySelectorAll('[data-modo]').forEach(b => { b.onclick = () => telaEntrar(b.dataset.modo, form.email.value.trim()); });
    const emailValido = () => {
      const v = form.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error('Informe um e-mail válido.');
      return v;
    };
    const ocupado = v => form.querySelector('[type=submit]').disabled = v;
    form.onsubmit = async e => {
      e.preventDefault();
      erro.textContent = '';
      try {
        const mail = emailValido(), senha = form.senha.value;
        if (!senha) throw new Error('Informe a senha.');
        if (novo && senha.length < 8) throw new Error('A senha precisa de pelo menos 8 caracteres.');
        if (novo && senha !== form.senha2.value) throw new Error('As senhas não são iguais.');
        ocupado(true);
        usar(await servidor[novo ? 'cadastrar' : 'entrar'](mail, senha));
        // quem já usou este aparelho e tem algo por enviar não perde nada
        if (localStorage.getItem(chaveDados)) { db = carregar(); abrir(); sincronizar(); }
        else await primeiraCarga();
      } catch (x) { erro.textContent = x.message; ocupado(false); }
    };
    const esqueci = app.querySelector('[data-esqueci]');
    if (esqueci) esqueci.onclick = async () => {
      erro.textContent = '';
      try {
        const mail = emailValido();
        await servidor.redefinir(mail);
        avisar('Se houver conta com esse e-mail, enviamos o link. Veja também o spam.');
      } catch (x) { erro.textContent = x.message; }
    };
  }

  /* decide o que mostrar ao abrir o app */
  function iniciar(entrar) {
    aoEntrar = entrar;
    const s = ler(SESSAO);
    if (!s?.uid || !s.refreshToken) return telaEntrar();
    usar(s);
    if (!localStorage.getItem(chaveDados)) return primeiraCarga();
    db = carregar();
    abrir(); // mostra o que está no aparelho, mesmo sem internet
    sincronizar();
  }

  async function sair() {
    clearTimeout(temporizador);
    conflitoAdiado = false;
    const erro = meta.pendente ? await sincronizar() : null;
    const apagar = () => {
      localStorage.removeItem(chaveDados);
      localStorage.removeItem(chaveDados + '.conflito');
      localStorage.removeItem(CHAVE_IA);
      localStorage.removeItem(chaveMeta());
      esquecerSessao();
      location.reload();
    };
    if (erro || meta.pendente) return perguntar('Alterações não enviadas', 'Há alterações que ainda não foram para a nuvem. Se sair agora, elas serão perdidas.', [['sair', 'Sair mesmo assim', 'perigo']], apagar);
    apagar();
  }

  if (ligada) {
    addEventListener('online', () => { if (aberto) sincronizar(); });
    document.addEventListener('visibilitychange', () => { if (aberto && (document.visibilityState === 'visible' || meta.pendente)) sincronizar(); });
    folha.addEventListener('close', () => { if (aberto && !folha.open && meta.pendente) agendar(); });
    // entrou ou saiu em outra aba
    addEventListener('storage', e => { if (e.key === SESSAO && ler(SESSAO)?.uid !== usuario?.uid) location.reload(); });
  }

  return {
    ligada, iniciar, alterou, sair,
    get email() { return usuario?.email || ''; },
    get estado() { return estado || 'Verificando a nuvem…'; },
    sincronizarAgora() { conflitoAdiado = false; sincronizar().then(e => { if (!e && !conflitoAdiado) avisar('Sincronizado'); }); },
    async trocarSenha() {
      try { await servidor.redefinir(usuario.email); avisar('Enviamos um link para trocar a senha. Veja também o spam.'); }
      catch (e) { avisar(e.message); }
    }
  };
})();
