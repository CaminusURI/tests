import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonizarDestino, validarDestinoCanonico } from '../produto/src/destino.ts';

// Valores de referência do contrato «Canonização de destinos» do RCF.
const destinos = [
  ['HTTPS://EXAMPLE.COM:443', 'https://example.com/'],
  ['http://example.org:80', 'http://example.org/'],
  ['https://BÜCHER.example:8443/a', 'https://xn--bcher-kva.example:8443/a'],
  ['https://example.org./', 'https://example.org./'],
  ['http://127.1', 'http://127.0.0.1/'],
  ['https://example.org/a/%2E%2E/B//c/', 'https://example.org/B//c/'],
  ['https://example.org/p?', 'https://example.org/p?'],
  ['https://example.org/p#', 'https://example.org/p#'],
  ['https://example.org/%2F?#', 'https://example.org/%2F?#'],
  ['https://example.org/%20', 'https://example.org/%20'],
  ['https://example.org/a@b?x=@#@', 'https://example.org/a@b?x=@#@'],
  ['https://example.org?x=@', 'https://example.org/?x=@'],
  ['https://example.org#@', 'https://example.org/#@'],
  ['https://example.org/D%2f?b=%2F&a=1&a=2&sig=A+%2b#F', 'https://example.org/D%2f?b=%2F&a=1&a=2&sig=A+%2b#F'],
];

for (const [entrada, destino] of destinos) {
  test('canoniza e preserva o destino de ' + entrada, () => {
    assert.equal(canonizarDestino(entrada), destino);
    assert.equal(canonizarDestino(destino), destino);
    assert.equal(validarDestinoCanonico(destino), destino);
  });
  if (entrada !== destino) {
    test('o leitor exige a grafia canônica de ' + entrada, () => {
      assert.throws(() => validarDestinoCanonico(entrada), TypeError);
    });
  }
}

const invalidos = [
  undefined, null, 42, {}, '', 'relative', '//example.org/',
  'ftp://example.org/', 'https:example.org', 'https:///example.org',
  'https://?x=1', 'http://#f', 'https://@example.org/',
  'https://u:p@example.org', 'https://u@example.org?x',
  'https://example.org/a b', ' https://example.org', 'https://example.org/ ',
  'https://example.org/\t', 'https://example.org/\n', 'https://example.org/\u0000',
  'https://example.org/\u007f', 'https://example.org\\path',
  'https://example.org/%', 'https://example.org/?x=%A', 'https://example.org/#%ZZ',
  'https://example.org:65536', 'http://[:::]/',
];

for (const entrada of invalidos) {
  test('rejeita a entrada ' + JSON.stringify(entrada), () => {
    assert.throws(() => canonizarDestino(entrada), TypeError);
    assert.throws(() => validarDestinoCanonico(entrada), TypeError);
  });
}
