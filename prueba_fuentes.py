import sys, json, time, re, urllib.request
sys.path.insert(0, "robot")
import lideres as L
time.sleep(10)
r = urllib.request.urlopen(urllib.request.Request("https://futbolme.com/resultados-directo/torneo/primera-federacion-grupo-1/3055/goleadores", headers={"User-Agent": L.UA}), timeout=30)
t = r.read().decode("utf-8", "replace")
i = t.find('id="goleadores"'); j = t.find("</table>", i)
tabla = t[i:j]
print(f"::notice::UA={L.UA!r} len={len(t)} i={i} j={j} tabla={len(tabla)} jugador={tabla.count('/jugador/')}")
print("::notice::" + repr(tabla[:1200]))
