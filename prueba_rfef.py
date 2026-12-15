import urllib.request, re, http.cookiejar, time
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)", "Accept-Language": "es-ES,es;q=0.9"}
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
B = "https://marcadores.rfef.es/pnfg/"
def g(u, data=None, extra=None):
    time.sleep(10)
    try:
        r = op.open(urllib.request.Request(u, data=data, headers={**UA, **(extra or {})}), timeout=40); b = r.read()
        enc = "latin1" if b"iso-8859" in b[:3000].lower() else "utf-8"
        return r.status, r.geturl(), b.decode(enc, "replace")
    except Exception as e:
        return str(e)[:80], u, ""
out = []
def nota(*a): out.append(" ".join(str(x) for x in a).replace("\n", " "))
plano = lambda t: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", "", t)))
estad = []
t = ""
for i in range(3):
    s, u, t = g(B + "?accion=1"); estad.append(len(t))
    if len(t) > 5000: break
nota("PORTADA intentos", estad)
llam = re.findall(r"obtener\(\s*'([^']*)'\s*,\s*'?(\d+)'?\s*,\s*'?([\w-]+)'?\s*\)[^>]*>([^<]*)", t)
nota("LLAMADAS", " | ".join(f"{a}={d.strip()}" for a, b, c, d in llam[:40]))
pf = [l for l in llam if re.search(r"primera\s+federaci", l[3], re.I)] or llam[:1]
x = ""
if pf:
    for i in range(2):
        s, u, x = g(B + "NPcd/NFG_CMP_Paneles", data=("cod_primaria=3001668&" + pf[0][0]).encode(), extra={"Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest", "Referer": B + "?accion=1"})
        if len(x) > 300: break
    nota("PANEL", pf[0][3], len(x), plano(x)[:1500])
actas = sorted(set(re.findall(r"codacta\D{0,6}(\d{4,})", x)))
nota("ACTAS", len(actas), actas[:10])
for ac in actas[:1]:
    s, u, y = g(B + f"NPcd/NFG_CMP_Alineacion?cod_primaria=1000121&codacta={ac}", extra={"Referer": B + "?accion=1"})
    nota("ACTA", ac, s, len(y), plano(y)[:6000])
for o in out:
    for i in range(0, min(len(o), 7000), 3400): print("::notice::" + o[i:i+3400])
