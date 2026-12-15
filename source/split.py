# One-time: split the single KIRO file into source parts. build.py joins them back.
import re, os, json, sys
SRC=sys.argv[1]; OUT=sys.argv[2]
lines=open(SRC,encoding='utf-8').read().split('\n')
# cut points (1-based line numbers where a new part starts) with names
cuts=[]
def at(n,name): cuts.append((n,name))
at(1,'html/00-head.html')
at(9,'css/00-base.css')
# split CSS every ~600 lines at a blank-or-comment boundary
css_start, css_end = 9, 7821
n=css_start+600; k=1
while n < css_end:
    m=n
    while m < css_end and not lines[m-1].startswith('/*'): m+=1
    if m>=css_end: break
    at(m, f'css/{k:02d}-part.css'); k+=1; n=m+600
at(7821,'html/10-head-end-and-boot.html')
at(7912,'html/20-body-and-small-scripts.html')
main_start=9602; main_end=23047
at(9601,'js/000-app-open.js')
# main app script: split at section markers
for i in range(main_start, main_end):
    m=re.match(r'^  // ---------- (.*) ----------$', lines[i-1])
    if m:
        nm=re.sub(r'[^a-z0-9]+','-',m.group(1).lower()).strip('-')[:40]
        at(i, f'js/{len([c for c in cuts if c[1].startswith("js/")]):03d}-{nm}.js')
at(main_end,'html/90-tail.html')
cuts.sort()
man=[]
for idx,(n,name) in enumerate(cuts):
    end = cuts[idx+1][0]-1 if idx+1<len(cuts) else len(lines)
    seg='\n'.join(lines[n-1:end])
    # compress the long :root:root... specificity chains
    seg=re.sub(r'(?::root){5,}', lambda mm: '@@ROOT%d@@' % (len(mm.group(0))//5), seg)
    p=os.path.join(OUT,'src',name); os.makedirs(os.path.dirname(p),exist_ok=True)
    open(p,'w',encoding='utf-8').write(seg); man.append(name)
json.dump(man, open(os.path.join(OUT,'src','manifest.json'),'w'), indent=1)
print(len(man),'parts')
