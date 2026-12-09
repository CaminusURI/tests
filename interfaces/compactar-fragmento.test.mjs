import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse, parseFragment, serialize } from 'parse5';
import { compactarFragmento } from './compactar-fragmento.mjs';

function compactado(html) {
  const raiz = parseFragment(html);
  compactarFragmento(raiz);
  return serialize(raiz);
}

test('retira comentários e indentação da arte sem alterar suas células', () => {
  const entrada = '<div class="matrix">\n  <i></i><!-- segunda célula -->\n  <i></i>\n</div>';
  assert.equal(compactado(entrada), '<div class="matrix"><i></i><i></i></div>');
});

test('preserva palavras separadas, espaço inquebrável e texto pré-formatado', () => {
  const html = '<p><strong>Ative.</strong> Caminus&nbsp;continua.</p><pre>a\n  b</pre>';
  assert.equal(compactado(html), html);
});

test('compacta os fragmentos das três fontes editáveis em uma linha', () => {
  for (const arquivo of ['404.model.html', 'processamento.html', 'noscript.html']) {
    const documento = parse(readFileSync(new URL(arquivo, import.meta.url), 'utf8'));
    const html = documento.childNodes.find(no => no.tagName === 'html');
    const corpo = html.childNodes.find(no => no.tagName === 'body');
    const fragmento = corpo.childNodes.find(no => no.attrs?.some(a => a.name === 'data-interface'));
    assert.ok(fragmento, arquivo);
    compactarFragmento(fragmento);
    assert.equal(/[\r\n\t]/.test(serialize(fragmento)), false, arquivo);
  }
});
