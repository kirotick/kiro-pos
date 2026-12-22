# Build KIRO: join the source parts (src/manifest.json order) into one dist/index.html.
import re, json, os, sys
ROOT=os.path.dirname(os.path.abspath(__file__))
man=json.load(open(os.path.join(ROOT,'src','manifest.json')))
parts=[open(os.path.join(ROOT,'src',n),encoding='utf-8').read() for n in man]
out='\n'.join(parts)
# Size (owner chose option A, 16 Dec 2026): old style overrides repeat :root many times only to gain strength.
# The <html> tag carries the class "_", so "._" matches exactly the same single element with exactly the same strength
# (one class = one :root in CSS specificity) in 2 characters instead of 5. Same look, about 1.3 MB smaller.
out=re.sub(r'@@ROOT(\d+)@@', lambda m: '._'*int(m.group(1)), out)
# Layout by device, not window size (owner 21 Dec 2026): every screen-width rule in the main stylesheet becomes a
# class rule; the head script sets the classes from the device type. See mq_device.py.
sys.path.insert(0, ROOT)
import mq_device
i=out.index('<style>\n#splash')+len('<style>'); j=out.index('</style>', i)
css, th = mq_device.transform_css(out[i:j])
order = sorted(th, key=lambda t: (int(t[2:]), t))
out = out[:i] + css + out[j:]
assert out.count('"@@MQ_TH@@"') == 1, 'layout script placeholder missing'
out = out.replace('"@@MQ_TH@@"', json.dumps(order))

dest=os.path.join(ROOT,'..','app','index.html')
open(dest,'w',encoding='utf-8').write(out)
print('built', len(out), 'bytes from', len(man), 'parts')
