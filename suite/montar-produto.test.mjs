import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { aplicarPedido, estadoInicial } from '../gestao/operacoes.ts';
import { resolverRotaLiteral } from '../produto/src/resolver-rota.ts';
import perfil from '../config/caminus.json' with { type: 'json' };

const executar = promisify(execFile);
const scriptBuild = fileURLToPath(new URL('../build/montar-produto.ts', import.meta.url));
const python = process.platform === 'win32' ? 'python' : 'python3';

test('instala o ZIP isolado e publica apenas os HTMLs e os registros da instalação', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'caminus-instalacao-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const repo = join(temp, 'instalação');
  const estagio = join(temp, 'pages');
  await mkdir(repo);
  const pacote = process.env.CAMINUS_ZIP;
  assert.ok(pacote, 'Execute pelo verificador da suíte com os ZIPs da revisão.');
  const { stdout } = await executar(python, ['-m', 'zipfile', '-e', pacote, repo]);
  assert.equal(stdout.trim(), '');
  const cli = (...args) => executar(process.execPath, ['_i.actions/caminus.mjs', 'montar', ...args], { cwd: repo });
  await cli(estagio);
  assert.deepEqual((await readdir(estagio)).sort(), ['404.html', 'index.html']);
  for (const nome of ['404.html', 'index.html']) {
    assert.deepEqual(await readFile(join(estagio, nome)), await readFile(join(repo, nome)), nome);
  }
  const antes = await readFile(join(estagio, '404.html'));
  await assert.rejects(cli(estagio), /vazio/);
  assert.deepEqual(await readFile(join(estagio, '404.html')), antes);

  const escrita = (codigo, destino) => JSON.stringify(['to.jcem', 1, 1, [[codigo, destino]]], null, 2) + '\n';
  const manuais = [['guia', 'https://example.org/indice'], ['guia/inicio', 'https://example.org/manual']];
  for (const [codigo, destino] of manuais) {
    await mkdir(join(repo, codigo), { recursive: true });
    await writeFile(join(repo, codigo, 'data.json'), escrita(codigo, destino));
  }
  await writeFile(join(repo, 'guia', 'notas.md'), 'Fora do Pages');
  const url = 'https://example.org/banco';
  const estado = aplicarPedido(estadoInicial(), { tipo: 'criar', destino: url }, {
    repo: 'teste/isolado', issue: '37', numero: 1, titular: '1', ator: '1', mantenedor: false,
    revisao: '2026-01-01T00:00:00Z',
    politica: { issues:{ ativa:true, criar:'autenticado', alterar:'nenhum', remover:'nenhum' },
      integracoes:{ ativa:false, permissoes:{}, instalacoes:{} } },
    acesso: { ator:'1', autenticado:true, colaborador:false, proprietario:false },
    base: 'https://curto.example/', ocupados: [], manuais,
  });
  await mkdir(join(repo, '_i.estado'));
  await writeFile(join(repo, '_i.estado', 'operacoes.json'), JSON.stringify(estado));
  const completa = join(temp, 'publicada');
  await cli(completa, 'https://curto.example/projeto/');
  assert.deepEqual((await readdir(completa)).sort(), ['404.html', '_i.s', 'guia', 'index.html']);
  assert.deepEqual((await readdir(join(completa, 'guia'))).sort(), ['data.json', 'inicio']);
  assert.match(await readFile(join(completa, '404.html'), 'utf8'), /<meta name="caminus-base" content="\/projeto\/">/);
  for (const [codigo, destino] of manuais) {
    assert.equal(await readFile(join(completa, codigo, 'data.json'), 'utf8'), escrita(codigo, destino));
  }
  const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    const caminho = new URL(url).pathname;
    pedidos.push([opcoes.method, caminho]);
    assert.ok(caminho.startsWith('/projeto/'));
    return new Response(await readFile(join(completa, caminho.slice('/projeto/'.length))), {
      headers: { 'content-type': 'application/octet-stream' }
    });
  });
  for (const [codigo, destino, caminho] of [
    ['~A', url, '_i.s/p1l1/0/0.json'],
    ...manuais.map(([codigo, destino]) => [codigo, destino, codigo + '/data.json'])
  ]) {
    pedidos.length = 0;
    const resultado = await resolverRotaLiteral('/projeto/' + codigo, 'https://curto.example',
      new AbortController().signal, { ...perfil, basePublica: '/projeto/' });
    assert.deepEqual(resultado, { estado: 'destino', destino });
    assert.deepEqual(pedidos, [['GET', '/projeto/' + caminho]]);
  }
  const rejeitado = join(temp, 'rejeitado');
  const manual = join(repo, 'guia/data.json');
  await writeFile(manual, escrita('guia', url));
  await assert.rejects(cli(rejeitado), /Destino repetido no acervo/i);
  await writeFile(manual, escrita('guia', manuais[1][1]));
  await assert.rejects(cli(rejeitado), /repetido/i);
  await writeFile(manual, '[');
  await assert.rejects(cli(rejeitado));
  await writeFile(manual, ' '.repeat(perfil.dados.limiteBuildBytes + 1));
  await assert.rejects(cli(rejeitado));
  await writeFile(manual, escrita(...manuais[0]));
  await symlink(estagio, join(repo, 'guia', 'atalho'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(cli(rejeitado), /simbólico/i);
  assert.equal((await readdir(temp)).includes('rejeitado'), false);
});

test('o empacotador preserva arquivo já existente', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'caminus-pacote-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const anterior = join(temp, 'produto.zip');
  await writeFile(anterior, 'versão anterior');
  await assert.rejects(executar(process.execPath, [scriptBuild, '--pacote', anterior], { cwd: temp }));
  assert.equal(await readFile(anterior, 'utf8'), 'versão anterior');
});
