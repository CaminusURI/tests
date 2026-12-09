import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { criarNavegacao } from '../produto/src/navegacao.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const origem = 'https://curto.example';
const destino = 'https://outro.example/a%2Fb?x=1&x=2#';
const valido = () => new Response(JSON.stringify(['to.jcem', 1, 1, [['guia', destino]]]));

function preparar(obter, t, replace) {
  const fetch = t.mock.method(globalThis, 'fetch', obter);
  const estados = [];
  const acao = {
    href: 'https://anterior.example/', hidden: false,
    removeAttribute(nome) { assert.equal(nome, 'href'); delete this.href; },
  };
  const pagina = { pathname: '/guia', origin: origem, replace };
  const tentar = criarNavegacao(pagina, perfil, acao, e => estados.push(e));
  return { acao, estados, tentar, fetch, pagina };
}

test('tentativas concorrentes compartilham uma consulta e a ação manual precede replace', async t => {
  let liberar;
  const p = preparar(() => new Promise(resolve => { liberar = resolve; }), t, url => {
    assert.equal(url, destino);
    assert.equal(p.acao.href, destino);
    assert.equal(p.acao.hidden, false);
    assert.deepEqual(p.estados.at(-1), { estado: 'abrindo', destino });
  });
  assert.equal(p.fetch.mock.callCount(), 0);
  const primeira = p.tentar();
  await p.tentar();
  assert.equal(p.fetch.mock.callCount(), 1);
  assert.equal(p.acao.hidden, true);
  assert.equal(Object.hasOwn(p.acao, 'href'), false);
  liberar(valido());
  await primeira;
  assert.deepEqual(p.estados, [{ estado: 'processando' }, { estado: 'abrindo', destino }]);
});

test('mantém destino se replace lançar e limpa o link durante uma nova tentativa malsucedida', async t => {
  const abrir = t.mock.fn(() => { throw new DOMException('bloqueada', 'SecurityError'); });
  const p = preparar(async () => valido(), t, abrir);
  await p.tentar();
  assert.deepEqual(p.estados.at(-1), { estado: 'navegacao-impedida', destino });
  assert.equal(p.acao.href, destino);
  assert.equal(p.acao.hidden, false);
  p.fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  await p.tentar();
  assert.deepEqual(p.estados.at(-1), { estado: 'ausente', status: 404, pagina: null });
  assert.equal(p.acao.hidden, true);
  assert.equal(Object.hasOwn(p.acao, 'href'), false);
  assert.equal(abrir.mock.callCount(), 1);
  assert.equal(p.fetch.mock.callCount(), 2);
});

test('preserva a causa de rede e distingue uma rota inválida sem consultar novamente', async t => {
  const causa = new TypeError('falha de conexão');
  const abrir = t.mock.fn();
  const p = preparar(async () => { throw causa; }, t, abrir);
  await p.tentar();
  assert.equal(p.estados.at(-1).erro, causa);
  assert.equal(p.estados.at(-1).estado, 'falha-consulta');
  p.pagina.pathname = '/a.b';
  await p.tentar();
  assert.deepEqual(p.estados.at(-1), { estado: 'rota-invalida' });
  assert.equal(abrir.mock.callCount(), 0);
  assert.equal(p.fetch.mock.callCount(), 1);
});
