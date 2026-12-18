import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lerDestinoShard } from '../produto/src/dados-shard.ts';
import { serializarShard } from '../produto/src/serializar-shard.ts';

const { dados, banco: atual } = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const banco = { ...atual, shard: { ...atual.shard, layout: 'p1' } };
const a = Object.freeze(['~A', 'https://example.org/']);
const ea = Object.freeze(['~EA', 'https://example.org/a!b?x=%2F&x=1#']);

test('escreve JSON mínimo em ordem ASCII sem modificar os registros de origem', () => {
  const origem = Object.freeze([ea, a]);
  const ativo = serializarShard(origem, dados, atual);
  assert.equal(ativo.literal, JSON.stringify([a, ea]));
  assert.equal(ativo.comAliases, '[["~A","0example!f"],["~EA","0example!fa!!b?x=%2F&x=1#"]]');
  const resultado = serializarShard(origem, dados, banco);
  assert.equal(resultado.literal, '["to.jcem",1,1,[["~A","https://example.org/"],["~EA","https://example.org/a!b?x=%2F&x=1#"]]]');
  assert.equal(resultado.comAliases, '["to.jcem",2,1,[["~A","0example!f"],["~EA","0example!fa!!b?x=%2F&x=1#"]]]');
  assert.deepEqual(serializarShard([a, ea], dados, banco), resultado);
  for (const texto of Object.values(resultado)) {
    for (const [codigo, destino] of origem) {
      assert.equal(lerDestinoShard(JSON.parse(texto), codigo, dados, banco), destino);
    }
  }
});

test('recusa metadados, URLs não canônicas, duplicatas e registros de outro shard', () => {
  for (const registros of [[], [[...a, 'autoria']], [null], [[0, a[1]]], [a, a],
    [a, ['~EA', a[1]]], [a, ['~B', ea[1]]], [['~A', 'HTTPS://EXAMPLE.ORG/']]]) {
    assert.throws(() => serializarShard(registros, dados, banco), TypeError);
  }
});

test('usa as versões, a canonização e o orçamento configurados no perfil', () => {
  const perfil = { ...dados, identificador: 'teste', versaoLiteral: 3, versaoCanonizacao: 7,
    aliases: { ...dados.aliases, versao: 4, limiteDestinosBytes: 20 } };
  const textos = serializarShard([a], perfil, banco);
  assert.deepEqual(JSON.parse(textos.literal).slice(0, 3), ['teste', 3, 7]);
  assert.deepEqual(JSON.parse(textos.comAliases).slice(0, 3), ['teste', 4, 7]);
  assert.throws(() => serializarShard([a, ea], perfil, banco), RangeError);
});
