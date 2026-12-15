import urllib.request, time, re
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
def g(u):
    time.sleep(4)
    r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30)
    return r.read().decode("utf-8", "replace")
def nota(*a):
    t = " ".join(str(x) for x in a).replace("\n", " ")
    for i in range(0, min(len(t), 7600), 3800): print("::notice::" + t[i:i+3800])
B = "https://futbolme.com/resultados-directo/torneo/primera-federacion-grupo-1/3055/"
t = g(B + "jornada/16")
t = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>|<svg[\s\S]*?</svg>", "", t)
i = t.find("Gallar")
nota("JORNADA", re.sub(r"\s+", " ", t[max(0, i-2600):i+900]))
t = g(B + "goleadores")
t = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>|<svg[\s\S]*?</svg>", "", t)
i = t.find("<table")
nota("GOLEADORES", re.sub(r"\s+", " ", t[i:i+2500]))
