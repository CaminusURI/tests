import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import perfil from '../config/caminus.json' with { type: 'json' };
import { criarCodecAliases } from '../produto/src/aliases.ts';
import { lerDestinoShard } from '../produto/src/dados-shard.ts';
import { distribuirShards } from '../produto/src/distribuir-shards.ts';
import { expandirZlib } from '../produto/src/expandir-zlib.ts';
import { interpretarJsonPublico } from '../produto/src/json-publico.ts';
import { arquivoDoCodigoBanco } from '../produto/src/rotas.ts';

const executar = promisify(execFile);
const guia = await readFile(new URL('../docs/tecnica/banco-distribuido.md', import.meta.url), 'utf8');

function blocos(tipo) {
  return [...guia.matchAll(/^\x60{3}(\w+)\r?\n([\s\S]*?)\r?\n\x60{3}[ \t]*$/gm)]
    .filter(([, linguagem]) => tipo === linguagem)
    .map(([, , conteudo]) => conteudo);
}

test('o vetor do guia é gerado sem o checkout e lido pelo Caminus em cada representação', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'caminus-vetor-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const [entrada, lista, literal, aliases, direto] = blocos('json');
  const [exemplo] = blocos('javascript');
  const hex = blocos('text').find(texto => /^[0-9a-f]+$/.test(texto));
  const registros = JSON.parse(entrada);
  await writeFile(join(temp, 'entrada.json'), entrada);
  await writeFile(join(temp, 'exemplo.mjs'), exemplo);
  const { stdout } = await executar(process.execPath, ['exemplo.mjs'], { cwd: temp });
  assert.deepEqual(stdout.trim().split(/\r?\n/), ['https://example.org/artigos/dois', '~B', '2']);

  const { dados, banco } = perfil;
  const arquivos = distribuirShards(registros, dados, banco);
  assert.equal(arquivos.size, 4);
  for (const [nome, bytes] of arquivos) {
    assert.deepEqual(await readFile(join(temp, nome)), Buffer.from(bytes));
  }
  const expandido = expandirZlib(Buffer.from(hex, 'hex'), dados.limiteLeituraBytes);
  assert.equal(Buffer.byteLength(hex, 'hex'), 68);
  assert.equal(new TextDecoder().decode(expandido), aliases);
  const anterior = { ...banco, shard: { ...banco.shard, layout: 'p1' } };
  assert.deepEqual(JSON.parse(lista), registros.slice(0, 2));
  const principal = arquivoDoCodigoBanco('~A', banco);
  for (const [codigo, destino] of registros) {
    const textos = arquivoDoCodigoBanco(codigo, banco) === principal ? [literal, aliases] : [direto];
    const ativo = textos.includes(literal) ? lista : '[["~B","0example!f"]]';
    assert.equal(lerDestinoShard(JSON.parse(ativo), codigo, dados, banco), destino);
    for (const texto of textos) {
      const json = interpretarJsonPublico(Buffer.from(texto), 'application/json');
      assert.equal(lerDestinoShard(json, codigo, dados, anterior), destino);
    }
  }
});

test('o exemplo normativo de alias é canônico para o dicionário da revisão', async () => {
  const rcf = await readFile(new URL('../../_i.rcf/arquitetura/dados.md', import.meta.url), 'utf8');
  const { prefixos, segmentos, limiteDestinosBytes } = perfil.dados.aliases;
  const codec = criarCodecAliases(prefixos, segmentos);
  const url = 'https://www.example.org/a!b?x=%2F#';
  const representacao = codec.codificar(url);
  for (const texto of [guia, rcf]) assert.ok(texto.includes(representacao));
  assert.equal(codec.decodificar(representacao, limiteDestinosBytes), url);
  assert.throws(() => codec.decodificar('2example.org/a!!b?x=%2F#', limiteDestinosBytes), /canônica/);
});
