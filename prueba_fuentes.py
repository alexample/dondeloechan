import os, sys, json, datetime as dt
sys.path.insert(0, "robot")
import actualizar as A
d = json.load(open("data/partidos.json"))
P = d["partidos"]; eq = A.Equipos(P)
pc = {(m["liga"], m["localId"], m["visitanteId"]): m for m in P}
os.environ["GOLES_DIAS"] = "90"
A.leer_futbolme_rfef.__defaults__ = None
hoy = dt.datetime.now(dt.timezone.utc)
fil = A.leer_futbolme_rfef(hoy, P)
ok = cuadra = 0; sin = []
for liga, l, v, sc, evs in fil:
    li, vi = eq.buscar(l, 5, crear=False), eq.buscar(v, 5, crear=False)
    m = pc.get((5, li, vi)) if li and vi else None
    if not m: sin.append(f"{l} – {v}"); continue
    ok += 1
    if m.get("marcador") == sc and len([e for e in evs if e["lado"]=="L"]) == sc[0] and len([e for e in evs if e["lado"]=="V"]) == sc[1]: cuadra += 1
print(f"::notice::Futbolme: {len(fil)} partidos leídos, {ok} emparejados, {cuadra} con goleadores que cuadran con el marcador")
print("::notice::Sin pareja: " + "; ".join(sorted(set(sin)))[:3500])
print("::notice::Ejemplo: " + json.dumps(fil[:2], ensure_ascii=False)[:1500])
