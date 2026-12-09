import assert from 'node:assert/strict';
import { setImmediate as proximoTurno } from 'node:timers/promises';
import { test } from 'node:test';
import { examinarRespostaDados } from '../produto/src/resposta-dados.ts';

const marcador = '<meta name="to-jcem-entry" content="resolver-404-v1">';
const utf8 = texto => new TextEncoder().encode(texto);

function respostaEmBlocos(blocos, tipo, cancel) {
  const entrada = blocos[Symbol.iterator]();
  return new Response(new ReadableStream({
    pull(c) {
      const { done, value } = entrada.next();
      if (done) c.close();
      else if (value instanceof Error) c.error(value);
      else c.enqueue(value);
    },
    cancel,
  }, { highWaterMark: 0 }), { headers: tipo ? { 'Content-Type': tipo } : {} });
}

test('conserva todos os bytes de dados, antes, dentro e depois do bloco que cruza o prefixo', async () => {
  const bytes = Uint8Array.from({ length: 2500 }, (_, i) => i % 256);
  for (const corte of [0, 1, 1023, 1024, 1025, 1100]) {
    const tipo = 'application/octet-stream';
    const resposta = respostaEmBlocos([bytes.subarray(0, corte), bytes.subarray(corte, 1800), bytes.subarray(1800)], tipo);
    const resultado = await examinarRespostaDados(resposta, bytes.length, marcador);
    assert.deepEqual(resultado, { estado: 'dados', bytes, tipo });
    assert.equal(resposta.body.locked, false);
  }
});

test('200 HTML grande interrompe no prefixo sem aguardar o cancelamento', async () => {
  let liberar;
  const pendente = new Promise(r => { liberar = r; });
  try {
    for (const [tipo, inicio, pagina] of [
      ['application/json', '<html>' + marcador, 'projeto'],
      ['text/html; charset=utf-8', 'aviso do host', 'html'],
    ]) {
      let descartes = 0;
      const corpo = utf8(inicio.padEnd(1024) + 'x'.repeat(32768));
      const resposta = respostaEmBlocos([corpo.subarray(0, 10), corpo.subarray(10), new Error('leitura extra')], tipo, () => {
        descartes++;
        return pendente;
      });
      const resultado = examinarRespostaDados(resposta, 3, marcador);
      assert.deepEqual(await Promise.race([resultado, proximoTurno('pendente')]), { estado: 'html', pagina });
      assert.equal(descartes, 1);
      assert.equal(resposta.body.locked, false);
    }
  } finally { liberar(); }
});

test('rejeita excesso dos dados antes, durante e depois da fronteira de inspeção', async () => {
  for (const [limite, tamanhos] of [[0, [1]], [1023, [32768]], [1024, [1024, 1]], [2048, [1023, 1026]]]) {
    const resposta = respostaEmBlocos(tamanhos.map(n => new Uint8Array(n)), null, () => Promise.reject(new Error('descarte')));
    await assert.rejects(examinarRespostaDados(resposta, limite, marcador), RangeError);
    assert.equal(resposta.body.locked, false);
  }
});

test('protege os bytes se a origem reutilizar o buffer após a inspeção', async () => {
  function* blocos() {
    const bloco = new Uint8Array(1500).fill(1);
    yield bloco;
    bloco.fill(2);
    yield bloco;
  }
  const { bytes } = await examinarRespostaDados(respostaEmBlocos(blocos()), 3000, marcador);
  assert.deepEqual(bytes, Uint8Array.from({ length: 3000 }, (_, i) => i < 1500 ? 1 : 2));
});

test('distingue corpo ausente pelo MIME e rejeita limite inválido antes de ler uma 200', async () => {
  assert.deepEqual(await examinarRespostaDados(new Response(null), 0, marcador), {
    estado: 'dados', bytes: new Uint8Array(), tipo: null,
  });
  assert.deepEqual(await examinarRespostaDados(new Response(null, { headers: { 'Content-Type': 'text/html' } }), 0, marcador),
    { estado: 'html', pagina: 'html' });
  for (const limite of [-1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const entrada = new Response('[]');
    await assert.rejects(examinarRespostaDados(entrada, limite, marcador), RangeError);
    assert.equal(entrada.bodyUsed, false);
  }
});

test('preserva falhas de leitura em ambos os lados do prefixo e respeita o status', async () => {
  const causa = new Error('transporte interrompido');
  for (const tamanho of [1, 1024, 1070]) {
    const resposta = respostaEmBlocos([new Uint8Array(tamanho), causa]);
    await assert.rejects(examinarRespostaDados(resposta, tamanho, marcador), erro => erro === causa);
    assert.equal(resposta.body.locked, false);
  }
  assert.deepEqual(await examinarRespostaDados(new Response('<html>' + marcador, { status: 410 }), 0, marcador),
    { estado: 'ausente', status: 410, pagina: 'projeto' });
  assert.deepEqual(await examinarRespostaDados(new Response(null, { status: 204 }), 0, marcador),
    { estado: 'http', status: 204 });
});
