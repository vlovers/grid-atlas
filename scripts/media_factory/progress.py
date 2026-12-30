"""Show what is already in the cache, offline: safe to run while collect.py works. Sends no request."""
import sys,json,collections;sys.path.insert(0,'scripts/media_factory')
import collect as c, common
class Miss(Exception):pass
def off(url,**k): raise Miss()
common.fetch=off
R=collections.Counter();n=0
for row in json.load(open('.grid-atlas/media/plan.json')):
  try: pages=c.walk(row)
  except Miss: continue
  g=[];
  for p in pages:
    r,w=c.judge(p,row);n+=1
    if r:g.append(r)
    else:R[w]+=1
  g.sort(key=lambda r:-r['score'])
  print(row['group'][:4],row['subject']['id'],len(pages),len(g),'|',' | '.join(f"{r['tier']} {r['year']} {r['title'][:42]}" for r in g[:3]))
print(n,R)
