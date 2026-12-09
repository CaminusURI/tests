import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarCodecAliases } from '../produto/src/aliases.ts';

const prefixos = { 0: 'https://', 1: 'http://', 2: 'https://www.' };
const segmentos = { a: 'example.org/', b: 'articles/', c: '!a' };
const { codificar, decodificar } = criarCodecAliases(prefixos, segmentos);

test('reconstrói dígitos no corpo, expansões não recursivas e escapes', () => {
  for (const [valor, url] of [
    ['2!a!b102?x=%2F&x=%25#', 'https://www.example.org/articles/102?x=%2F&x=%25#'],
    ['0!a!c!!', 'https://example.org/!a!'],
    ['1!a?x=$2#', 'http://example.org/?x=$2#'],
  ]) {
    assert.equal(codificar(url), valor);
    assert.equal(decodificar(valor, Buffer.byteLength(url)), url);
  }
});

test('exige exatamente o orçamento UTF-8 para prefixo, segmento, escape e literal', () => {
  const codec = criarCodecAliases({ p: 'é://' }, { s: '文🧭' });
  for (const url of ['é://', 'é://文🧭', 'é://文🧭!', 'é://文🧭!ä', 'é://🧭']) {
    const valor = codec.codificar(url);
    const bytes = Buffer.byteLength(url);
    assert.equal(codec.decodificar(valor, bytes), url);
    assert.throws(() => codec.decodificar(valor, bytes - 1), RangeError);
  }
  for (const limite of [-1, 0.5, Infinity, NaN, 2 ** 53]) {
    assert.throws(() => decodificar('0', limite), RangeError);
  }
});

test('rejeita códigos desconhecidos, truncados e representações não canônicas', () => {
  for (const valor of [null, '', '9foo', '!a', '0!', '0!z', '0example.org/', '0www.!a']) {
    assert.throws(() => decodificar(valor, 256), TypeError);
  }
});

test('leitura e escrita usam o mesmo perfil capturado', () => {
  const p = { p: 'https://' };
  const s = { a: 'github.com/' };
  const codec = criarCodecAliases(p, s);
  p.p = 'http://';
  s.a = 'example.net/';
  assert.equal(codec.codificar('https://github.com/'), 'p!a');
  assert.equal(codec.decodificar('p!a', 19), 'https://github.com/');
});
