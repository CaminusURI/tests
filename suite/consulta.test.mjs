import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultarArquivo } from '../produto/src/consulta.ts';

const origem = 'https://example.org:8443';
const arquivo = '/ensaio/_i.s/p1/4/0.json';

test('um único GET conserva o caminho, as opções, o sinal e a resposta intacta', async t => {
  const sinal = new AbortController().signal;
  for (const status of [200, 404, 410, 500]) {
    const resposta = new Response('dados', { status });
    const espiao = t.mock.method(globalThis, 'fetch', async () => resposta);
    try {
      assert.equal(await consultarArquivo(arquivo, origem, sinal), resposta);
      assert.equal(resposta.bodyUsed, false);
      assert.equal(espiao.mock.callCount(), 1);
      const [url, opcoes] = espiao.mock.calls[0].arguments;
      assert.equal(String(url), origem + arquivo);
      assert.deepEqual(opcoes, {
        method: 'GET', mode: 'same-origin', credentials: 'omit',
        cache: 'no-store', redirect: 'error', signal: sinal,
      });
    } finally {
      espiao.mock.restore();
    }
  }
});

test('rejeita entradas que mudariam a origem ou o caminho antes de chamar Fetch', async t => {
  const espiao = t.mock.method(globalThis, 'fetch', () => { throw new Error('rede inesperada'); });
  const sinal = new AbortController().signal;
  for (const caminho of ['guia/data.json', '//outro.invalid/x', '/\\outro.invalid/x',
    '/a?q=1', '/a#destino', '/a\nb', '/a/../b', '/a/%2E%2E/b']) {
    await assert.rejects(consultarArquivo(caminho, origem, sinal), TypeError);
  }
  for (const base of ['file://', 'ftp://example.org', 'https://user@example.org', origem + '/outra']) {
    await assert.rejects(consultarArquivo(arquivo, base, sinal), TypeError);
  }
  assert.equal(espiao.mock.callCount(), 0);
});

test('repassa a falha de rede ou cancelamento sem uma segunda consulta', async t => {
  for (const falha of [new TypeError('rede'), new DOMException('cancelado', 'AbortError')]) {
    const espiao = t.mock.method(globalThis, 'fetch', async () => { throw falha; });
    try {
      await assert.rejects(consultarArquivo(arquivo, origem, new AbortController().signal), e => e === falha);
      assert.equal(espiao.mock.callCount(), 1);
    } finally {
      espiao.mock.restore();
    }
  }
});
