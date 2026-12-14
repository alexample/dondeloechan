"""Escudos de los equipos (bajo la responsabilidad del dueño de la app) → app/src/main/assets/escudos/<id>.png + lista.json.

Fuente: logos públicos de ESPN (equipos de cada competición y de sus partidos de la temporada).
Se emparejan con nuestros ids por alias (robot/alias.json) o por nombre, se reducen a 128 px y se guardan en la app.
Uso: python3 robot/escudos.py [--seco]     (--seco: solo dice qué emparejaría, no descarga)
"""
import io, json, os, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from actualizar import norm, tokens

RAIZ = os.path.join(os.path.dirname(__file__), "..")
DEST = os.path.join(RAIZ, "app", "src", "main", "assets", "escudos")
UA = "Mozilla/5.0 (compatible; DondeLoEchan/1.0; +https://alexample.github.io/dondeloechan/)"
LIGAS = ["esp.1", "esp.2", "esp.copa_del_rey", "uefa.champions", "uefa.europa.conf", "uefa.europa", "esp.3"]
GENERICO = {"real", "deportivo", "club", "futbol", "vigo", "calcio", "football", "cf", "sociedad"}
# Marcas de filial: nunca se admite una diferencia con estas palabras (Real Madrid Castilla ≠ Real Madrid)
FILIAL = {"castilla", "b", "ii", "iii", "c", "fortuna", "fabril", "madrileno", "promesas", "atletic", "juvenil", "athletic", "bilbao", "mestalla", "u19", "u21", "u23", "women", "femenino"}

COMUN = {"atletico", "sporting", "racing", "union", "deportiva", "gimnastica", "gimnastic", "juventud", "ciudad", "pena", "athletic", "united", "city", "inter"}

def casi(a, b):
    """Un nombre contiene al otro con solo una palabra de más, distintiva y que no marca un filial (Gent ↔ KAA Gent)."""
    if not a or not b: return False
    peq, gran = (a, b) if len(a) <= len(b) else (b, a)
    extra = gran - peq
    return peq < gran and len(extra) == 1 and not (extra & FILIAL) and any(len(t) >= 4 and t not in GENERICO and t not in COMUN for t in peq)

def get(url, binario=False):
    for _ in range(3):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30).read()
            return r if binario else json.loads(r)
        except Exception as e:
            err = e; time.sleep(2)
    print("  ✗", url[:110], err); return None

def logo_de(t):
    for l in t.get("logos") or []:
        if "default" in (l.get("rel") or []) or not l.get("rel"): return l.get("href")
    return t.get("logo") or ((t.get("logos") or [{}])[0]).get("href")

def equipos_espn():
    E = {}
    def poner(t):
        h = logo_de(t)
        if not h or not t.get("id"): return
        E[str(t["id"])] = {"nombres": {t.get(k) for k in ("displayName", "shortDisplayName", "name", "location") if t.get(k)}, "logo": h}
    for lg in LIGAS:
        d = get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/teams") or {}
        for x in (((d.get("sports") or [{}])[0].get("leagues") or [{}])[0]).get("teams") or []: poner(x.get("team") or {})
        if lg in ("esp.copa_del_rey", "uefa.champions", "uefa.europa.conf", "uefa.europa"):
            s = get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/scoreboard?dates=20260701-20270630&limit=1000") or {}
            for ev in s.get("events") or []:
                for c in ((ev.get("competitions") or [{}])[0].get("competitors") or []): poner(c.get("team") or {})
    return E

def main():
    seco = "--seco" in sys.argv
    alias = {k: v for k, v in json.load(open(os.path.join(RAIZ, "robot", "alias.json"))).items() if not k.startswith("_")}
    d = json.load(open(os.path.join(RAIZ, "data", "partidos.json")))
    nuestros = {}
    for p in d["partidos"]:
        for i, n in ((p["localId"], p["local"]), (p["visitanteId"], p["visitante"])):
            if i: nuestros.setdefault(i, n)
    E = equipos_espn()
    print(f"ESPN: {len(E)} equipos con escudo · nuestros: {len(nuestros)}")
    elegido, nivel, dudas = {}, {}, []
    for i, n in nuestros.items():
        tk = tokens(n); mejor = None
        for eid, e in E.items():
            for nom in e["nombres"]:
                if alias.get(norm(nom)) == i: mejor = (3, eid); break
                te = tokens(nom)
                if not te or not tk: continue
                if te == tk: mejor = max(mejor or (0, ""), (2, eid))
                elif (te < tk and tk - te <= GENERICO) or (tk < te and te - tk <= GENERICO): mejor = max(mejor or (0, ""), (1, eid))
                elif casi(te, tk): mejor = max(mejor or (0, ""), (1, eid))
            if mejor and mejor[0] == 3: break
        if mejor: elegido[i] = mejor[1]; nivel[i] = mejor[0]
        else: dudas.append(n)
    # un mismo escudo para dos ids distintos = sospechoso (p. ej. filial y primer equipo): se descarta
    usados = {}
    for i, eid in elegido.items(): usados.setdefault(eid, []).append(i)
    for eid, ids in usados.items():
        if len(ids) > 1:
            top = max(nivel[i] for i in ids); buenos = [i for i in ids if nivel[i] == top]
            fuera = [i for i in ids if not (len(buenos) == 1 and i == buenos[0])]
            print("  ? mismo escudo para", ids, "→ se queda", buenos[0] if len(buenos) == 1 else "ninguno")
            for i in fuera: elegido.pop(i); dudas.append(nuestros[i])
    print(f"Emparejados: {len(elegido)} · sin escudo: {len(dudas)}")
    print("SIN: " + " · ".join(sorted(dudas)))
    print("EJEMPLOS: " + " · ".join(f"{nuestros[i]}={sorted(E[e]['nombres'])[0]}" for i, e in list(elegido.items())[:200]))
    if seco: return
    from PIL import Image
    os.makedirs(DEST, exist_ok=True)
    hechos = []
    for i, eid in sorted(elegido.items()):
        raw = get(E[eid]["logo"], binario=True)
        if not raw: continue
        try:
            im = Image.open(io.BytesIO(raw)).convert("RGBA")
            bb = im.getbbox()
            if bb: im = im.crop(bb)
            w, h = im.size; s = max(w, h)
            lienzo = Image.new("RGBA", (s, s), (0, 0, 0, 0)); lienzo.paste(im, ((s - w) // 2, (s - h) // 2))
            lienzo.resize((128, 128), Image.LANCZOS).save(os.path.join(DEST, f"{i}.png"), optimize=True)
            hechos.append(i)
        except Exception as e:
            print("  ✗ imagen", i, e)
    json.dump(sorted(hechos), open(os.path.join(DEST, "lista.json"), "w"))
    print(f"Escudos guardados: {len(hechos)}")

if __name__ == "__main__":
    main()
