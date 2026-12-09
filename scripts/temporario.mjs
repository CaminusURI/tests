import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function comTemporario(acao) {
  const pasta = await mkdtemp(join(tmpdir(), 'caminus-suite-'));
  try {
    return await acao(pasta);
  } finally {
    await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
