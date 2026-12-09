import assert from 'node:assert/strict';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { comTemporario } from './temporario.mjs';

test('remove o diretório temporário com os cadastros gerados tanto no sucesso quanto na falha', async () => {
  for (const falhar of [false, true]) {
    let pasta;
    const acao = comTemporario(async dir => {
      pasta = dir;
      await mkdir(join(dir, '_i.estado'));
      await writeFile(join(dir, '_i.estado', 'operacoes.json'), '[]');
      if (falhar) throw Error('ensaio interrompido');
    });
    if (falhar) await assert.rejects(acao, /ensaio interrompido/);
    else await acao;
    await assert.rejects(access(pasta), { code: 'ENOENT' });
  }
});
