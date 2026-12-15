import sys, json, re, time, urllib.request
sys.path.insert(0, "robot")
import lideres as L
g = L.goleadores_futbolme()
print(f"::notice::Goleadores 1ª RFEF: {len(g)} · " + json.dumps(g[:6], ensure_ascii=False)[:2000])
UA = {"User-Agent": L.UA}
time.sleep(4)
t = urllib.request.urlopen(urllib.request.Request("https://futbolme.com/resultados-directo/equipo/ud-logrones/230", headers=UA), timeout=30).read().decode("utf-8", "replace")
links = sorted(set(re.findall(r'href="([^"]*equipo/ud-logrones/230[^"]*)"', t)))
print("::notice::Equipo links: " + " | ".join(links[:30]))
for k in ["plantilla", "Plantilla"]:
    i = t.find(k)
    if i >= 0: print(f"::notice::{k}: " + re.sub(r"\s+", " ", re.sub(r"<script[\s\S]*?</script>", "", t[max(0,i-300):i+1500]))[:3000]); break
