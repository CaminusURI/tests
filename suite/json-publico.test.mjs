import assert from 'node:assert/strict';
import { test } from 'node:test';
import { interpretarJsonPublico } from '../produto/src/json-publico.ts';

const bytes = texto => new TextEncoder().encode(texto);
const envelope = '["to.jcem",1,1,[["guia","https://example.org/ação"]]]';
const esperado = ['to.jcem', 1, 1, [['guia', 'https://example.org/ação']]];

test('aceita o JSON compacto e as quatro formas de espaço em branco do JSON', () => {
  for (const prefixo of ['', ' ', '\t', '\r', '\n', '\r\n\t  ', '\uFEFF', '\uFEFF \t']) {
    assert.deepEqual(interpretarJsonPublico(bytes(prefixo + envelope), 'application/json'), esperado);
  }
});

test('aceita tipos JSON, sufixos estruturados e cabeçalhos genéricos com prefixo de array', () => {
  for (const mime of [null, '', ' \t', 'application/json', 'TEXT/PLAIN; charset=UTF-8',
    'application/octet-stream', 'Application/Vnd.Exemplo+JSON; charset=utf-8']) {
    assert.deepEqual(interpretarJsonPublico(bytes('    ' + envelope), mime), esperado, String(mime));
  }
});

test('chama o parser uma única vez com o texto integral decodificado', t => {
  const observar = t.mock.method(JSON, 'parse');
  const texto = ' \t' + envelope + '\n';
  assert.deepEqual(interpretarJsonPublico(bytes(texto), null), esperado);
  assert.equal(observar.mock.callCount(), 1);
  assert.deepEqual(observar.mock.calls[0].arguments, [texto]);
});

test('recusa HTML, caracteres fora da gramática e UTF-8 inválido antes do parser', t => {
  const observar = t.mock.method(JSON, 'parse');
  for (const entrada of [bytes('<html>indisponível</html>'), bytes('   <!doctype html>'),
    bytes('\u00A0[]'), bytes('\uFEFF\uFEFF    []'), bytes('{"id":1}'), bytes(''),
    Uint8Array.of(0x5b, 0x22, 0xc3, 0x28, 0x22, 0x5d)]) {
    assert.throws(() => interpretarJsonPublico(entrada, 'application/json'), TypeError);
  }
  assert.equal(observar.mock.callCount(), 0);
});

test('não encaminha ao parser tipos incompatíveis ou malformados', t => {
  const observar = t.mock.method(JSON, 'parse');
  for (const mime of ['text/html', 'image/png', 'json', '/abc+json', 'application/+json',
    'bad type/test+json', 'application/x y+json', 'text/plain-extra', ';charset=utf-8']) {
    assert.throws(() => interpretarJsonPublico(bytes('    []'), mime), TypeError, mime);
  }
  assert.equal(observar.mock.callCount(), 0);
});

test('relata array truncado ou com dados após o fechamento como TypeError', () => {
  for (const texto of ['    [', '    [1,]', '    [] []']) {
    assert.throws(() => interpretarJsonPublico(bytes(texto), null), TypeError);
  }
});
