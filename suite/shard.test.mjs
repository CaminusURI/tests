import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { caminhoShard } from '../produto/src/shard.ts';

const arquivo = new URL('../config/caminus.json', import.meta.url);
const { banco: { shard: perfil } } = JSON.parse(readFileSync(arquivo, 'utf8'));

test('perfil inicial reproduz os seis caminhos do RCF e o limite de 64 bits', () => {
  // Os valores são os inteiros dos exemplos ~A, ~BA, ~Qa, ~qa, ~D_ e ~EA.
  for (const [valor, esperado] of [
    [0n, '_i.s/p1l1/0/0.json'], [64n, '_i.s/p1l1/4/0.json'],
    [1050n, '_i.s/p1l1/1/a.json'], [2714n, '_i.s/p1l1/9/a.json'],
    [255n, '_i.s/p1l1/f/f.json'], [256n, '_i.s/p1l1/0/0.json'],
    [(1n << 64n) - 1n, '_i.s/p1l1/f/f.json'],
  ]) {
    assert.equal(caminhoShard(valor, perfil), esperado);
    assert.equal(caminhoShard(valor, { ...perfil, layout: 'p1' }), esperado.replace('/p1l1/', '/p1/'));
  }
});

test('p1l1 distribui 10 mil emissões consecutivas entre os 256 arquivos', () => {
  const contagens = new Map();
  for (let valor = 0n; valor < 10000n; valor++) {
    const caminho = caminhoShard(valor, perfil);
    contagens.set(caminho, (contagens.get(caminho) ?? 0) + 1);
  }
  assert.equal(contagens.size, 256);
  assert.equal([...contagens.values()].filter(n => n === 40).length, 16);
  assert.equal([...contagens.values()].filter(n => n === 39).length, 240);
});

test('deriva a largura, os nomes e a extensão do perfil recebido', () => {
  const expansao = { ...perfil, layout: 'p2', buckets: 4096 };
  assert.equal(caminhoShard(256n, expansao), '_i.s/p2/1/0/0.json');
  const alternativo = { raiz: 'db', layout: 'v', buckets: 4, digitos: 'ab', extensao: 'bin' };
  assert.equal(caminhoShard(2n, alternativo), 'db/v/b/a.bin');
  assert.equal(caminhoShard(3n, { ...alternativo, buckets: 3 }), 'db/v/a/a.bin');
  assert.equal(caminhoShard(1n, { ...alternativo, buckets: 2 }), 'db/v/b.bin');
});

test('rejeita valores inválidos, colisões físicas e componentes de caminho ambíguos', () => {
  assert.throws(() => caminhoShard(-1n, perfil));
  assert.throws(() => caminhoShard(0, perfil));
  for (const alteracao of [
    { raiz: '..' }, { layout: 'a/b' }, { layout: '' }, { extensao: '../x' },
    { raiz: undefined }, { layout: null }, { extensao: 7 },
    { buckets: 0 }, { buckets: 2.5 }, { buckets: Number.MAX_SAFE_INTEGER + 1 },
    { digitos: '0' }, { digitos: '00' }, { digitos: 'aA' }, { digitos: '0/' },
  ]) {
    assert.throws(() => caminhoShard(0n, { ...perfil, ...alteracao }));
  }
});
