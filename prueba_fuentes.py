import sys, json, time
sys.path.insert(0, "robot")
import lideres as L
g = L.goleadores_futbolme()
print(f"::notice::Goleadores 1ª RFEF: {len(g)} · " + json.dumps(g[:6], ensure_ascii=False)[:2000])
