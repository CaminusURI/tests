import assert from 'node:assert/strict';
import { setImmediate as proximoTurno } from 'node:timers/promises';
import { test } from 'node:test';
import { identificarPaginaErro, inspecionarRespostaErro } from '../produto/src/pagina-erro.ts';

const marcador = '<meta name="to-jcem-entry" content="resolver-404-v1">';
const bytes = texto => new TextEncoder().encode(texto);

test('atribui a página ao projeto apenas com início HTML e marcador completo nos primeiros 1024 bytes', () => {
  const inicio = '\uFEFF \t\r\n<html>ç';
  const espaco = 1024 - bytes(inicio + marcador).length;
  assert.equal(identificarPaginaErro(bytes(inicio + ' '.repeat(espaco) + marcador), null, marcador), 'projeto');
  assert.equal(identificarPaginaErro(bytes(inicio + ' '.repeat(espaco + 1) + marcador), null, marcador), 'html');
  assert.equal(identificarPaginaErro(bytes('<html>'), null, ''), 'html');
  assert.equal(identificarPaginaErro(bytes(JSON.stringify([marcador])), 'application/json', marcador), null);
});

test('reconhece a essência MIME HTML exata e só atribui a página pelo corpo', async () => {
  for (const tipo of ['TEXT/HTML; charset=utf-8', ' \tText/Html \t; charset=utf-8']) {
    assert.equal(identificarPaginaErro(bytes('texto'), tipo, marcador), 'html');
  }
  for (const tipo of [null, 'text/htmlx', 'text/html+xml']) {
    assert.equal(identificarPaginaErro(bytes('texto'), tipo, marcador), null);
  }
  assert.equal(await inspecionarRespostaErro(new Response(null, { headers: { 'Content-Type': 'text/html' } }), marcador), 'html');
});

test('reconstitui o marcador dividido entre blocos, inclusive com bloco vazio', async () => {
  const blocos = [bytes('<html>' + marcador.slice(0, 12)), bytes(''), bytes(marcador.slice(12))];
  const resposta = new Response(new ReadableStream({
    pull(controlador) {
      if (blocos.length) controlador.enqueue(blocos.shift());
      else controlador.close();
    },
  }, { highWaterMark: 0 }));
  assert.equal(await inspecionarRespostaErro(resposta, marcador), 'projeto');
  assert.equal(resposta.body.locked, false);
});

for (const tamanho of [1024, 1025]) {
  test(`interrompe a leitura em ${tamanho} bytes recebidos sem aguardar o cancelamento`, async () => {
    let leituras = 0;
    let cancelamentos = 0;
    let liberar;
    const pendente = new Promise(resolve => { liberar = resolve; });
    const resposta = new Response(new ReadableStream({
      pull(controlador) {
        leituras++;
        controlador.enqueue(bytes('<'.padEnd(tamanho)));
      },
      cancel() {
        cancelamentos++;
        return pendente;
      },
    }, { highWaterMark: 0 }));
    try {
      const resultado = inspecionarRespostaErro(resposta, marcador);
      assert.equal(await Promise.race([resultado, proximoTurno('pendente')]), 'html');
      assert.equal(leituras, 1);
      assert.equal(resposta.body.locked, false);
      assert.equal(cancelamentos, 1);
    } finally {
      liberar();
    }
  });
}

test('preserva a falha original de leitura e isola a falha do cancelamento', async () => {
  const erro = new Error('transporte interrompido');
  const falha = new Response(new ReadableStream({ pull(c) { c.error(erro); } }));
  await assert.rejects(inspecionarRespostaErro(falha, marcador), causa => causa === erro);
  assert.equal(falha.body.locked, false);
  const cancelamento = new Response(new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array(2048)); },
    cancel() { return Promise.reject(erro); },
  }, { highWaterMark: 0 }));
  assert.equal(await inspecionarRespostaErro(cancelamento, marcador), null);
  assert.equal(cancelamento.body.locked, false);
});
