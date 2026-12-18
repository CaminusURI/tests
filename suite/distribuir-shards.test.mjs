import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { distribuirShards } from '../produto/src/distribuir-shards.ts';
import { expandirZlib } from '../produto/src/expandir-zlib.ts';
import { lerDestinoShard } from '../produto/src/dados-shard.ts';
import { classificarRota } from '../produto/src/rotas.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const gerar = registros => distribuirShards(registros, perfil.dados, perfil.banco);
const registros = Object.freeze([
  Object.freeze(['~B', 'https://b.co/']),
  Object.freeze(['~EA', 'https://example.org/' + 'artigo/'.repeat(30) + '?x=%2F&x=2#']),
  Object.freeze(['~A', 'https://example.org/']),
]);

test('monta só buckets ocupados com caminhos, conteúdo e ordem reproduzíveis', () => {
  const arquivos = gerar(registros);
  assert.deepEqual([...arquivos.keys()], ['_i.s/p1l1/0/0.json', '_i.s/p1l1/0/1.json', '_i.s/p1/0/0.json', '_i.s/p1/0/1.json']);
  assert.deepEqual([...gerar([...registros].reverse())], [...arquivos]);
  for (const [codigo, url] of registros) {
    const rota = classificarRota('/' + codigo, perfil);
    const bytes = arquivos.get(rota.arquivo.slice(1));
    const json = bytes[0] === 0x78 ? expandirZlib(bytes, perfil.dados.limiteLeituraBytes) : bytes;
    assert.equal(lerDestinoShard(JSON.parse(new TextDecoder().decode(json)), codigo, perfil.dados, perfil.banco), url);
  }
  assert.equal(gerar([]).size, 0);
});

test('rejeita duplicação entre buckets e erros de código ou de tupla', () => {
  for (const lote of [
    [['~A', registros[0][1]], registros[0]],
    [registros[0], ['~B', 'https://outro.example/']],
    [[...registros[0], 'titular']], [['guia', registros[0][1]]], [['~B', 'HTTPS://B.CO/']],
  ]) assert.throws(() => gerar(lote), TypeError);
});
