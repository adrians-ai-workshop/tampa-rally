import json,math,heapq,collections
D=json.load(open("roads.json",encoding="utf8"))["elements"]
W=[e for e in D if e["type"]=="way"]; N={e["id"]:e for e in D if e["type"]=="node"}
LA0=27.80; mx=111320*math.cos(math.radians(LA0)); my=110850
pos={}; G=collections.defaultdict(list)
for w in W:
    t=w["tags"]
    for n,g in zip(w["nodes"],w["geometry"]): pos[n]=(g["lon"]*mx,g["lat"]*my)
    ns=w["nodes"]
    for a,b in zip(ns,ns[1:]):
        d=math.dist(pos[a],pos[b]); c=d*(1 if t["highway"]=="motorway" else 1.05)
        if 'express' in t.get('name','').lower() or t.get('toll')=='yes' and 'Skyway' not in t.get('name','') and 'I 275' not in t.get('ref',''): c*=3
        G[a].append((b,c,w["id"]))
        if t.get("oneway")=="no": G[b].append((a,c,w["id"]))
WD={w["id"]:w for w in W}
def near(lat,lon,ref):
    p=(lon*mx,lat*my); best=None
    for w in W:
        if ref in w["tags"].get("ref","") and w["tags"]["highway"]=="motorway":
            for n in w["nodes"]:
                d=math.dist(p,pos[n])
                if best is None or d<best[0]: best=(d,n)
    return best[1]
def path(a,b):
    H=[(0,a)];D={a:0};P={}
    while H:
        d,u=heapq.heappop(H)
        if u==b: break
        if d>D[u]: continue
        for v,c,w in G[u]:
            if d+c<D.get(v,1e18): D[v]=d+c;P[v]=(u,w);heapq.heappush(H,(d+c,v))
    if b not in D: return None
    r=[];u=b
    while u!=a: p,w=P[u]; r.append((u,w)); u=p
    return r[::-1]
# show toll booths/gantry & I-275 ways around the skyway
for n in N.values():
    if n["tags"].get("barrier")=="toll_booth" and n["lat"]<27.75: print("toll",n["lat"],n["lon"],n["tags"])
# way-points: NB skyway, east side; choose nodes by trying candidates
def cand(lat,lon,ref,brg):
    p=(lon*mx,lat*my); out=[]
    for w in W:
        if ref in w["tags"].get("ref","") and w["tags"]["highway"]=="motorway":
            ns=w["nodes"]
            for a,b in zip(ns,ns[1:]):
                h=math.degrees(math.atan2(pos[b][0]-pos[a][0],pos[b][1]-pos[a][1]))%360
                if abs((h-brg+180)%360-180)<50: out.append((math.dist(p,pos[a]),a,w["id"]))
    return min(out)
pts=[cand(27.62,-82.655,"I 275",330),cand(27.80,-82.66,"I 275",0),cand(27.955,-82.50,"I 275",80),cand(27.985,-82.38,"I 4",80),cand(27.80,-82.37,"I 75",180),cand(27.60,-82.50,"I 75",190),cand(27.578,-82.58,"I 275",290)]
print(pts)
R=[]
for a,b in zip(pts,pts[1:]+pts[:1]):
    r=path(a[1],b[1]); 
    if r is None: print("NOPATH",a,b); continue
    R+=r
print(len(R))
json.dump(R,open("route.json","w"))
s=0;prev=R[-1][0];last=None
for n,w in R:
    s+=math.dist(pos[prev],pos[n]); prev=n
    t=WD[w]["tags"]
    k=(t.get("ref"),t.get("name"),t.get("lanes"),t.get("bridge"),t.get("layer"),t["highway"])
    x,y=pos[n]
    if n in N and N[n]["tags"].get("highway")=="motorway_junction": print(f"   {s/1000:7.2f} EXIT {N[n]['tags'].get('ref')} {N[n]['tags'].get('name','')} {y/my:.4f},{x/mx:.4f}")
    if n in N and "toll" in str(N[n]["tags"]): print("   ",s/1000,N[n]["tags"])
    if k!=last and (last is None or k[:3]+k[5:]!=last[:3]+last[5:]): print(f"{s/1000:7.2f} {k}")
    last=k
