# Runs every app screen test against the built app and fails if any check fails (CI and local).
# Usage: python3 source/tests/run_all.py app/index.html
import subprocess, sys, os, re, glob
app = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
here = os.path.dirname(os.path.abspath(__file__))
total_ok = total_bad = 0; broken = []
for t in sorted(glob.glob(os.path.join(here, 'test_*.py')) + glob.glob(os.path.join(here, '*', 'test_*.py'))):
    name = os.path.basename(t)
    args = [sys.executable, t] if name == 'test_no_name_clash.py' else [sys.executable, t, app]
    r = subprocess.run(args, capture_output=True, text=True, timeout=900)
    out = r.stdout + r.stderr
    m = re.findall(r'(\d+) passed,? (\d+) failed', out)
    if name == 'test_no_name_clash.py':
        good = r.returncode == 0 and ' 0 clashes' in out
        print(f'{name}: {"ok" if good else "FAILED"}'); total_ok += good; total_bad += (not good)
        if not good: broken.append(name)
        continue
    if not m or r.returncode != 0:
        print(f'{name}: DID NOT FINISH\n{out[-1500:]}'); broken.append(name); total_bad += 1; continue
    ok, bad = map(int, m[-1]); total_ok += ok; total_bad += bad
    print(f'{name}: {ok} passed, {bad} failed')
    if bad: broken.append(name); print('\n'.join(l for l in out.splitlines() if l.startswith('FAIL')))
print(f'ALL: {total_ok} passed, {total_bad} failed' + (f' (in {", ".join(broken)})' if broken else ''))
sys.exit(1 if total_bad or broken else 0)
