"""Rebuild compact numeric facts from an exported hunt table and the wiki type chart."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source, chart = (Path(f).read_text(encoding='utf-8-sig') for f in sys.argv[1:])
data = json.loads(source.split('id="dados" type="application/json">')[1].split('</script>')[0])
types = 'NORMAL FIRE WATER GRASS ELECTRIC ICE FIGHTING POISON GROUND FLYING PSYCHIC BUG ROCK GHOST DRAGON DARK STEEL FAIRY'.split()
matrix = []
for line in chart.splitlines():
    if not re.match(r'^\| [A-Z]{3} \|', line):
        continue
    cells = line.split('|')[2:-1]
    assert len(cells) == 18
    matrix.append([float(x.strip().replace(',', '.') or 1) for x in cells])
assert len(matrix) == 18 and matrix[3][12] == 2 and matrix[3][8] == 2
dex = []
for p in data['especies']:
    moves = sorted({types.index(m['type']) for m in p['attacks'] if m['type'] in types and m['power'] > 0})
    dex.append(dict(name=p['name'], types=[types.index(t) for t in (p['type1'], p['type2']) if t],
                    stats=[p['base'+k] for k in ['Hp','Atk','Def','SpAtk','SpDef','Speed']],
                    moves=moves))
output = dict(asOf=data['geradoEm'], matrix=matrix, dex=dex)
(root/'extension/data/dex.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(dex), 'species')
