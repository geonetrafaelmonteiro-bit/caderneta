const test = require('node:test');
const assert = require('node:assert/strict');
const Nuvem = require('../js/nuvem.js');

const resposta = (status, json) => ({ ok: status < 300, status, json: async () => json });
function cliente(...respostas) {
  const pedidos = [];
  const c = Nuvem.criar({ apiKey: 'chave-teste', projectId: 'projeto-teste' }, async (url, opcoes) => { pedidos.push({ url, ...opcoes }); return respostas.shift(); });
  return { c, pedidos };
}

test('decide entre enviar, baixar, conflito e nada', () => {
  assert.equal(Nuvem.decidir(null, { versao: null, pendente: true }), 'enviar');
  assert.equal(Nuvem.decidir({ versao: 'a' }, { versao: 'a', pendente: false }), 'nada');
  assert.equal(Nuvem.decidir({ versao: 'a' }, { versao: 'a', pendente: true }), 'enviar');
  assert.equal(Nuvem.decidir({ versao: 'b' }, { versao: 'a', pendente: false }), 'baixar');
  assert.equal(Nuvem.decidir({ versao: 'b' }, { versao: 'a', pendente: true }), 'conflito');
});

test('compacta e descompacta sem perder acentos', async () => {
  const texto = JSON.stringify({ desc: 'Alimentação — pão', itens: Array(5000).fill('x') });
  const b64 = await Nuvem.compactar(texto);
  assert.ok(b64.length < texto.length / 5);
  assert.equal(await Nuvem.descompactar(b64), texto);
});

test('entra e traduz os erros de login', async () => {
  const { c, pedidos } = cliente(
    resposta(200, { localId: 'u1', email: 'a@b.com', refreshToken: 'r', idToken: 'i', expiresIn: '3600' }),
    resposta(400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }),
    resposta(400, { error: { message: 'WEAK_PASSWORD : Password should be at least 6 characters' } }),
    resposta(400, { error: { message: 'EMAIL_NOT_FOUND' } }));
  const s = await c.entrar('a@b.com', 'segredo-teste');
  assert.equal(s.uid, 'u1');
  assert.match(pedidos[0].url, /accounts:signInWithPassword\?key=chave-teste$/);
  await assert.rejects(c.entrar('a@b.com', 'x'), /E-mail ou senha incorretos/);
  await assert.rejects(c.cadastrar('a@b.com', 'x'), /Senha fraca/);
  await c.redefinir('ninguem@b.com'); // não revela se a conta existe
});

test('sessão vencida é marcada para entrar de novo', async () => {
  const { c } = cliente(resposta(400, { error: { message: 'TOKEN_EXPIRED' } }));
  await assert.rejects(c.renovar('r'), e => e.sessaoPerdida === true);
});

test('lê e grava o documento do próprio usuário, com controle de versão', async () => {
  const dados = await Nuvem.compactar('{"a":1}');
  const { c, pedidos } = cliente(
    resposta(404, { error: { status: 'NOT_FOUND', message: 'Document "projects/projeto-teste/databases/(default)/documents/usuarios/u1" not found.' } }),
    resposta(200, { updateTime: 'v1' }),
    resposta(200, { updateTime: 'v1', fields: { dados: { stringValue: dados } } }),
    resposta(400, { error: { status: 'FAILED_PRECONDITION' } }),
    resposta(404, { error: { status: 'NOT_FOUND', message: 'The database (default) does not exist' } }),
    resposta(403, { error: { status: 'PERMISSION_DENIED' } }));
  assert.equal(await c.baixar('u1', 't'), null);
  assert.equal(await c.enviar('u1', 't', '{"a":1}', null), 'v1');
  assert.match(pedidos[1].url, /projects\/projeto-teste\/databases\/\(default\)\/documents\/usuarios\/u1\?currentDocument\.exists=false$/);
  assert.equal(pedidos[1].headers.authorization, 'Bearer t');
  assert.deepEqual(await c.baixar('u1', 't'), { texto: '{"a":1}', versao: 'v1' });
  await assert.rejects(c.enviar('u1', 't', '{}', '2026-12-03T10:00:00Z'), e => e.conflito === true);
  assert.match(pedidos[3].url, /currentDocument\.updateTime=2026-12-03T10%3A00%3A00Z$/);
  await assert.rejects(c.baixar('u1', 't'), /ainda não foi criado/);
  await assert.rejects(c.baixar('u1', 't'), /regras do Firestore/);
});

test('sem internet vira mensagem clara', async () => {
  const c = Nuvem.criar({ apiKey: 'k', projectId: 'p' }, async () => { throw new TypeError('falhou'); });
  await assert.rejects(c.entrar('a@b.com', 'x'), e => e.codigo === 'REDE');
});
