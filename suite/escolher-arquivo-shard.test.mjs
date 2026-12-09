import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync, inflateSync } from 'node:zlib';
import { escolherArquivoShard } from '../produto/src/escolher-arquivo-shard.ts';

const ler = bytes => new TextDecoder().decode(bytes);
const comprimir = bytes => deflateSync(bytes, { level: 6 });

test('exclui o JSON acima do limite antes de acionar o compressor', () => {
  for (const jsons of [{ literal: 'á'.repeat(50), comAliases: 'b' },
    { literal: 'b', comAliases: 'á'.repeat(50) }]) {
    const chamadas = [];
    const arquivo = escolherArquivoShard(jsons, 1, bytes => {
      chamadas.push(ler(bytes));
      return comprimir(bytes);
    });
    assert.deepEqual(chamadas, ['b']);
    assert.equal(ler(arquivo), 'b');
  }
});

test('rejeita orçamento inválido ou ambos os textos inelegíveis sem compactar', () => {
  const jsons = { literal: 'é', comAliases: 'ê' };
  for (const limite of [-1, 0, 1, 0.5, NaN, Infinity, 2 ** 53]) {
    assert.throws(() => escolherArquivoShard(jsons, limite, () => assert.fail('compressão indevida')), RangeError);
  }
});

test('prioriza JSON direto no empate e preserva a ordem literal antes de aliases', () => {
  const texto = { literal: 'aaaa', comAliases: 'bbbb' };
  assert.equal(ler(escolherArquivoShard(texto, 4, () => Uint8Array.of(1, 2, 3, 4))), 'aaaa');
  const compactado = escolherArquivoShard(texto, 4, b => Uint8Array.of(b[0]));
  assert.deepEqual(compactado, Uint8Array.of(97));
  assert.equal(ler(escolherArquivoShard({ ...texto, comAliases: 'bb' }, 4, () => Uint8Array.of(1, 2))), 'bb');
});

test('seleciona pelo tamanho integral com zlib real e respeita o teto expandido', () => {
  const jsons = { literal: 'a'.repeat(1000), comAliases: 'abcdefghijklmnopqrstuvwxyz0123456789' };
  for (const limite of [36, 1000]) {
    const entradas = Object.values(jsons).map(s => Buffer.from(s)).filter(b => b.length <= limite);
    const candidatos = [...entradas, ...entradas.map(comprimir)];
    const menor = candidatos.reduce((a, b) => b.length < a.length ? b : a);
    const arquivo = escolherArquivoShard(jsons, limite, comprimir);
    assert.deepEqual(Buffer.from(arquivo), menor);
    if (limite === 1000) assert.equal(ler(inflateSync(arquivo)), jsons.literal);
  }
});
