import urllib.request, time
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
for u in ["https://futbolme.com/resultados-directo/torneo/primera-federacion-grupo-1/3055/goleadores", "https://futbolme.com/resultados-directo/equipo/ud-logrones/230"]:
    time.sleep(5)
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30); t = r.read().decode("utf-8", "replace")
        print(f"::notice::{u} {r.status} {len(t)} goleadores={'id=\"goleadores\"' in t} plantilla={t.count('plantilla')}")
    except Exception as e:
        print(f"::notice::{u} ERROR {e}")
