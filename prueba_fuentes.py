import urllib.request, re, time
UA = {"User-Agent": "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"}
t = urllib.request.urlopen(urllib.request.Request("https://futbolme.com/resultados-directo/torneo/primera-federacion-grupo-1/3055/goleadores", headers=UA), timeout=30).read().decode("utf-8", "replace")
t = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>|<svg[\s\S]*?</svg>", "", t)
for k in ["Jugador", "Anai", "Goles</"]:
    i = t.find(k)
    print(f"::notice::{k} @{i}: " + re.sub(r"\s+", " ", t[max(0, i-600):i+1800]))
