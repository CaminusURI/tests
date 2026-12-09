import assert from 'node:assert/strict';
import { setImmediate as proximoTurno } from 'node:timers/promises';
import { test } from 'node:test';
import { verificarStatusResposta } from '../produto/src/status-resposta.ts';

const marcador = '<meta name="to-jcem-entry" content="resolver-404-v1">';

test('status 200 preserva o corpo original para o leitor de dados', async () => {
  const resposta = new Response(Uint8Array.of(0, 128, 255));
  assert.equal(await verificarStatusResposta(resposta, marcador), null);
  assert.equal(resposta.bodyUsed, false);
  assert.equal(resposta.body.locked, false);
  assert.deepEqual(new Uint8Array(await resposta.arrayBuffer()), Uint8Array.of(0, 128, 255));
});

test('404 e 410 identificam ausência mesmo quando o servidor oferece JSON', async () => {
  for (const status of [404, 410]) {
    for (const [corpo, tipo, pagina] of [
      ['<html>' + marcador, 'text/plain', 'projeto'],
      ['<html>Indisponível', 'application/json', 'html'],
      ['Mensagem do servidor', 'text/html', 'html'],
      ['["to.jcem",1,1,[]]', 'application/json', null],
      [null, 'text/plain', null],
    ]) {
      const resposta = new Response(corpo, { status, headers: { 'Content-Type': tipo } });
      assert.deepEqual(await verificarStatusResposta(resposta, marcador), { estado: 'ausente', status, pagina });
    }
  }
});

test('os demais status encerram sem ler o corpo nem depender da conclusão do descarte', async () => {
  for (const status of [201, 206, 301, 403, 429, 500, 503]) {
    let leituras = 0;
    let descartes = 0;
    let liberar;
    const pendente = new Promise(resolve => { liberar = resolve; });
    const corpo = new ReadableStream({
      pull() { leituras++; },
      cancel() {
        descartes++;
        return status === 503 ? Promise.reject(new Error('descarte interrompido')) : pendente;
      },
    }, { highWaterMark: 0 });
    try {
      const retorno = verificarStatusResposta(new Response(corpo, { status }), marcador);
      assert.deepEqual(await Promise.race([retorno, proximoTurno('pendente')]), { estado: 'http', status });
      assert.equal(leituras, 0);
      assert.equal(descartes, 1);
      assert.equal(corpo.locked, false);
    } finally {
      liberar();
    }
  }
});

test('aceita falha HTTP sem corpo e propaga erro de transporte durante inspeção de ausência', async () => {
  for (const status of [204, 304]) {
    assert.deepEqual(await verificarStatusResposta(new Response(null, { status }), marcador), { estado: 'http', status });
  }
  const erro = new Error('falha ao ler');
  const resposta = new Response(new ReadableStream({ start(c) { c.error(erro); } }), { status: 404 });
  await assert.rejects(verificarStatusResposta(resposta, marcador), causa => causa === erro);
  assert.equal(resposta.body.locked, false);
});
