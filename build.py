"""Build Fruit King.

Outputs:
  index.html                           single-file web build (scripts + fonts inlined), served by GitHub Pages
  android/app/src/main/assets/www/     files the Android WebView loads
"""
import base64
import pathlib
import shutil

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / 'src'
WWW = ROOT / 'android' / 'app' / 'src' / 'main' / 'assets' / 'www'

html = (SRC / 'index.html').read_text()

# Android assets: copy files as-is (WebView loads them from https://appassets.androidplatform.net).
if WWW.exists():
    shutil.rmtree(WWW)
(WWW / 'fonts').mkdir(parents=True)
for name in ['index.html', 'game.js', 'three.min.js']:
    shutil.copy(SRC / name, WWW / name)
for f in (SRC / 'fonts').glob('*.ttf'):
    shutil.copy(f, WWW / 'fonts' / f.name)

# Web single file: inline scripts and fonts.
single = html
for name in ['three.min.js', 'game.js']:
    single = single.replace(f'<script src="{name}"></script>', f'<script>\n{(SRC / name).read_text()}\n</script>')
for f in (SRC / 'fonts').glob('*.ttf'):
    b64 = base64.b64encode(f.read_bytes()).decode()
    single = single.replace(f"url('fonts/{f.name}')", f"url(data:font/ttf;base64,{b64})")
(ROOT / 'index.html').write_text(single)
print('web:', len(single) // 1024, 'KB  android assets:', WWW)
