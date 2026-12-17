"""Package optional game actions separately from the Chrome Web Store ZIP."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(root / 'scripts/build_store.py')],check=True)
manifest = json.loads((root/'extension/manifest.json').read_text(encoding='utf8'))
base = manifest['version']
version = '3.10.4'
manifest.update(version=version,description='Rotom Desk para Hubzy. Piloto de Top Catch e compras com saldo do jogo exigem ativação manual separada.')
js = manifest['content_scripts'][-1]['js']
priority = 'hubzy/market-priority.js'
cache = 'hubzy/market-cache.js'
js.insert(js.index('src/global-market-collector.js'), cache)
js.insert(js.index('src/global-market-collector.js'), priority)
at = js.index('src/capture/weekly-panel.js')
pilot = ['hubzy/pilot-core.js','hubzy/pilot.js']
js[at:at] = pilot
buyer = ['hubzy/buyer-core.js','hubzy/buyer-dom.js','hubzy/buyer.js','hubzy/buyer-panel.js']
at = js.index('src/guide/radar.js')
sniper = ['hubzy/combat.js', 'hubzy/sniper-core.js', 'hubzy/sniper-filters.js', 'hubzy/sniper-dom.js', 'hubzy/sniper-history.js', 'hubzy/sniper-review.js', 'hubzy/sniper.js']
sniper += ['hubzy/upgrade-intel.js','hubzy/upgrade-board.js']
trade = ['hubzy/market-book.js', 'hubzy/market-read.js', 'hubzy/resale.js', 'hubzy/trade.js',
         'hubzy/gems.js', 'hubzy/gems-panel.js', 'hubzy/high-value.js', 'hubzy/high-value-panel.js', 'hubzy/shiny-leads.js']
farm = ['hubzy/farm-core.js', 'hubzy/progress-core.js', 'hubzy/progress-read.js',
        'hubzy/progress-panel.js', 'hubzy/farm-panel.js', 'hubzy/farm-route.js', 'hubzy/common-catch.js', 'hubzy/account-core.js', 'hubzy/account-panel.js']
competition = ['hubzy/competition-core.js', 'hubzy/competition-read.js', 'hubzy/competition-panel.js']
collection = ['hubzy/collection-core.js', 'hubzy/collection-read.js', 'hubzy/collection-panel.js']
strategy = ['hubzy/strategy-core.js', 'hubzy/strategy-panel.js']
economy = ['hubzy/negotiation-core.js', 'hubzy/negotiation-journal.js', 'hubzy/trade-proof.js',
           'hubzy/trade-proof-dom.js', 'hubzy/negotiation-panel.js',
           'hubzy/economy-core.js', 'hubzy/economy-panel.js', 'hubzy/fair-core.js', 'hubzy/fair.js']
arena = ['hubzy/evolutions.js', 'hubzy/arena-core.js', 'hubzy/arena-panel.js']
central = ['hubzy/central-panel.js']
main = manifest['content_scripts'][0]['js']
main.insert(main.index('src/global-market-bridge.js'), 'hubzy/market-book.js')
main.insert(main.index('src/global-market-bridge.js'), 'hubzy/sniper-feed.js')
main.insert(main.index('src/global-market-bridge.js'), 'hubzy/farm-feed.js')
js[at:at] = buyer + ['hubzy/moves.js'] + sniper + trade + farm + competition + collection + strategy + economy + arena + central
extra = [cache,priority] + pilot + buyer + sniper + trade + farm + competition + collection + strategy + economy + arena + central + ['hubzy/sniper-feed.js','hubzy/farm-feed.js']
out = root.parent/f'Rotom-Desk-{version}-Hubzy.zip'
with ZipFile(root.parent/f'Rotom-Desk-{base}-Chrome.zip') as source, ZipFile(out,'w',compression=ZIP_DEFLATED) as target:
    assert not any(n.startswith('hubzy/') for n in source.namelist())
    for name in source.namelist():
        data=source.read(name)
        if name=='manifest.json':
            data=json.dumps(manifest,ensure_ascii=False,indent=2).encode()
        elif name in ('popup.html','privacy.html'):
            html=data.decode().replace(base,version)
            if name=='popup.html':
                html=html.replace('data-edition="Chrome"','data-edition="Hubzy"')
            if name=='privacy.html':
                start=html.index('<li>O Top Catch')
                end=html.index('</li>',start)
                html=html[:start]+(root/'hubzy/privacy.html').read_text(encoding='utf8').strip()+html[end+5:]
            data=html.encode()
        target.writestr(name,data)
    moves = json.loads((root/'mcp/moves.json').read_text(encoding='utf8'))
    assert set(moves) == {p['name'] for p in json.loads((root/'extension/data/dex.json').read_text(encoding='utf8'))['dex']}
    target.writestr('hubzy/moves.js', 'globalThis.RotomMoves=' + json.dumps(moves, separators=(',', ':')) + ';\n')
    for name in extra:
        target.writestr(name,(root/name).read_bytes())
print(out.name)
