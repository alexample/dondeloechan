import urllib.request, time, re
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
def g(u):
    time.sleep(3)
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30); b = r.read()
        return r.status, b.decode("utf-8", "replace")
    except Exception as e:
        return str(e)[:60], ""
for site in ["https://es.besoccer.com", "https://www.transfermarkt.es", "https://www.futbolme.com", "https://www.lapreferente.com", "https://www.resultados-futbol.com", "https://www.bdfutbol.com", "https://www.flashscore.es", "https://www.sofascore.com"]:
    s, t = g(site + "/robots.txt")
    dis = [l for l in t.splitlines() if l.lower().startswith(("user-agent", "disallow", "crawl-delay"))]
    print(f"::notice::{site} robots {s} · " + " | ".join(dis[:25])[:1800])
