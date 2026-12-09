import assert from 'node:assert/strict';
import { setImmediate as proximoTurno } from 'node:timers/promises';
import { test } from 'node:test';
import { lerCorpoLimitado } from '../produto/src/corpo-resposta.ts';

function respostaEmBlocos(blocos, cancelar) {
  const entrada = blocos[Symbol.iterator]();
  return new Response(new ReadableStream({
    pull(controlador) {
      const { value, done } = entrada.next();
      if (done) controlador.close();
      else if (value instanceof Error) controlador.error(value);
      else controlador.enqueue(value);
    },
    cancel: cancelar,
  }, { highWaterMark: 0 }));
}

test('valida um limite inteiro seguro antes de ler o corpo', async () => {
  for (const limite of [-1, 1.25, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(lerCorpoLimitado(new Response(null), limite), RangeError);
  }
});

test('aceita corpo ausente ou vazio e preserva a ordem no limite exato', async () => {
  assert.deepEqual(await lerCorpoLimitado(new Response(null), 0), new Uint8Array());
  const vazio = respostaEmBlocos([new Uint8Array()]);
  assert.deepEqual(await lerCorpoLimitado(vazio, 0), new Uint8Array());
  const resposta = respostaEmBlocos([Uint8Array.of(3, 1), new Uint8Array(), Uint8Array.of(2)]);
  assert.deepEqual(await lerCorpoLimitado(resposta, 3), Uint8Array.of(3, 1, 2));
  assert.equal(resposta.body.locked, false);
});

test('rejeita o byte excedente mesmo que o bloco anterior esgote o saldo', async () => {
  for (const [blocos, limite] of [
    [[Uint8Array.of(1)], 0],
    [[Uint8Array.of(1), new Uint8Array(), Uint8Array.of(2)], 1],
    [[Uint8Array.of(1, 2)], 1],
  ]) {
    let cancelamentos = 0;
    const resposta = respostaEmBlocos(blocos, () => { cancelamentos++; });
    await assert.rejects(lerCorpoLimitado(resposta, limite), RangeError);
    assert.equal(cancelamentos, 1);
    assert.equal(resposta.body.locked, false);
  }
});

test('rejeita o excesso e libera o leitor enquanto o cancelamento está pendente', async () => {
  let liberar;
  const pendente = new Promise(resolve => { liberar = resolve; });
  const resposta = respostaEmBlocos([Uint8Array.of(1, 2)], () => pendente);
  const resultado = lerCorpoLimitado(resposta, 1).then(() => null, erro => erro);
  try {
    const observado = await Promise.race([resultado, proximoTurno('pendente')]);
    assert.ok(observado instanceof RangeError);
    assert.equal(resposta.body.locked, false);
  } finally {
    liberar();
    await resultado;
  }
});

test('mantém o erro de limite quando o cancelamento falha', async () => {
  const resposta = respostaEmBlocos([Uint8Array.of(1, 2)], () => Promise.reject(new Error('cancelamento')));
  await assert.rejects(lerCorpoLimitado(resposta, 1), RangeError);
  assert.equal(resposta.body.locked, false);
});

test('propaga falha de leitura mesmo depois do último byte permitido', async () => {
  const causa = new Error('corpo interrompido');
  const resposta = respostaEmBlocos([Uint8Array.of(1), causa]);
  await assert.rejects(lerCorpoLimitado(resposta, 1), erro => erro === causa);
  assert.equal(resposta.body.locked, false);
});

test('preserva os bytes quando a origem reutiliza o mesmo buffer', async () => {
  function* blocos() {
    const buffer = Buffer.from([1]);
    yield buffer;
    buffer[0] = 2;
    yield buffer;
  }
  assert.deepEqual(await lerCorpoLimitado(respostaEmBlocos(blocos()), 3), Uint8Array.of(1, 2));
});
