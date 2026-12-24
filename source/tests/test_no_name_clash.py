# All app files run in one shared scope, so two files declaring the same top-level name silently replace each other
# (24 Dec 2026: a second TYPE_LABEL turned "Dine-in" into "undefined" on the order screen and bills).
# This fails if any top-level `var NAME` or `function NAME` appears in more than one place.
# Run: python3 tests/test_no_name_clash.py
import json, os, re, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
files = [f for f in json.load(open(os.path.join(root, 'manifest.json'))) if f.endswith('.js')]
seen, bad = {}, []
pat = re.compile(r'^  (?:var|let|const)\s+([A-Za-z_$][\w$]*)|^  function\s+([A-Za-z_$][\w$]*)\s*\(')
for f in files:
    for n, line in enumerate(open(os.path.join(root, f), encoding='utf-8'), 1):
        m = pat.match(line)
        if not m: continue
        name = m.group(1) or m.group(2)
        # a top-level "var a = ..., b = ..." also declares b
        names = [name] + (re.findall(r',\s*([A-Za-z_$][\w$]*)\s*=', line.split(';')[0]) if m.group(1) else [])
        for nm in names:
            if nm in seen and seen[nm][0] != f: bad.append(f'{nm}: {seen[nm][0]}:{seen[nm][1]} and {f}:{n}')
            else: seen.setdefault(nm, (f, n))
for b in bad: print('FAIL name declared twice:', b)
print(f'{len(seen)} top-level names checked, {len(bad)} clashes')
sys.exit(1 if bad else 0)
