"""Gera a demonstração independente com os scripts reais da interface e armazenamento em memória."""
import base64
import json
from pathlib import Path

root=Path(__file__).resolve().parents[1]
ext=root/'extension'
def text(f):
    return f.read_text(encoding='utf-8-sig')
def url(f,mime):
    return 'data:image/'+mime+';base64,'+base64.b64encode(f.read_bytes()).decode()

manifest=json.loads(text(ext/'manifest.json'))
assets={'data/'+name+'.json':json.loads(text(ext/'data'/(name+'.json'))) for name in ['sales','model','dex']}
parts=[]
for file in manifest['content_scripts'][-1]['js']:
    if file=='src/local-seed.js':
        continue
    source=text(ext/file)
    if file=='src/pvp/panel.js':
        source=source.replace('location.origin','"https://demo.invalid"')
    assert '</script' not in source.lower()
    parts.append('<script>\n'+source+'\n</script>')
template=text(root/'demo/template.html')
html=(template.replace('@@ICON@@',url(ext/'icons/desk-128.png','png'))
      .replace('@@GAME@@',url(root/'docs/img/gameplay-poster.jpg','jpeg'))
      .replace('@@ASSETS@@',json.dumps(assets,separators=(',',':')).replace('<',r'\u003c'))
      .replace('@@SCRIPTS@@','\n'.join(parts)))
(root/'index.html').write_text(html,encoding='utf8')

