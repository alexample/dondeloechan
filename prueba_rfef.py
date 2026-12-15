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
for i in range(8):
    if i: op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    s, u, t = g("https://marcadores.rfef.es/pnfg/?accion=1"); nota("INTENTO", i, s, u, len(t))
    if len(t) > 5000: break
    s, u, t = g("https://marcadores.rfef.es/pnfg/?accion=1"); nota("INTENTO-b", i, s, u, len(t))
    if len(t) > 5000: break
    time.sleep(6)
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
llam = re.findall(r"obtener\(\s*'([^']*)'\s*,\s*'?(\d+)'?\s*,\s*'?([\w-]+)'?\s*\)[^>]*>([^<]*)", t)
nota("LLAMADAS", " | ".join(f"{a}·{b}·{c}={d.strip()}" for a, b, c, d in llam[:60]))
def ajax(par):
    for i in range(3):
        try:
            req = urllib.request.Request("https://marcadores.rfef.es/pnfg/NPcd/NFG_CMP_Paneles", data=("cod_primaria=3001668&" + par).encode(), headers={**UA, "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest"})
            b = op.open(req, timeout=30).read()
            enc = "latin1" if b"iso-8859" in b[:3000].lower() else "utf-8"
            x = b.decode(enc, "replace")
            if len(x) > 200: return x
        except Exception as e:
            x = str(e)
        time.sleep(2)
    return x
pf = [l for l in llam if "Federaci" in l[3] and "Primera" in l[3]] or [l for l in llam if "1" in l[0]][:1]
for a, b, c, d in pf[:2]:
    x = ajax(a)
    nota("PANEL", d, a, len(x))
    actas = sorted(set(re.findall(r"codacta[=,(\s']+(\d+)", x)))
    nota("ACTAS", len(actas), actas[:20])
    nota("PTXT", plano(x)[:3000])
    nota("PLINKS", " | ".join(sorted(set(re.findall(r"(?:href|onclick)=\"([^\"]+)\"", x)))[:25]))
    if actas:
        for ac in actas[:1]:
            for url in [f"https://marcadores.rfef.es/pnfg/NPcd/NFG_CMP_Alineacion?cod_primaria=1000121&codacta={ac}", f"https://marcadores.rfef.es/pnfg/NPcd/NFG_CmpPartido?cod_primaria=1000120&codacta={ac}"]:
                for i in range(3):
                    s2, u2, y = g(url)
                    if len(y) > 2000: break
                    time.sleep(2)
                nota("ACTA", url, s2, len(y))
                nota("ATXT", plano(y)[:5000])
    break
