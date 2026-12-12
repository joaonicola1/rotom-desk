"""Build the Chrome upload and a separate listing kit. Uses only the public tree."""
import hashlib
import json
from pathlib import Path
import struct
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
ext = root / 'extension'
store = root / 'store'
manifest = json.loads((ext/'manifest.json').read_text(encoding='utf-8'))
release = 'Rotom-Desk-' + manifest['version']
assert manifest['manifest_version'] == 3 and len(manifest['description']) <= 132
assert manifest['permissions'] == ['storage', 'unlimitedStorage']
assert all(bundle['matches'] == ['https://pokeidle.io/app*'] for bundle in manifest['content_scripts'])
assert (ext/'src/local-seed.js').read_text(encoding='utf8').strip().endswith('globalThis.__rotomLocalHistory = {};')
files = {'manifest.json', 'popup.html','popup.js','popup.css','guide.html','guide.css','privacy.html','support.js'}
files.update(manifest['icons'].values())
for group in manifest['web_accessible_resources']:
    files.update(group['resources'])
for bundle in manifest['content_scripts']:
    files.update(bundle['js'])
for name in files:
    file = (ext / name).resolve()
    assert file.is_relative_to(ext) and file.is_file(), name
    if file.suffix != '.png':
        text = file.read_text(encoding='utf-8').lower()
        assert not any(key in text for key in ('github_pat_', '-----begin private key', 'c:/users/', 'c:\\users\\')), name
shots = sorted(store.glob('*.png'))
assert len(shots)==6
for file in shots:
    header=file.read_bytes()[:26]
    w,h,bits,mode=struct.unpack('>IIBB',header[16:26])
    assert (w,h) == ((440,280) if file.name.startswith('promo') else (1280,800))
    assert bits==8 and mode==2, file
for suffix,items in [
    ('Chrome',[(ext/name,name) for name in sorted(files)]),
    ('Loja',[(f,f.name) for f in shots]+[(store/'README.md','Publicacao.md'),
        (root/'docs/privacidade.md','Privacidade.md'),(ext/'icons/desk-128.png','icone-128.png')])
]:
    out = root.parent / (release+'-'+suffix+'.zip')
    with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=9) as z:
        for src,name in items:
            z.write(src,name)
    with ZipFile(out) as z:
        assert not z.testzip()
    print(out.name,len(items),'files',hashlib.sha256(out.read_bytes()).hexdigest())