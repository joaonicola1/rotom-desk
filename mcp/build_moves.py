"""Select combat numbers from the same hunt table used by scripts/build_dex.py."""
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
dex = json.loads((root.parent / 'extension/data/dex.json').read_text(encoding='utf8'))
source = sys.stdin.read().split('id="dados" type="application/json">')[1].split('</script>')[0]
data = json.loads(source)
assert data['geradoEm'] == dex['asOf']
assert [p['name'] for p in data['especies']] == [p['name'] for p in dex['dex']]
# At the same attack/defence ratio and STAB, a weaker move never wins.
# Keep the original tie order and all upgrades gated by level.
result = {}
for p in data['especies']:
    best = {}
    for i, move in enumerate(p['attacks']):
        level = move['learnLevel'] or 1
        if not move['power']:
            continue
        special = int(move['category'] == 'SPECIAL')
        same = int(move['type'] in [p['type1'], p['type2']])
        key = (level, special, same)
        if key not in best or best[key][1][3] < move['power']:
            best[key] = (i, [level, special, same, move['power'], move['cooldownMs']])
    result[p['name']] = [p['dex'], [values for _, values in sorted(best.values())]]
(root / 'moves.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
