import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { codificarPosicional } from '../produto/src/codigo-posicional.ts';
import { lerDestinoShard } from '../produto/src/dados-shard.ts';
import { gerarArquivoShard } from '../produto/src/gerar-arquivo-shard.ts';

const { dados, banco } = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const registros = Array.from({ length: 40 }, (_, i) => {
  const codigo = codificarPosicional(BigInt(i * 256), [...banco.alfabeto], BigInt(banco.maximo));
  return [banco.prefixo + codigo, 'https://example.org/artigo/' + i + '?x=1&x=2#'];
});

test('gera JSON direto quando compactar a entrada pequena aumentaria o download', () => {
  const bytes = gerarArquivoShard([['~A', 'https://a.co/']], dados, banco);
  assert.equal(new TextDecoder().decode(bytes), '["to.jcem",2,1,[["~A","0a.co/"]]]');
});

test('produz um fluxo zlib interoperável e determinístico para o shard denso', () => {
  const bytes = gerarArquivoShard(registros, dados, banco);
  assert.deepEqual(gerarArquivoShard([...registros].reverse(), dados, banco), bytes);
  const expandido = inflateSync(bytes, { maxOutputLength: dados.limiteBuildBytes });
  assert.ok(bytes.length < expandido.length);
  const shard = JSON.parse(expandido);
  for (const [codigo, destino] of registros) assert.equal(lerDestinoShard(shard, codigo, dados, banco), destino);
  assert.throws(() => gerarArquivoShard(registros, { ...dados, limiteBuildBytes: 240 }, banco), RangeError);
});
