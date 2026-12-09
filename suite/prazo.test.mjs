import assert from 'node:assert/strict';
import { setImmediate as proximoTurno } from 'node:timers/promises';
import { test } from 'node:test';
import { comPrazo } from '../produto/src/prazo.ts';

function relogio(t) {
  let agora = 0;
  let sequencia = 0;
  const timers = new Map();
  t.mock.method(performance, 'now', () => agora);
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const id = ++sequencia;
    timers.set(id, { fn, quando: agora + ms });
    return id;
  });
  t.mock.method(globalThis, 'clearTimeout', id => timers.delete(id));
  return {
    timers,
    avancar(ms) { agora += ms; },
    disparar() {
      for (const [id, timer] of timers) {
        if (timer.quando <= agora) {
          timers.delete(id);
          timer.fn();
        }
      }
    },
  };
}

const expirou = erro => erro instanceof DOMException && erro.name === 'TimeoutError';

test('prazo inválido impede a chamada da tarefa', async () => {
  for (const ms of [0, -1, 1.5, Infinity, NaN, 2147483648]) {
    let iniciou = false;
    await assert.rejects(async () => comPrazo(ms, async () => { iniciou = true; }), RangeError);
    assert.equal(iniciou, false);
  }
});

test('preserva o valor e a causa de erro a tempo e libera todos os timers', async t => {
  const r = relogio(t);
  const causa = new Error('origem');
  assert.equal(await comPrazo(2147483647, async () => 42), 42);
  await assert.rejects(comPrazo(10, async () => { throw causa; }), erro => erro === causa);
  await assert.rejects(comPrazo(10, () => { throw causa; }), erro => erro === causa);
  assert.equal(r.timers.size, 0);
});

test('prazo encerra a tentativa que ignora o sinal e observa sua rejeição tardia', async t => {
  const r = relogio(t);
  let sinal, falhar;
  const resultado = comPrazo(10, s => {
    sinal = s;
    return new Promise((_, reject) => { falhar = reject; });
  }).catch(erro => erro);
  r.avancar(10);
  r.disparar();
  const observado = await Promise.race([resultado, proximoTurno('pendente')]);
  falhar(new Error('erro posterior'));
  assert.ok(expirou(observado), 'a tentativa deve rejeitar com TimeoutError já no vencimento');
  assert.equal(sinal.aborted, true);
  assert.equal(r.timers.size, 0);
});

for (const modo of ['valor', 'rejeição', 'exceção síncrona']) {
  test('confere o relógio antes de entregar ' + modo + ' após ocupar a thread', async t => {
    const r = relogio(t);
    let sinal;
    const causa = new Error('tardio');
    await assert.rejects(comPrazo(10, s => {
      sinal = s;
      r.avancar(10);
      if (modo === 'exceção síncrona') throw causa;
      return modo === 'rejeição' ? Promise.reject(causa) : Promise.resolve('tardio');
    }), expirou);
    assert.equal(sinal.aborted, true);
    assert.equal(r.timers.size, 0);
  });
}

test('o cancelamento de uma tentativa não interfere na outra', async t => {
  const r = relogio(t);
  let primeiro, segundo, concluir;
  const curta = comPrazo(3, sinal => {
    primeiro = sinal;
    return new Promise((_, reject) => sinal.addEventListener('abort', () => reject(sinal.reason)));
  }).catch(erro => erro);
  const longa = comPrazo(10, sinal => {
    segundo = sinal;
    return new Promise(resolve => { concluir = resolve; });
  });
  r.avancar(3);
  r.disparar();
  concluir('ok');
  assert.equal(await longa, 'ok');
  assert.ok(expirou(await curta));
  assert.notEqual(primeiro, segundo);
  assert.equal(segundo.aborted, false);
  assert.equal(r.timers.size, 0);
});
