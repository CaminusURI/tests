"""Verifica seleção exata e conteúdo dos ZIPs contra a revisão Git."""
import hashlib
from pathlib import Path
import subprocess
import sys
import zipfile

referencia, entregas, versao = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
def git(*args):
    return subprocess.check_output(["git", "-C", str(referencia), *args])

estaticos = {
    "index.html": "_i.caminus/produto/src/index.html",
    ".github/workflows/caminus.yml": "_i.caminus/gestao/distribuicao/caminus.yml",
    ".github/ISSUE_TEMPLATE/caminus.md": "_i.caminus/gestao/distribuicao/caminus.md",
    "_i.actions/politica.json": "_i.caminus/gestao/distribuicao/politica.json",
}
produto = set(estaticos) | {"404.html", "_i.actions/caminus.mjs"}
fontes = git("ls-tree", "-r", "--name-only", "-z", "HEAD", "--", "_i.caminus/docs", "_i.rcf").decode().split("\0")
documentos = {p for p in fontes if p.endswith(".md")} | {"README.md", "RCF.md", "LICENSE.md"}
produto_zip = f"caminus-{versao}.zip"
docs_zip = f"caminus-docs-{versao}.zip"
jekyll_zip = f"caminus-jekyll-{versao}.zip"
esperados = {produto_zip, docs_zip}
if versao in {"0.2.1", "0.2.2"}:
    esperados.add(jekyll_zip)
arquivos = sorted(entregas.iterdir())
assert {p.name for p in arquivos} == esperados, arquivos
assert all(p.is_file() and not p.is_symlink() for p in arquivos)
produto_encontrado = None
docs_encontrados = False
for caminho in arquivos:
    with zipfile.ZipFile(caminho) as zipado:
        nomes = zipado.namelist()
        assert len(nomes) == len(set(nomes)) and zipado.testzip() is None, caminho
        if caminho.name == jekyll_zip:
            fontes_jekyll = {"captura.rb", "compilar.rb", "inventario.rb", "caminus.rb", "entrega.rb",
                              "caminus-editorial.yml", "caminus-gestao.yml"}
            assert set(nomes) == fontes_jekyll | {"VERSION", "REVISION", "LICENSE.md"}, nomes
            assert zipado.read("VERSION") == (versao + "\n").encode()
            assert zipado.read("REVISION") == git("rev-parse", "HEAD")
            assert zipado.read("LICENSE.md") == git("show", "HEAD:LICENSE.md")
            for nome in fontes_jekyll:
                assert zipado.read(nome) == git("show", "HEAD:_i.caminus/integracoes/jekyll/" + nome), nome
        elif caminho.name == produto_zip:
            assert set(nomes) == produto and produto_encontrado is None, nomes
            for nome, fonte in estaticos.items():
                assert zipado.read(nome) == (referencia / fonte).read_bytes(), nome
            html = zipado.read("404.html")
            assert b'resolver-404-v1' in html[:1024] and b'\n' not in html and b'\r' not in html
            assert zipado.read("_i.actions/caminus.mjs"), "CLI vazia"
            produto_encontrado = caminho
        else:
            assert set(nomes) == documentos | {"VERSION"} and not docs_encontrados, nomes
            assert zipado.read("VERSION") == (versao + "\n").encode()
            for nome in documentos:
                assert zipado.read(nome) == git("show", "HEAD:" + nome), nome
            docs_encontrados = True
    print(caminho.name, hashlib.sha256(caminho.read_bytes()).hexdigest(), file=sys.stderr)
assert docs_encontrados and produto_encontrado
print(produto_encontrado.resolve())
