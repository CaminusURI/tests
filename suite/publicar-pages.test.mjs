import assert from 'node:assert/strict';
import { test } from 'node:test';
import { despacharPages, publicarPages, publicarRelease } from '../build/publicar-pages.ts';

const revisao = '0123456789abcdef0123456789abcdef01234567';

test('despacha a revisão explícita uma vez e devolve o ID fornecido pelo GitHub', async () => {
  const chamadas = [];
  const id = await despacharPages(revisao, 'main', async args => {
    chamadas.push(args);
    return '{"workflow_run_id":42}';
  });
  assert.equal(id, 42);
  assert.equal(chamadas.length, 1);
  assert.ok(chamadas[0].includes('repos/{owner}/{repo}/actions/workflows/publicar.yml/dispatches'));
  assert.ok(chamadas[0].includes('ref=main'));
  assert.ok(chamadas[0].includes('inputs[revisao]=' + revisao));
});

test('recusa revisão inválida antes da rede e resposta sem identificador após o despacho', async () => {
  let chamadas = 0;
  const gh = async () => { chamadas++; return '{}'; };
  await assert.rejects(despacharPages('HEAD', 'main', gh));
  assert.equal(chamadas, 0);
  await assert.rejects(despacharPages(revisao, 'main', gh));
  assert.equal(chamadas, 1);
});

test('só confirma o deploy do próprio despacho, concluído com sucesso para o SHA pedido', async () => {
  for (const estado of [
    { headSha: revisao, conclusion: 'success', status: 'completed' },
    { headSha: 'a'.repeat(40), conclusion: 'success', status: 'completed' },
    { headSha: revisao, conclusion: 'failure', status: 'completed' },
    { headSha: revisao, conclusion: '', status: 'in_progress' },
  ]) {
    const chamadas = [];
    const gh = async args => {
      chamadas.push(args);
      if (args[0] === 'api') return '{"workflow_run_id":42}';
      assert.deepEqual(args.slice(0, 3), ['run', chamadas.length === 2 ? 'watch' : 'view', '42']);
      if (args[1] === 'watch') {
        assert.ok(args.includes('--exit-status'));
        return '';
      }
      assert.deepEqual(args[args.indexOf('--json') + 1].split(',').sort(), Object.keys(estado).sort());
      return JSON.stringify(estado);
    };
    const resultado = publicarPages(revisao, 'main', gh);
    if (estado.headSha === revisao && estado.conclusion === 'success' && estado.status === 'completed') {
      assert.equal(await resultado, 42);
    } else {
      await assert.rejects(resultado);
    }
    assert.equal(chamadas.length, 3);
  }
});

test('propaga a falha de acompanhamento sem repetir o despacho', async () => {
  const chamadas = [];
  const gh = async args => {
    chamadas.push(args);
    if (args[0] === 'api') return '{"workflow_run_id":42}';
    throw new Error('execução cancelada');
  };
  await assert.rejects(publicarPages(revisao, 'main', gh), /execução cancelada/);
  assert.equal(chamadas.length, 2);
  assert.equal(chamadas[1][1], 'watch');
});

test('acompanha o mesmo ID quando o GitHub demora a disponibilizar a execução', async () => {
  let despachos = 0;
  const esperas = [];
  const gh = async args => {
    if (args[0] === 'api') {
      despachos++;
      return '{"workflow_run_id":42}';
    }
    if (args[1] === 'watch') {
      esperas.push(args[2]);
      if (esperas.length === 1) throw new Error('failed to get run: HTTP 404: Not Found');
      return '';
    }
    return JSON.stringify({ headSha: revisao, status: 'completed', conclusion: 'success' });
  };
  assert.equal(await publicarPages(revisao, 'main', gh), 42);
  assert.equal(despachos, 1);
  assert.deepEqual(esperas, ['42', '42']);
});

test('encerra após três consultas se o ID continuar indisponível', async () => {
  let consultas = 0;
  let despachos = 0;
  const gh = async args => {
    if (args[0] === 'api') {
      despachos++;
      return '{"workflow_run_id":42}';
    }
    assert.deepEqual(args.slice(0, 3), ['run', 'watch', '42']);
    consultas++;
    assert.ok(consultas <= 3);
    throw new Error('failed to get run: HTTP 404: Not Found');
  };
  await assert.rejects(publicarPages(revisao, 'main', gh), /HTTP 404/);
  assert.equal(despachos, 1);
  assert.equal(consultas, 3);
});

test('seleciona o workflow do release somente com versão estável explícita', async () => {
  const chamadas = [];
  const gh = async args => {
    chamadas.push(args);
    if (args[0] === 'api') return '{"workflow_run_id":17}';
    if (args[1] === 'watch') return '';
    return JSON.stringify({ headSha: revisao, status: 'completed', conclusion: 'success' });
  };
  for (const invalida of ['', 'latest', '1.00.1', '1.0.0-alpha']) {
    await assert.rejects(publicarRelease(revisao, 'main', gh, invalida));
  }
  assert.equal(chamadas.length, 0);
  assert.equal(await publicarRelease(revisao, 'main', gh, '0.1.0'), 17);
  assert.ok(chamadas[0].includes('repos/{owner}/{repo}/actions/workflows/release-produto.yml/dispatches'));
  assert.ok(chamadas[0].includes('inputs[versao]=0.1.0'));
  assert.ok(chamadas[0].includes('inputs[revisao]=' + revisao));
  assert.deepEqual(chamadas.slice(1).map(args => args.slice(0, 3)), [['run', 'watch', '17'], ['run', 'view', '17']]);
});
