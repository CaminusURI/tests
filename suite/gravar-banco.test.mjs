import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gravarBancoNoEstagio } from '../build/gravar-banco.ts';
import { distribuirShards } from '../produto/src/distribuir-shards.ts';
import { classificarRota } from '../produto/src/rotas.ts';

const perfil = JSON.parse(await readFile(new URL('../config/caminus.json', import.meta.url)));
const gravar = (dir, registros) => gravarBancoNoEstagio(dir, registros, perfil.dados, perfil.banco);
async function estagio(t) {
  const dir = await mkdtemp(join(tmpdir(), 'caminus-banco-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('lotes vazios e inválidos não criam arquivos no estágio', async t => {
  const dir = await estagio(t);
  assert.equal(await gravar(dir, []), 0);
  await assert.rejects(gravar(dir, [['~A', 'https://a.co/'], ['~B', 'https://a.co/']]), TypeError);
  assert.deepEqual(await readdir(dir), []);
});

test('dois escritores concorrentes preservam o banco do primeiro e os bytes públicos', async t => {
  const dir = await estagio(t);
  const lotes = ['a', 'b'].map(nome => [
    ['~A', 'https://' + nome + '.co/'], ['~B', 'https://' + nome + '.org/'],
  ]);
  const tentativas = await Promise.allSettled(lotes.map(lote => gravar(dir, lote)));
  const vencedor = tentativas.findIndex(tentativa => tentativa.status === 'fulfilled');
  assert.notEqual(vencedor, -1);
  assert.equal(tentativas[vencedor].value, 2);
  assert.equal(tentativas[1 - vencedor].reason.code, 'EEXIST');
  const lote = lotes[vencedor];
  const esperados = distribuirShards(lote, perfil.dados, perfil.banco);
  for (const [codigo] of lote) {
    const relativo = classificarRota('/' + codigo, perfil).arquivo.slice(1);
    assert.deepEqual(await readFile(join(dir, relativo)), Buffer.from(esperados.get(relativo)));
  }
});
