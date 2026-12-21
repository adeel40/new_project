# Inlines three.min.js and game.js into a single self-contained HTML file.
import pathlib
src = pathlib.Path(__file__).parent / 'src'
html = (src / 'index.html').read_text()
for name in ['three.min.js', 'game.js']:
    code = (src / name).read_text()
    html = html.replace(f'<script src="{name}"></script>', f'<script>\n{code}\n</script>')
out = pathlib.Path(__file__).parent / "index.html"
out.write_text(html)
print('wrote', out, len(html)//1024, 'KB')
