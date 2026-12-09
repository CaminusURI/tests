import assert from 'node:assert/strict';
import fs, { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { lerAcervoManual } from '../build/ler-acervo-manual.ts';

const perfil = JSON.parse(await readFile(new URL('../config/caminus.json', import.meta.url)));
async function criarRaiz(t) {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-acervo-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  return raiz;
}
async function cadastrar(raiz, codigo, destino) {
  const relativo = codigo + '/data.json';
  const json = JSON.stringify(['to.jcem', 1, 1, [[codigo, destino]]], null, 2);
  const bytes = Buffer.from('\uFEFF' + json.replaceAll('\n', '\r\n') + '\r\n');
  await mkdir(join(raiz, codigo), { recursive: true });
  await writeFile(join(raiz, relativo), bytes);
  return { relativo, codigo, destino, bytes };
}

test('lê todo o acervo em ordem estável e conserva os bytes escritos à mão', async t => {
  const raiz = await criarRaiz(t);
  assert.deepEqual(await lerAcervoManual(raiz, perfil), []);
  const filho = await cadastrar(raiz, 'guia/inicio', 'https://example.org/b?x=%2F#');
  const pai = await cadastrar(raiz, 'guia', 'https://example.org/a');
  await writeFile(join(raiz, 'anotacoes.txt'), 'registro de trabalho');
  assert.deepEqual(await lerAcervoManual(raiz, perfil), [pai, filho]);
});

test('identifica os arquivos duplicados e o arquivo inválido sem devolver o lote parcial', async t => {
  const raiz = await criarRaiz(t);
  const { destino } = await cadastrar(raiz, 'a', 'https://example.org/');
  await cadastrar(raiz, 'b', destino);
  await assert.rejects(lerAcervoManual(raiz, perfil), /a\/data\.json.*b\/data\.json/);
  await writeFile(join(raiz, 'b', 'data.json'), '[');
  await assert.rejects(lerAcervoManual(raiz, perfil),
    erro => erro.message.includes('b/data.json') && erro.cause instanceof TypeError);
});

test('recusa arquivo acima do teto antes de chamar readFile', async t => {
  const raiz = await criarRaiz(t);
  const entrada = await cadastrar(raiz, 'guia', 'https://example.org/');
  const limitado = { ...perfil, dados: { ...perfil.dados, limiteBuildBytes: entrada.bytes.length - 1 } };
  const leitura = t.mock.method(fs, 'readFile');
  syncBuiltinESMExports();
  try {
    await assert.rejects(lerAcervoManual(raiz, limitado), /limite de bytes: guia\/data\.json/);
    assert.equal(leitura.mock.callCount(), 0);
  } finally {
    leitura.mock.restore();
    syncBuiltinESMExports();
  }
});
