# Write an edited main app script back into the js/ parts, cutting at the same section marker lines.
import json, sys
man=json.load(open('src/manifest.json'))
js=[n for n in man if n.startswith('js/')]
new='<script>\n'+open(sys.argv[1]).read()
heads=[open('src/'+n).read().split('\n',1)[0] for n in js]
pos=[0]
for h in heads[1:]:
    i=new.index('\n'+h+'\n', pos[-1]); pos.append(i+1)
pos.append(len(new)+1)
for k,n in enumerate(js):
    open('src/'+n,'w').write(new[pos[k]:pos[k+1]-1])
print('ok', len(js))
