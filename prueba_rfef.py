import urllib.request, re, http.cookiejar, sys
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
def g(u):
    try:
        r = op.open(urllib.request.Request(u, headers=UA), timeout=30); b = r.read()
        enc = "latin1" if b"iso-8859" in b[:3000].lower() else "utf-8"
        return r.status, r.geturl(), b.decode(enc, "replace")
    except Exception as e:
        return str(e)[:80], u, ""
def nota(*a):
    t = " ".join(str(x) for x in a).replace("\n", " ")
    for i in range(0, min(len(t), 14000), 3500): print("::notice::" + t[i:i+3500])
plano = lambda t: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", "", t)))
import time
for i in range(5):
    s, u, t = g("https://marcadores.rfef.es/pnfg/?accion=1"); nota("INTENTO", i, s, u, len(t))
    if len(t) > 5000: break
    time.sleep(2)
nota("PORTADA", s, u, len(t), "obtener" in t, t.count("NFG_"))
for fn in ["function obtener", "function enjuego", "Primera Federaci", "codacta", "NPcd/NFG"]:
    for m in list(re.finditer(re.escape(fn), t))[:3]:
        nota("CTX", fn, "::", re.sub(r"\s+", " ", t[max(0, m.start()-200):m.start()+500]))
for extra in sys.argv[1:]:
    for i in range(4):
        s, u, t = g(extra)
        if len(t) > 3000: break
        time.sleep(2)
    nota("URL", extra, s, len(t))
    nota("SELS", " | ".join(re.findall(r'<select[^>]*name="([^"]+)"', t)))
    for sel in re.findall(r"<select[^>]*>([\s\S]*?)</select>", t)[:6]:
        nota("OPT", " | ".join(f"{a}={re.sub(r'\s+', ' ', b).strip()}" for a, b in re.findall(r'<option[^>]*value="([^"]*)"[^>]*>([^<]*)', sel)[:50]))
    nota("NFG", " | ".join(sorted(set(re.findall(r'(NFG_[A-Za-z_]+\?[^"\'\s<>]*)', t)))[:50]))
    nota("TXT", plano(t)[:3000])
