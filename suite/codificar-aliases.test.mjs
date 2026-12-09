import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarCodificadorAliases } from '../produto/src/codificar-aliases.ts';

const prefixos = { 0: 'https://', 1: 'http://', 2: 'https://www.', 3: 'http://www.' };

test('seleciona sempre a expansão mais longa, inclusive no prefixo', () => {
  for (const segmentos of [{ a: 'example', b: 'example.org/' }, { b: 'example.org/', a: 'example' }]) {
    const codificar = criarCodificadorAliases(prefixos, segmentos);
    assert.equal(codificar('https://www.example.org/example'), '2!b!a');
    assert.equal(codificar('http://www.example.org/'), '3!b');
  }
});

test('protege exclamações e conserva escapes, literais, query e fragmento', () => {
  const codificar = criarCodificadorAliases(prefixos, { a: 'example.com/' });
  assert.equal(codificar('https://www.example.org/a!b?x=%2F#'), '2example.org/a!!b?x=%2F#');
  assert.equal(codificar('http://example.com/!a!!/$2/🧭?x=%25&x=%2f#'), '1!a!!a!!!!/$2/🧭?x=%25&x=%2f#');
  assert.throws(() => codificar('ftps://example.com/'), TypeError);
});

test('captura as tabelas do perfil e aceita um perfil sem segmentos', () => {
  const inicio = { a: 'https://' };
  const segmentos = {};
  const codificar = criarCodificadorAliases(inicio, segmentos);
  inicio.a = 'http://';
  segmentos.b = '.org/';
  assert.equal(codificar('https://example.org/!'), 'aexample.org/!!');
});

test('rejeita perfis incapazes de identificar as expansões sem ambiguidade', () => {
  for (const tabela of [null, [], { aa: 'x' }, { 'á': 'x' }, { '\n': 'x' }, { '!': 'x' },
    { a: '' }, { a: 1 }, { a: 'x', b: 'x' }]) {
    assert.throws(() => criarCodificadorAliases(prefixos, tabela), TypeError);
    assert.throws(() => criarCodificadorAliases(tabela, {}), TypeError);
  }
  assert.throws(() => criarCodificadorAliases({}, {}), TypeError);
});
