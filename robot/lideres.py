"""Líderes de cada competición (goleadores, asistentes, tarjetas y porteros) desde ESPN → data/lideres.json.

Lo lanza el robot de datos; solo vuelve a leer si el fichero tiene más de 3 horas.
Goles y asistencias: estadísticas de la competición. Tarjetas y porteros: plantillas de Primera y Segunda.
"""
import json, os, re, sys, time, urllib.request
from datetime import datetime, timezone

RUTA = os.path.join(os.path.dirname(__file__), "..", "data", "lideres.json")
LIGAS = {1: "esp.1", 2: "esp.2", 3: "esp.copa_del_rey", 4: "uefa.champions", 6: "uefa.europa.conf"}
POS = {"G": "POR", "GK": "POR"}
UA = "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"

def get(url):
    for i in range(3):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30)
            return json.loads(r.read())
        except Exception as e:
            err = e; time.sleep(2)
    print("  ✗", url, err); return {}

def pos_es(p):
    p = (p or "").upper()
    if p in ("G", "GK"): return "POR"
    if p[:1] == "D" or p in ("CB", "LB", "RB", "CD-L", "CD-R", "LWB", "RWB", "SW"): return "DEF"
    if p[:1] == "M" or p in ("DM", "CM", "AM", "LM", "RM", "AM-L", "AM-R"): return "MED"
    if p[:1] == "F" or p in ("ST", "CF", "LW", "RW", "SS"): return "DEL"
    return ""

def plano(st):
    o = {}
    for c in (((st or {}).get("splits") or {}).get("categories") or []):
        for x in c.get("stats") or []:
            o.setdefault(x.get("name"), x.get("value"))
    return o

def n(v):
    try: return int(round(float(v)))
    except Exception: return 0

def goleadores_futbolme():
    """1ª RFEF: tabla de goleadores de los dos grupos en Futbolme (ESPN no cubre la categoría)."""
    import html as H
    filas = []
    for grupo, ruta in (("Grupo 1", "primera-federacion-grupo-1/3055"), ("Grupo 2", "primera-federacion-grupo-2/3056")):
        time.sleep(4)
        try:
            r = urllib.request.urlopen(urllib.request.Request("https://futbolme.com/resultados-directo/torneo/" + ruta + "/goleadores",
                                                             headers={"User-Agent": UA}), timeout=30)
            t = r.read().decode("utf-8", "replace")
        except Exception as e:
            print("  ✗ Futbolme", grupo, e); continue
        i = t.find('id="goleadores"')
        tabla = t[i:t.find("</table>", i)] if i >= 0 else ""
        for jid, jn, en, gl in re.findall(r'/jugador/[^/"]+/(\d+)"[^>]*>\s*([^<]+?)\s*</a>[\s\S]*?/equipo/[^"]+"[^>]*>\s*([^<]+?)\s*</a>[\s\S]*?<td[^>]*>\s*(\d+)\s*</td>', tabla):
            filas.append({"id": "fm" + jid, "j": H.unescape(jn), "eq": H.unescape(en), "grupo": grupo, "v": int(gl), "pj": None})
    filas.sort(key=lambda x: -x["v"])
    return filas[:30]


def main():
    forzar = "--forzar" in sys.argv
    try:
        viejo = json.load(open(RUTA))
        falta_liga = "5" not in (viejo.get("ligas") or {})
        if not forzar and not falta_liga and time.time() - datetime.fromisoformat(viejo["actualizado"]).timestamp() < 3 * 3600 - 300:
            print("Líderes: recientes, no se leen."); return
    except Exception:
        viejo = {}
    out = {"actualizado": datetime.now(timezone.utc).isoformat(timespec="seconds"), "fuente": "ESPN", "ligas": {}}
    for liga, lg in LIGAS.items():
        d = get(f"https://site.web.api.espn.com/apis/site/v2/sports/soccer/{lg}/statistics")
        def cat(nombre):
            for c in d.get("stats") or []:
                if c.get("name") == nombre:
                    filas = []
                    for l in (c.get("leaders") or [])[:20]:
                        a = l.get("athlete") or {}
                        m = re.search(r"Matches:\s*(\d+)", l.get("displayValue") or "")
                        filas.append({"id": str(a.get("id") or ""), "j": a.get("displayName") or "", "eq": (a.get("team") or {}).get("displayName") or "",
                                      "pj": int(m.group(1)) if m else None, "v": n(l.get("value"))})
                    return filas
            return []
        L = {"goles": cat("goalsLeaders"), "asistencias": cat("assistsLeaders"), "tarjetas": [], "porteros": []}
        if liga in (1, 2):
            t = get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/teams")
            equipos = [x.get("team") or {} for x in ((((t.get("sports") or [{}])[0].get("leagues") or [{}])[0]).get("teams") or [])]
            todos = []
            print(f"  {lg}: {len(equipos)} equipos")
            for e in equipos:
                r = get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/teams/{e.get('id')}/roster")
                for a in r.get("athletes") or []:
                    s = plano(a.get("statistics"))
                    todos.append({"id": str(a.get("id") or ""), "j": a.get("displayName") or "", "eq": e.get("displayName") or "",
                                  "pos": pos_es((a.get("position") or {}).get("abbreviation")), "pj": n(s.get("appearances")),
                                  "ta": n(s.get("yellowCards")), "tr": n(s.get("redCards")), "gc": n(s.get("goalsConceded")), "par": n(s.get("saves"))})
            L["tarjetas"] = [{k: p[k] for k in ("id", "j", "eq", "ta", "tr")} for p in
                             sorted([p for p in todos if p["ta"] + p["tr"] > 0], key=lambda p: (-(p["tr"] * 3 + p["ta"]), -p["ta"]))[:20]]
            L["porteros"] = [{**{k: p[k] for k in ("id", "j", "eq", "pj", "gc", "par")}, "media": round(p["gc"] / p["pj"], 2)} for p in
                             sorted([p for p in todos if p["pos"] == "POR" and p["pj"] >= 3], key=lambda p: p["gc"] / p["pj"])[:12]]
        if not L["goles"] and (viejo.get("ligas") or {}).get(str(liga)):
            L = viejo["ligas"][str(liga)]          # si ESPN falla, se queda lo anterior
        out["ligas"][str(liga)] = L
        print(f"Líderes {lg}: {len(L['goles'])} goleadores, {len(L['asistencias'])} asistentes, {len(L['tarjetas'])} tarjetas, {len(L['porteros'])} porteros")
    g5 = goleadores_futbolme()
    if g5:
        out["ligas"]["5"] = {"goles": g5, "asistencias": [], "tarjetas": [], "porteros": [], "fuente": "Futbolme"}
        print(f"Líderes 1ª RFEF (Futbolme): {len(g5)} goleadores")
    elif (viejo.get("ligas") or {}).get("5"):
        out["ligas"]["5"] = viejo["ligas"]["5"]
    with open(RUTA, "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
