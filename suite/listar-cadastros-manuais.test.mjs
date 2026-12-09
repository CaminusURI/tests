import assert from 'node:assert/strict';
import fs, { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { listarCadastrosManuais } from '../build/listar-cadastros-manuais.ts';

async function preparar(t) {
  const pasta = await mkdtemp(join(tmpdir(), 'caminus-manual-'));
  t.after(() => rm(pasta, { force: true, recursive: true }));
  return pasta;
}

test('seleciona o nome configurado, inclusive em pai e filho, e ordena caminhos relativos', async t => {
  const raiz = await preparar(t);
  const listar = () => listarCadastrosManuais(raiz, 'rota.json');
  assert.deepEqual(await listar(), []);
  for (const pasta of ['z', 'a/sub', 'b']) await mkdir(join(raiz, pasta), { recursive: true });
  for (const arquivo of ['z/rota.json', 'a/sub/rota.json', 'a/rota.json', 'b/Rota.json', 'a/data.json']) {
    await writeFile(join(raiz, arquivo), 'conteúdo não interpretado nesta etapa');
  }
  assert.deepEqual(await listar(), ['a/rota.json', 'a/sub/rota.json', 'z/rota.json']);
});

test('rejeita cadastro diretamente na raiz', async t => {
  const raiz = await preparar(t);
  await writeFile(join(raiz, 'data.json'), '[]');
  await assert.rejects(listarCadastrosManuais(raiz, 'data.json'), /data\.json/);
});

test('rejeita diretório com o nome reservado ao arquivo de cadastro', async t => {
  const raiz = await preparar(t);
  await mkdir(join(raiz, 'guia', 'data.json'), { recursive: true });
  await assert.rejects(listarCadastrosManuais(raiz, 'data.json'), /data\.json/);
});

test('propaga raiz ausente e rejeita arquivo fornecido como raiz', async t => {
  const raiz = await preparar(t);
  await assert.rejects(listarCadastrosManuais(join(raiz, 'ausente'), 'data.json'), { code: 'ENOENT' });
  const arquivo = join(raiz, 'outro');
  await writeFile(arquivo, '');
  await assert.rejects(listarCadastrosManuais(arquivo, 'data.json'));
});

test('rejeita links de diretório na raiz e abaixo dela', async t => {
  const pasta = await preparar(t);
  const raiz = join(pasta, 'manual');
  const outra = join(pasta, 'externa');
  await mkdir(raiz);
  await mkdir(outra);
  const link = join(raiz, 'atalho');
  await symlink(outra, link, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(listarCadastrosManuais(link, 'data.json'), /LINK/i);
  await assert.rejects(listarCadastrosManuais(raiz, 'data.json'), /LINK/i);
});

test('não devolve inventário parcial se a leitura de uma subpasta falhar', async t => {
  const raiz = await preparar(t);
  const privada = join(raiz, 'privada');
  await mkdir(privada);
  const falha = Object.assign(new Error('acesso negado'), { code: 'EACCES', path: privada });
  const readdir = fs.readdir;
  const leitura = t.mock.method(fs, 'readdir', (pasta, opcoes) => {
    if (pasta === privada) return Promise.reject(falha);
    return readdir(pasta, opcoes);
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(listarCadastrosManuais(raiz, 'data.json'), erro => erro === falha);
  } finally {
    leitura.mock.restore();
    syncBuiltinESMExports();
  }
});
