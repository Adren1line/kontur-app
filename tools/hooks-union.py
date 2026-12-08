import json,subprocess
a=json.loads(subprocess.check_output(['git','show',':2:docs/atlas-hooks.json']))
b=json.loads(subprocess.check_output(['git','show',':3:docs/atlas-hooks.json']))
la=a if isinstance(a,list) else a['hooks']; lb=b if isinstance(b,list) else b['hooks']
ids={h['id']:i for i,h in enumerate(la)}
for h in lb:
    if h['id'] in ids:
        o=la[ids[h['id']]]
        if h!=o and len(json.dumps(h))>len(json.dumps(o)): la[ids[h['id']]]=h
    else: la.append(h)
open('docs/atlas-hooks.json','w').write(json.dumps(a,ensure_ascii=False,indent=2)+'\n')
