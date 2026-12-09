import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarLeitorParAliases } from '../produto/src/dados-aliases.ts';

const perfil = { versao: 2, prefixos: { 0: 'https://' }, segmentos: { a: 'example.org/' } };
const registro = ['~A', '0!a'];
const vizinho = ['~EA', '0!a%2F?x=1&x=1#'];
const esperado = ['~A', 'https://example.org/'];
const esperadoVizinho = ['~EA', 'https://example.org/%2F?x=1&x=1#'];
const bytes = Buffer.byteLength(esperado[1]) + Buffer.byteLength(esperadoVizinho[1]);

test('o limite cobre os destinos expandidos de todas as tuplas', () => {
  const ler = criarLeitorParAliases({ ...perfil, limiteDestinosBytes: bytes });
  assert.deepEqual(ler(registro), esperado);
  assert.deepEqual(ler(vizinho), esperadoVizinho);
  assert.throws(() => ler(registro), RangeError);
  const curto = criarLeitorParAliases({ ...perfil, limiteDestinosBytes: bytes - 1 });
  assert.deepEqual(curto(registro), esperado);
  assert.throws(() => curto(vizinho), RangeError);
});

test('rejeita metadados, representação inválida e URL fora da forma canônica', () => {
  const ler = criarLeitorParAliases({ ...perfil, limiteDestinosBytes: 100 });
  for (const tupla of [[...registro, 'autor'], [null, '0!a'], ['~A', 42], ['~A', '0!z'],
    ['~A', '0EXAMPLE.ORG/'], ['~A', '0usuario@example.org/']]) {
    assert.throws(() => ler(tupla), TypeError);
  }
});

test('o orçamento é próprio de cada shard e exige inteiro seguro', () => {
  for (const limiteDestinosBytes of [NaN, -1, 1.5, 2 ** 53]) {
    assert.throws(() => criarLeitorParAliases({ ...perfil, limiteDestinosBytes }), RangeError);
  }
  for (let i = 0; i < 2; i++) {
    const ler = criarLeitorParAliases({ ...perfil, limiteDestinosBytes: 20 });
    assert.deepEqual(ler(registro), esperado);
  }
});
