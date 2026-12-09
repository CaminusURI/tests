import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deflateSync, deflateRawSync, gzipSync } from 'node:zlib';
import { expandirZlib } from '../produto/src/expandir-zlib.ts';
import { gerarArquivoShard } from '../produto/src/gerar-arquivo-shard.ts';
import { lerDestinoShard } from '../produto/src/dados-shard.ts';

const { dados, banco } = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const texto = Buffer.from('Caminus · ação');
const arquivo = deflateSync(texto);

test('aceita saída vazia e teto exato, e rejeita o primeiro byte excedente', () => {
  assert.equal(expandirZlib(deflateSync(''), 0).length, 0);
  assert.deepEqual(Buffer.from(expandirZlib(arquivo, texto.length)), texto);
  assert.throws(() => expandirZlib(arquivo, texto.length - 1), RangeError);
  for (const limite of [-1, Infinity, 0.5, 2 ** 53]) assert.throws(() => expandirZlib(arquivo, limite), RangeError);
});

test('exige o checksum, um fluxo completo e o consumo integral da entrada', () => {
  const corrompido = Buffer.from(arquivo);
  corrompido[corrompido.length - 1] ^= 1;
  for (const entrada of [corrompido, arquivo.subarray(0, -1), Buffer.alloc(0),
    Buffer.concat([arquivo, Buffer.from([0])]), Buffer.concat([arquivo, arquivo]),
    gzipSync(texto), deflateRawSync(texto), deflateSync(texto, { dictionary: texto })]) {
    assert.throws(() => expandirZlib(entrada, 128), TypeError);
  }
});

test('recupera o shard binário do gerador com query, escapes e fragmento intactos', () => {
  const destino = 'https://example.org/' + 'artigo/'.repeat(30) + '?a=1&a=%2F#';
  const gerado = gerarArquivoShard([['~A', destino]], dados, banco);
  const texto = new TextDecoder('utf-8', { fatal: true }).decode(expandirZlib(gerado, dados.limiteLeituraBytes));
  assert.equal(lerDestinoShard(JSON.parse(texto), '~A', dados, banco), destino);
});
