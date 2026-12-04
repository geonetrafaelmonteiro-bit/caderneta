/* Monteiro Finanças — contas (Firebase Authentication) e dados (Firestore) por HTTP direto. Sem DOM. */
(function (root) {
'use strict';

const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const TOKEN = 'https://securetoken.googleapis.com/v1/token';
const BANCO = 'https://firestore.googleapis.com/v1/projects/';
const LIMITE = 1000000; // um documento do Firestore vai até 1 MiB

const MENSAGENS = {
  EMAIL_EXISTS: 'Já existe uma conta com esse e-mail. Use "Entrar".',
  INVALID_LOGIN_CREDENTIALS: 'E-mail ou senha incorretos.',
  EMAIL_NOT_FOUND: 'E-mail ou senha incorretos.',
  INVALID_PASSWORD: 'E-mail ou senha incorretos.',
  INVALID_EMAIL: 'E-mail inválido.',
  WEAK_PASSWORD: 'Senha fraca. Use pelo menos 8 caracteres.',
  PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'A senha não atende às regras do projeto. Use letras, números e símbolos.',
  USER_DISABLED: 'Esta conta foi desativada.',
  ADMIN_ONLY_OPERATION: 'O cadastro de novas contas está fechado. Fale com quem administra o app.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Muitas tentativas. Aguarde alguns minutos.',
  OPERATION_NOT_ALLOWED: 'O login por e-mail e senha não está ativado no Firebase.',
  CONFIGURATION_NOT_FOUND: 'O Authentication ainda não foi ativado no projeto Firebase.',
  PERMISSION_DENIED: 'Sem permissão no banco de dados. Confira as regras do Firestore.',
  SEM_BANCO: 'O banco de dados Firestore ainda não foi criado no projeto.',
  GRANDE: 'Seus dados passaram do limite de tamanho da nuvem. Faça um backup em Ajustes.',
  REDE: 'Sem conexão. Verifique a internet.'
};
/* refresh token que não vale mais: precisa entrar de novo */
const SESSAO_PERDIDA = ['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN', 'INVALID_GRANT_TYPE', 'MISSING_REFRESH_TOKEN'];

function falha(codigo, status) {
  const e = new Error(MENSAGENS[codigo] || `Não foi possível concluir (${codigo || 'erro ' + status}).`);
  e.codigo = codigo; e.status = status;
  return e;
}

const paraBase64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
const passar = async (bytes, fluxo) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(fluxo)).arrayBuffer());
const compactar = async texto => paraBase64(await passar(new TextEncoder().encode(texto), new CompressionStream('gzip')));
const descompactar = async b64 => new TextDecoder().decode(await passar(Uint8Array.from(atob(b64), c => c.charCodeAt(0)), new DecompressionStream('gzip')));

/* o que fazer ao sincronizar.
   remoto: null ou { versao }; meta: { versao, pendente } do que este aparelho viu por último */
function decidir(remoto, meta) {
  if (!remoto) return 'enviar';
  if (remoto.versao === meta.versao) return meta.pendente ? 'enviar' : 'nada';
  return meta.pendente ? 'conflito' : 'baixar';
}

function criar({ apiKey, projectId }, buscar) {
  async function chamar(url, opcoes) {
    let r, json;
    try {
      r = await (buscar || fetch)(url, opcoes);
      json = await r.json().catch(() => null);
    } catch (e) { throw falha('REDE', 0); }
    return { r, json };
  }
  const chave = `?key=${encodeURIComponent(apiKey)}`;

  async function auth(acao, corpo, extra = {}) {
    const { r, json } = await chamar(AUTH + acao + chave, { method: 'POST', headers: { 'content-type': 'application/json', ...extra }, body: JSON.stringify(corpo) });
    if (!r.ok) throw falha(String(json?.error?.message || '').split(/[ :]/)[0], r.status);
    return json;
  }
  const sessao = j => ({ uid: j.localId, email: j.email, refreshToken: j.refreshToken, idToken: j.idToken, expira: Date.now() + Number(j.expiresIn) * 1000 });

  const docUrl = uid => `${BANCO}${encodeURIComponent(projectId)}/databases/(default)/documents/usuarios/${encodeURIComponent(uid)}`;
  // o caminho de um documento inexistente também contém "databases/(default)": só a frase inteira indica banco ausente
  const semBanco = (r, json) => r.status === 404 && /database \S+ does not exist/i.test(json?.error?.message || '');
  function erroBanco(r, json) {
    if (semBanco(r, json)) return falha('SEM_BANCO', 404);
    return falha(json?.error?.status || '', r.status);
  }

  return {
    cadastrar: async (email, senha) => sessao(await auth('signUp', { email, password: senha, returnSecureToken: true })),
    entrar: async (email, senha) => sessao(await auth('signInWithPassword', { email, password: senha, returnSecureToken: true })),
    async redefinir(email) {
      try { await auth('sendOobCode', { requestType: 'PASSWORD_RESET', email }, { 'X-Firebase-Locale': 'pt-BR' }); }
      catch (e) { if (e.codigo !== 'EMAIL_NOT_FOUND') throw e; } // não revela quem tem conta
    },
    async renovar(refreshToken) {
      const { r, json } = await chamar(TOKEN + chave, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }).toString() });
      if (!r.ok) {
        const e = falha(String(json?.error?.message || '').split(/[ :]/)[0], r.status);
        e.sessaoPerdida = SESSAO_PERDIDA.includes(e.codigo);
        throw e;
      }
      return { idToken: json.id_token, refreshToken: json.refresh_token, expira: Date.now() + Number(json.expires_in) * 1000 };
    },
    /* → null (conta ainda sem dados) ou { texto, versao } */
    async baixar(uid, idToken) {
      const { r, json } = await chamar(docUrl(uid), { headers: { authorization: `Bearer ${idToken}` }, cache: 'no-store' });
      if (r.status === 404 && !semBanco(r, json)) return null;
      if (!r.ok) throw erroBanco(r, json);
      return { texto: await descompactar(json.fields.dados.stringValue), versao: json.updateTime };
    },
    /* grava só se a nuvem ainda estiver na versão conhecida (null = não existe) → nova versão */
    async enviar(uid, idToken, texto, versao) {
      const dados = await compactar(texto);
      if (dados.length > LIMITE) throw falha('GRANDE', 0);
      const condicao = versao ? `currentDocument.updateTime=${encodeURIComponent(versao)}` : 'currentDocument.exists=false';
      const { r, json } = await chamar(`${docUrl(uid)}?${condicao}`, { method: 'PATCH', headers: { authorization: `Bearer ${idToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ fields: { dados: { stringValue: dados } } }) });
      if (!r.ok) {
        const e = erroBanco(r, json);
        e.conflito = e.codigo !== 'SEM_BANCO' && ['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'NOT_FOUND', 'ABORTED'].includes(e.codigo);
        throw e;
      }
      return json.updateTime;
    }
  };
}

const api = { criar, decidir, compactar, descompactar, MENSAGENS };
if (typeof module !== 'undefined') module.exports = api;
else root.Nuvem = api;
})(typeof self !== 'undefined' ? self : this);
