import urllib.request, time, re
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
def g(u):
    time.sleep(4)
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30); b = r.read()
        return r.status, r.geturl(), b.decode("utf-8", "replace")
    except Exception as e:
        return str(e)[:60], u, ""
def nota(*a):
    t = " ".join(str(x) for x in a).replace("\n", " ")
    print("::notice::" + t[:3800])
plano = lambda t: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", "", t)))
for u in ["https://futbolme.com/resultados-directo/torneo/primera-federacion-grupo-1/3055/", "https://futbolme.com/"]:
    s, uu, t = g(u)
    tit = re.search(r"<title>([^<]*)", t)
    links = sorted(set(re.findall(r'href="([^"]*(?:primera-federacion|primera-division-rfef)[^"]*)"', t)))
    nota("PAG", u, s, uu, len(t), tit.group(1) if tit else "", "|", " ".join(links[:30]))
    sel = re.findall(r'<option[^>]*value="([^"]*)"[^>]*>([^<]*20\d\d[^<]*)', t)
    nota("TEMPORADAS", " | ".join(f"{a}={b.strip()}" for a, b in sel[:20]))
