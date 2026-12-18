import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lerDestinoShard, lerDestinoShardLiteral } from '../produto/src/dados-shard.ts';

const { dados, banco: atual } = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url), 'utf8'));
const banco = { ...atual, shard: { ...atual.shard, layout: 'p1' } };
const envelope = registros => ['to.jcem', 1, 1, registros];
test('p1l1 lê pares homogêneos e rejeita mistura, envelope, ordem, bucket e vizinho inválido', () => {
  const pares = [['~A', 'https://example.org/'], ['~EA', 'https://example.org/guia']];
  const consultar = lista => lerDestinoShard(lista, '~A', dados, atual);
  assert.equal(consultar(pares), pares[0][1]);
  assert.equal(lerDestinoShard(pares, '~EA', dados, atual), 'https://example.org/guia');
  for (const invalido of [envelope(pares), [...pares].reverse(), [pares[0], ['~B', pares[1][1]]],
    [pares[0], ['~EA', '0example!fguia']], [['~A', '0example!f'], pares[1]],
    [['~A', '0example!f'], ['~EA', '0!z']], [pares[0], ['~EA', pares[0][1]]]]) {
    assert.throws(() => consultar(invalido), TypeError);
  }
  const reduzido = { ...dados, aliases: { ...dados.aliases, limiteDestinosBytes: 20 } };
  assert.throws(() => lerDestinoShard(pares, '~A', reduzido, atual), RangeError);
});

const ler = (dado, codigo) => lerDestinoShardLiteral(dado, codigo, dados, banco);
// Valores 3328, 0 e 1792: mesmo resto por 256, em ordem ASCII dos códigos.
const registros = [
  ['~0A', 'https://example.org/primeiro'],
  ['~A', 'https://example.org/%2F?a=1&a=2#'],
  ['~cA', 'http://example.org/ultimo?'],
];

const aliases = { versao: 2, prefixos: { 0: 'https://' }, segmentos: { a: 'example.org/' }, limiteDestinosBytes: 40 };
const v2 = (...tuplas) => ['to.jcem', 2, 1, tuplas];
const lerVersao = (dado, codigo = '~A', perfil = aliases) =>
  lerDestinoShard(dado, codigo, { ...dados, aliases: perfil }, banco);

test('seleciona a versão pelo envelope e preserva a entrada exclusivamente literal', () => {
  const literal = envelope([['~A', 'https://example.org/']]);
  const codificado = v2(['~A', '0!a']);
  assert.equal(lerVersao(literal), 'https://example.org/');
  assert.equal(lerVersao(codificado), 'https://example.org/');
  assert.equal(lerVersao(codificado, '~EA'), null);
  assert.throws(() => ler(codificado, '~A'), TypeError);
  assert.throws(() => lerDestinoShard(codificado, '~A', { ...dados, aliases: undefined }, banco), TypeError);
  for (const dado of [['to.jcem', 3, 1, []], ['to.jcem', '2', 1, []],
    ['to.jcem', 2, 9, [['~A', '0!a']]], ['outro', 2, 1, [['~A', '0!a']]],
    ['to.jcem', 2, 1, []], [...codificado, 'autor']]) {
    assert.throws(() => lerVersao(dado), TypeError);
  }
  assert.throws(() => lerVersao(literal, '~A', { ...aliases, versao: 1 }), TypeError);
});

test('valida ordem, bucket, destino único e orçamento após encontrar a chave', () => {
  const primeiro = ['~A', '0!a'];
  for (const tuplas of [
    [primeiro, ['~EA', '0!a']], [primeiro, ['~B', '0!ax']], [primeiro, ['~0A', '0!ax']],
    [primeiro, ['~EA', '0!z']], [primeiro, ['~EA', '0!a', 'autor']], [primeiro, primeiro],
  ]) assert.throws(() => lerVersao(v2(...tuplas), '~A', { ...aliases, limiteDestinosBytes: 100 }), TypeError);
  const exato = { ...aliases, limiteDestinosBytes: 20 };
  assert.equal(lerVersao(v2(primeiro), '~A', exato), 'https://example.org/');
  assert.throws(() => lerVersao(v2(primeiro), '~A', { ...exato, limiteDestinosBytes: 19 }), RangeError);
  assert.throws(() => lerVersao(v2(primeiro, ['~EA', '0!ax'])), RangeError);
});

test('resolve cada posição e confirma ausência apenas em um shard íntegro do mesmo bucket', () => {
  for (const [codigo, destino] of registros) assert.equal(ler(envelope(registros), codigo), destino);
  assert.equal(ler(envelope(registros), '~EA'), null);
  assert.equal(ler(envelope([registros[1]]), '~A'), registros[1][1]);
  assert.throws(() => ler(envelope(registros), '~B'), TypeError);
});

test('rejeita identificação, versão, cardinalidade ou tupla incompatível', () => {
  for (const dado of [null, [], ['outro', 1, 1, registros], ['to.jcem', '1', 1, registros],
    ['to.jcem', 1, 2, registros], [...envelope(registros), 'extra'], envelope([]), envelope({}),
    envelope([{}]), envelope([[0, registros[0][1]]]), envelope([['~A']]),
    envelope([['~A', registros[0][1], 'autor']])]) {
    assert.throws(() => ler(dado, '~A'), TypeError);
  }
});

test('exige código de busca canônico mesmo quando os registros são válidos', () => {
  for (const codigo of ['', 'guia', '~', '~AA', '~A/', '~A%2F']) {
    assert.throws(() => ler(envelope(registros), codigo), TypeError);
  }
});

test('verifica vizinhos antes e depois de encontrar a chave', () => {
  const erros = [
    [[registros[1], ['~EA', 'HTTPS://EXAMPLE.ORG/']], '~A'],
    [[['~0A', 'https://example.org/%'], registros[1]], '~A'],
    [[registros[1], ['~EB', 'https://example.org/outro']], '~A'],
    [[registros[1], ['~AA', 'https://example.org/outro']], '~A'],
    [[registros[1], ['~EA', registros[1][1]]], '~A'],
    [[registros[1], ['~A', 'https://example.org/outro']], '~A'],
    [[registros[2], registros[1]], '~EA'],
  ];
  for (const [vizinhos, pedido] of erros) assert.throws(() => ler(envelope(vizinhos), pedido), TypeError);
});

test('usa o perfil recebido tanto no envelope quanto na derivação dos arquivos', () => {
  const perfilAlternativo = { ...dados, identificador: 'teste' };
  const bancoAlternativo = { ...banco, shard: { ...banco.shard, buckets: 2 } };
  const tuplas = [['~A', 'https://example.org/a'], ['~C', 'https://example.org/c']];
  assert.equal(lerDestinoShardLiteral(['teste', 1, 1, tuplas], '~C', perfilAlternativo, bancoAlternativo), tuplas[1][1]);
  assert.throws(() => ler(envelope(tuplas), '~C'), TypeError);
});
