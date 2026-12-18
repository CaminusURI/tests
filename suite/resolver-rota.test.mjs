import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { DadosInvalidos, resolverRotaLiteral, resolverTentativa } from '../produto/src/resolver-rota.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url), 'utf8'));
const destino = 'https://example.org/a%2Fb?x=1&x=2#';
const envelope = (...registros) => JSON.stringify(['to.jcem', 1, 1, registros]);
const lista = (...registros) => JSON.stringify(registros);
const comAliases = (...registros) => JSON.stringify(['to.jcem', 2, 1, registros]);

test('resolve ambas as modalidades pelo HTTP real e conta as consultas por tentativa', async t => {
  const pedidos = [];
  let resposta;
  const servidor = createServer((req, res) => {
    pedidos.push([req.method, req.url]);
    res.writeHead(resposta.status, { 'Content-Type': resposta.tipo });
    res.end(resposta.corpo);
  });
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  t.after(() => new Promise(resolve => {
    servidor.close(resolve);
    servidor.closeAllConnections();
  }));
  const origem = 'http://127.0.0.1:' + servidor.address().port;
  const montagem = { ...perfil, aliasesPublicacao: ['https://pages.example/projeto/'] };
  const shard = '/_i.s/p1l1/0/0.json';
  const manual = '/guia/data.json';
  const pagina = '<html>' + perfil.resolvedor.marcador404;
  const binario = deflateSync(lista(['~A', '0example!fa%2Fb?x=1&x=2#']));
  const corrompido = Buffer.from(binario);
  corrompido[corrompido.length - 1] ^= 1;
  const sinal = new AbortController().signal;
  for (const caminho of ['/', '/_i.s/p1l1/0/0.json', '/a.b', '/~AA']) {
    assert.deepEqual(await resolverRotaLiteral(caminho, origem, sinal, perfil), { estado: 'rota-invalida' });
  }
  assert.deepEqual(pedidos, []);
  for (const [caminho, arquivo, status, tipo, corpo, esperado] of [
    ['/Guia/', manual, 200, 'application/json', envelope(['guia', destino]), { estado: 'destino', destino }],
    ['/guia', manual, 200, 'text/plain', envelope(['guia', destino]), { estado: 'destino', destino }],
    ['/~A', shard, 200, 'application/json', lista(['~A', destino]), { estado: 'destino', destino }],
    ['/~A', shard, 200, 'application/json', lista(['~A', '0example!fa%2Fb?x=1&x=2#']), { estado: 'destino', destino }],
    ['/~A', shard, 200, 'application/json', envelope(['~A', destino]), TypeError],
    ['/~A', shard, 200, 'application/json', binario, { estado: 'destino', destino }],
    ['/~A', shard, 200, 'application/octet-stream', binario, { estado: 'destino', destino }],
    ['/~A', shard, 200, 'application/octet-stream', corrompido, TypeError],
    ['/guia', manual, 200, 'application/octet-stream', deflateSync(envelope(['guia', destino])), TypeError],
    ['/~EA', shard, 200, 'application/json', lista(['~A', '0example!fguia#']), { estado: 'codigo-ausente' }],
    ['/~A', shard, 200, 'application/json', lista(['~A', '0example!fguia#'], ['~EA', '0!z']), TypeError],
    ['/guia', manual, 200, 'application/json', comAliases(['guia', '0example!fguia#']), TypeError],
    ['/~EA', shard, 200, 'application/json', lista(['~A', destino]), { estado: 'codigo-ausente' }],
    ['/guia/', manual, 404, 'text/plain', pagina, { estado: 'ausente', status: 404, pagina: 'projeto' }],
    ['/~A', shard, 410, 'text/plain', '', { estado: 'ausente', status: 410, pagina: null }],
    ['/~A', shard, 503, 'application/json', '[]', { estado: 'http', status: 503 }],
    ['/guia', manual, 200, 'text/html', pagina, { estado: 'html', pagina: 'projeto' }],
    ['/guia', manual, 200, 'application/json', '{', TypeError],
    ['/guia', manual, 200, 'application/json', envelope(['outro', destino]), TypeError],
    ['/~A', shard, 200, 'application/json', lista(['~A', destino], ['~B', destino]), TypeError],
    ['/guia', manual, 200, 'application/json', envelope(['guia', origem + '/Guia/?x#y']), TypeError],
    ['/~A', shard, 200, 'application/json', lista(['~A', 'https://pages.example/projeto/guia/data.json']), TypeError],
  ]) {
    resposta = { status, tipo, corpo };
    const antes = pedidos.length;
    const resultado = resolverRotaLiteral(caminho, origem, sinal, montagem);
    if (esperado === TypeError) await assert.rejects(resultado, erro => erro instanceof DadosInvalidos && erro.cause instanceof TypeError);
    else assert.deepEqual(await resultado, esperado);
    assert.deepEqual(pedidos.slice(antes), [['GET', arquivo]]);
  }
});

test('preserva a causa de falha da consulta e o sinal do chamador', async t => {
  const causa = new TypeError('consulta interrompida');
  const sinal = new AbortController().signal;
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    assert.equal(opcoes.signal, sinal);
    throw causa;
  });
  await assert.rejects(resolverRotaLiteral('/guia', 'https://example.org', sinal, perfil), erro => erro === causa);
  assert.equal(fetch.mock.callCount(), 1);
});

test('a tentativa inclui a leitura lenta do corpo no prazo e mantém um único GET', async t => {
  const curto = { ...perfil, resolvedor: { ...perfil.resolvedor, prazoMs: 25 } };
  let sinal;
  const obter = t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    sinal = opcoes.signal;
    return new Response(new ReadableStream({
      start(c) {
        c.enqueue(Uint8Array.of(91));
        sinal.addEventListener('abort', () => c.error(sinal.reason), { once: true });
      },
    }));
  });
  await assert.rejects(resolverTentativa('/guia', 'https://example.org', curto),
    erro => erro instanceof DOMException && erro.name === 'TimeoutError');
  assert.equal(sinal.aborted, true);
  assert.equal(obter.mock.callCount(), 1);
});
