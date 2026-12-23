"""Step 1: run in an empty folder to download the OpenStreetMap extracts.
Step 2: run trace-route.py there. Step 3: build-data.py <folder> ../data.js  (needs numpy, scipy, pillow)."""
import urllib.request, urllib.parse, time, sys
EP=["https://overpass-api.de/api/interpreter"]
def q(name,body):
    import os
    if os.path.exists(name): return
    for t in range(14):
        ep=EP[t%len(EP)]
        try:
            r=urllib.request.Request(ep,data=urllib.parse.urlencode({"data":body}).encode(),headers={"User-Agent":"tampa-rally-game-data/1.0"})
            d=urllib.request.urlopen(r,timeout=280).read()
            if b'"elements"' in d and len(d)>500:
                open(name,"wb").write(d); print(name,len(d),ep,flush=True); return
            print(name,"bad",d[:200],flush=True)
        except Exception as e: print(name,ep,e,flush=True)
        time.sleep(min(120,8*2**t))
B="27.50,-82.80,28.09,-82.27"
q("roads.json",f'[out:json][timeout:90];(way["highway"~"^(motorway|motorway_link)$"]({B});node["highway"="motorway_junction"]({B});node["barrier"="toll_booth"]({B});node["highway"="toll_gantry"]({B}););out body geom;')
q("coast.json",f'[out:json][timeout:90];way["natural"="coastline"]({B});out geom;')
T="27.935,-82.472,27.962,-82.437"; S="27.762,-82.660,27.782,-82.622"; W="27.940,-82.545,27.968,-82.500"
q("bld.json",f'[out:json][timeout:90];(way["building"]["height"]({T});way["building"]["building:levels"]({T});way["building"]["height"]({S});way["building"]["building:levels"]({S});way["building"]["height"]({W});way["building"]["building:levels"]({W}););out tags geom;')
q("over.json",f'[out:json][timeout:90];way["highway"~"^(trunk|primary|secondary|tertiary|residential|unclassified|motorway|motorway_link|trunk_link|primary_link)$"]["bridge"]({B});out tags geom;')
q("rivers.json",f'[out:json][timeout:60];(way["waterway"~"^(river|canal)$"]["name"~"Alafia|Little Manatee|Hillsborough River|Palm River|Bypass Canal|Terra Ceia|Bullfrog"]({B});way["natural"="water"]["name"]({B});rel["natural"="water"]["water"="river"]({B}););out tags geom;')
