import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import estrutura from '../config/estrutura.json' with { type: 'json' };
import perfil from '../config/caminus.json' with { type: 'json' };
import { arquivoDoCodigoBanco } from '../produto/src/rotas.ts';
import { listarCadastrosManuais } from '../build/listar-cadastros-manuais.ts';

const executar = promisify(execFile);
const cli = fileURLToPath(new URL('../build/montar-produto.ts', import.meta.url));
const checkout = fileURLToPath(new URL('../../', import.meta.url));

test('monta a revisão configurada fora do checkout e protege um estágio ocupado', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-entrega-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const estagio = join(raiz, 'produto');
  await mkdir(estagio);
  const montar = () => executar(process.execPath, [cli, 'produto'], { cwd: raiz });
  await writeFile(join(estagio, 'anterior'), 'preservar');
  await assert.rejects(montar);
  assert.deepEqual(await readdir(estagio), ['anterior']);
  assert.equal(await readFile(join(estagio, 'anterior'), 'utf8'), 'preservar');
  await rm(join(estagio, 'anterior'));
  await montar();
  const arquivo = await readFile(join(estagio, '404.html'), 'utf8');
  assert.ok(arquivo.includes('<template data-modelo>'));
  assert.doesNotMatch(arquivo, /[\r\n\t]/);
  assert.deepEqual(await readFile(join(estagio, 'index.html')),
    await readFile(new URL('../produto/src/index.html', import.meta.url)));
  const acervo = join(checkout, estrutura.acervo.raiz);
  const manual = join(acervo, estrutura.acervo.manual);
  const caminhos = await listarCadastrosManuais(manual, perfil.manual.arquivo);
  assert.ok(caminhos.length, 'A demo precisa de um cadastro manual persistente.');
  for (const caminho of caminhos) {
    assert.deepEqual(await readFile(join(estagio, caminho)), await readFile(join(manual, caminho)));
  }
  const cadastros = JSON.parse(await readFile(join(acervo, estrutura.acervo.banco), 'utf8'));
  assert.ok(cadastros.length, 'A demo precisa de um cadastro distribuído persistente.');
  for (const [codigo] of cadastros) {
    const caminho = arquivoDoCodigoBanco(codigo, perfil.banco);
    assert.ok((await readFile(join(estagio, caminho))).length);
  }
  assert.ok(!(await readdir(estagio)).includes(estrutura.acervo.raiz));
});

test('o Git exclui a raiz do acervo da exportação do código-fonte', async () => {
  const { stdout } = await executar('git', ['check-attr', 'export-ignore', '--', estrutura.acervo.raiz], { cwd: checkout });
  assert.equal(stdout.trim(), estrutura.acervo.raiz + ': export-ignore: set');
});

test('instala e monta o produto com a automação de Issues fora do checkout e preserva um pacote anterior', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-release-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const estagio = join(raiz, 'estágio');
  const extraido = join(raiz, 'extraído');
  await Promise.all([mkdir(estagio), mkdir(extraido)]);
  const pacote = 'produto final.tar.gz';
  const empacotar = () => executar(process.execPath, [cli, '--pacote', pacote], { cwd: raiz });
  await executar(process.execPath, [cli, estagio], { cwd: raiz });
  await empacotar();
  const esperados = [
    '.github/ISSUE_TEMPLATE/caminus.md', '.github/workflows/caminus.yml',
    '404.html', '_i.actions/caminus.mjs', '_i.actions/politica.json', 'index.html',
  ];
  const { stdout } = await executar('tar', ['-tzf', pacote], { cwd: raiz });
  assert.deepEqual(stdout.trim().split(/\r?\n/).sort(), esperados);
  await executar('tar', ['-xzf', pacote, '-C', extraido], { cwd: raiz });

  for (const nome of ['404.html', 'index.html']) {
    assert.deepEqual(await readFile(join(extraido, nome)), await readFile(join(estagio, nome)), nome);
  }
  assert.deepEqual(await readFile(join(extraido, 'index.html')),
    await readFile(new URL('../produto/src/index.html', import.meta.url)), 'O pacote deve conter o índice mínimo');
  for (const [fonte, arquivo] of [
    ['caminus.yml', '.github/workflows/caminus.yml'], ['caminus.md', '.github/ISSUE_TEMPLATE/caminus.md'],
    ['politica.json', '_i.actions/politica.json'],
  ]) {
    assert.deepEqual(await readFile(join(extraido, arquivo)),
      await readFile(new URL('../gestao/distribuicao/' + fonte, import.meta.url)), arquivo);
  }
  const publica = join(raiz, 'publicada');
  await mkdir(publica);
  await executar(process.execPath, ['_i.actions/caminus.mjs', 'montar', publica], { cwd: extraido });
  assert.deepEqual((await readdir(publica)).sort(), ['404.html', 'index.html']);
  for (const nome of ['404.html', 'index.html']) {
    assert.deepEqual(await readFile(join(publica, nome)), await readFile(join(extraido, nome)), nome);
  }
  const manual = join(extraido, 'ajuda', 'inicio');
  await mkdir(manual, { recursive: true });
  const cadastro = JSON.stringify(['to.jcem', 1, 1, [['ajuda/inicio', 'https://example.org/manual']]]);
  await writeFile(join(manual, 'data.json'), cadastro);
  const subcaminho = join(raiz, 'projeto-pages');
  await executar(process.execPath, ['_i.actions/caminus.mjs', 'montar', subcaminho, 'https://example.org/projeto/'], { cwd: extraido });
  assert.deepEqual((await readdir(subcaminho)).sort(), ['404.html', 'ajuda', 'index.html']);
  assert.match(await readFile(join(subcaminho, '404.html'), 'utf8'), /<meta name="caminus-base" content="\/projeto\/">/);
  assert.equal(await readFile(join(subcaminho, 'ajuda', 'inicio', 'data.json'), 'utf8'), cadastro);
  const anterior = await readFile(join(raiz, pacote));
  await assert.rejects(empacotar);
  assert.deepEqual(await readFile(join(raiz, pacote)), anterior);
  assert.deepEqual((await readdir(raiz)).sort(), ['estágio', 'extraído', pacote, 'projeto-pages', 'publicada']);
});
