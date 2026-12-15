# Build KIRO: join the source parts (src/manifest.json order) into one dist/index.html.
import re, json, os, sys
ROOT=os.path.dirname(os.path.abspath(__file__))
man=json.load(open(os.path.join(ROOT,'src','manifest.json')))
parts=[open(os.path.join(ROOT,'src',n),encoding='utf-8').read() for n in man]
out='\n'.join(parts)
out=re.sub(r'@@ROOT(\d+)@@', lambda m: ':root'*int(m.group(1)), out)
dest=os.path.join(ROOT,'..','app','index.html')
open(dest,'w',encoding='utf-8').write(out)
print('built', len(out), 'bytes from', len(man), 'parts')
