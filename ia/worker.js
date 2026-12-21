// Despliegue: Cloudflare Workers Builds desde GitHub (carpeta ia/).
/**
 * Asistente de «Dónde lo Echan» — Cloudflare Worker con Workers AI (modelos abiertos).
 *
 * Instalación (panel de Cloudflare):
 *   1. Workers & Pages → Create → Worker → Deploy (el «Hello World» de ejemplo).
 *   2. Edit code → borra todo, pega este archivo → Deploy.
 *   3. Settings → Bindings → Add → Workers AI → nombre de la variable: AI → Deploy.
 *
 * Se despliega solo desde GitHub (Cloudflare Workers Builds, carpeta ia/, rama main).
 * La app y la web envían: {pregunta, historial:[{rol,texto}], contexto:"…guía en texto…", hoy:"…"}
 * El worker responde: {respuesta:"…"}. No guarda nada.
 */

const MODELOS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fast"];
const ORIGENES = ["https://alexample.github.io", "https://appassets.androidplatform.net"];
const MAX_PREGUNTA = 500;
// Horas UTC en que el cron también lanza el robot de RunningSpain ([3, 14] = 05:07 y 16:07 en verano). null = cada hora (pruebas).
const RUNNINGSPAIN_HORAS = [3, 14];
// Relé hacia MacroDroid para RunningSpain: el servidor de MacroDroid no entrega al móvil las llamadas
// que salen de GitHub, así que el robot llama aquí y el worker reenvía. Solo reenvía a la URL cuya
// huella SHA-256 coincide (la URL real no está en el código, que es público).
const MACRODROID_HUELLAS = ["62258f969a5362c26f8f632e3f6ffc3d83b78f81d9f14c5f900be5132bf6a178"];
const MAX_CONTEXTO = 60000;
// Segundo cron (wrangler.jsonc): pasadas rápidas de resultados de Cantera Madrid.
const CRON_CANTERA_RAPIDO = "*/20 * * * *";
const LIMITE_MIN = 6;      // preguntas por minuto y persona (IP)
const LIMITE_DIA = 60;     // preguntas por día y persona (IP)

// Marcadores en directo (football-data.org, plan gratuito: 10 consultas/minuto por clave).
// La web no puede consultarlo directamente (el navegador lo bloquea), así que pasa por aquí.
// Se guarda 50 s en la caché de Cloudflare: da igual cuánta gente mire, se hace como mucho ~1 consulta por minuto.
const FD_CLAVE = "2e0b52f50c68465084f4da6f3c3c7613";   // la misma que ya va en config.js (pública)
const FD_COMP = new Set(["PD", "CL", "SD", "CDR"]);

async function marcadores(request, env, ctx, origen) {
  const u = new URL(request.url);
  const comp = (u.searchParams.get("competitions") || "").split(",").filter(c => FD_COMP.has(c)).join(",");
  const desde = u.searchParams.get("dateFrom") || "", hasta = u.searchParams.get("dateTo") || "";
  if (!comp || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta))
    return json({ error: "Parámetros no válidos." }, 400, origen);
  const destino = `https://api.football-data.org/v4/matches?competitions=${comp}&dateFrom=${desde}&dateTo=${hasta}`;
  const clave = new Request("https://cache.dondeloechan/marcadores?" + comp + desde + hasta);
  const cache = caches.default;
  let r = await cache.match(clave);
  if (!r) {
    const fd = await fetch(destino, { headers: { "X-Auth-Token": env.FD_CLAVE || FD_CLAVE } });
    const cuerpo = await fd.text();
    if (!fd.ok) return json({ error: "football-data " + fd.status }, 502, origen);
    r = new Response(cuerpo, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=50" } });
    ctx.waitUntil(cache.put(clave, r.clone()));
  }
  return new Response(r.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
}

// Historial y forma para partidos sin CSV (Champions): football-data.org, guardado en la caché de Cloudflare.
async function fdGet(ruta, env, ctx, segundos) {
  const clave = new Request("https://cache.dondeloechan/fd" + ruta);
  const cache = caches.default;
  let r = await cache.match(clave);
  if (r) return r.json();
  const fd = await fetch("https://api.football-data.org/v4" + ruta, { headers: { "X-Auth-Token": env.FD_CLAVE || FD_CLAVE } });
  if (!fd.ok) throw new Error("football-data " + fd.status);
  const texto = await fd.text();
  ctx.waitUntil(cache.put(clave, new Response(texto, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + segundos } })));
  return JSON.parse(texto);
}
const QUITAR = new Set(["fc", "cf", "cd", "ud", "sd", "rcd", "ad", "ce", "club", "de", "del", "la", "el", "real", "sad", "ac", "as", "afc", "sc", "sv", "vfb", "fk", "ssc", "rc", "bv", "sport", "balompie", "futbol", "calcio", "1."]);
const toks = n => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(w => w.length > 2 && !QUITAR.has(w));
function parecido(nuestro, eq) {
  const a = toks(nuestro), b = new Set([...toks(eq.name), ...toks(eq.shortName), ...toks(eq.tla)]);
  if (!a.length) return false;
  return a.some(w => b.has(w) || [...b].some(x => x.length > 3 && (x.startsWith(w) || w.startsWith(x))));
}
const temporadaDe = f => { const y = +f.slice(0, 4), m = +f.slice(5, 7); const i = m >= 7 ? y : y - 1; return `${i}/${String((i + 1) % 100).padStart(2, "0")}`; };
const COMP_NOMBRE = { CL: "Champions", PD: "Primera", SD: "Segunda", CDR: "Copa", EL: "Europa League", ECL: "Conference", BL1: "Bundesliga", PL: "Premier", SA: "Serie A", FL1: "Ligue 1", DED: "Eredivisie", PPL: "Liga Portugal" };

async function historialFD(request, env, ctx, origen) {
  const u = new URL(request.url);
  const comp = (u.searchParams.get("comp") || "CL").toUpperCase(), fecha = u.searchParams.get("fecha") || "";
  const local = (u.searchParams.get("local") || "").slice(0, 60), visitante = (u.searchParams.get("visitante") || "").slice(0, 60);
  if (!FD_COMP.has(comp) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !local || !visitante) return json({ error: "Parámetros no válidos." }, 400, origen);
  const dia = n => { const d = new Date(fecha + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const lista = await fdGet(`/matches?competitions=${comp}&dateFrom=${dia(-1)}&dateTo=${dia(1)}`, env, ctx, 3600);
  const m = (lista.matches || []).find(x => parecido(local, x.homeTeam) && parecido(visitante, x.awayTeam));
  if (!m) return json({ error: "Partido no encontrado." }, 404, origen);
  const [h, fl, fv] = await Promise.all([
    fdGet(`/matches/${m.id}/head2head?limit=10`, env, ctx, 43200),
    fdGet(`/teams/${m.homeTeam.id}/matches?status=FINISHED&limit=5`, env, ctx, 10800).catch(() => null),
    fdGet(`/teams/${m.awayTeam.id}/matches?status=FINISHED&limit=5`, env, ctx, 10800).catch(() => null),
  ]);
  const idL = m.homeTeam.id, nom = t => t.id === idL ? local : t.id === m.awayTeam.id ? visitante : (t.shortName || t.name);
  const vs = { pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, ult: [] };
  const jugados = (h.matches || []).filter(x => x.status === "FINISHED" && x.score && x.score.fullTime && x.score.fullTime.home != null)
    .sort((a, b) => b.utcDate.localeCompare(a.utcDate));
  for (const x of jugados) {
    const ft = x.score.fullTime, ht = x.score.halfTime || {}, casa = x.homeTeam.id === idL;
    const gf = casa ? ft.home : ft.away, gc = casa ? ft.away : ft.home;
    vs.pj++; vs.gf += gf; vs.gc += gc; vs[gf > gc ? "g" : gf === gc ? "e" : "p"]++;
    const f = x.utcDate.slice(0, 10);
    vs.ult.push([f, temporadaDe(f), COMP_NOMBRE[x.competition && x.competition.code] || (x.competition && x.competition.name) || "", nom(x.homeTeam), nom(x.awayTeam), ft.home, ft.away, ht.home ?? null, ht.away ?? null, null]);
  }
  const forma = (d, id) => !d ? [] : (d.matches || []).filter(x => x.score && x.score.fullTime && x.score.fullTime.home != null)
    .sort((a, b) => b.utcDate.localeCompare(a.utcDate)).slice(0, 5).map(x => {
      const casa = x.homeTeam.id === id, ft = x.score.fullTime;
      return [x.utcDate.slice(0, 10), casa ? (x.awayTeam.shortName || x.awayTeam.name) : (x.homeTeam.shortName || x.homeTeam.name), casa ? "C" : "F", casa ? ft.home : ft.away, casa ? ft.away : ft.home, COMP_NOMBRE[x.competition && x.competition.code] || ""];
    });
  return new Response(JSON.stringify({ fuente: "football-data.org", vs, formaL: forma(fl, idL), formaV: forma(fv, m.awayTeam.id) }),
    { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
}

// Marcadores en tiempo real (marcador, minuto y parte) del marcador público de ESPN. Caché de 20 s para todos.
const ESPN_LIGAS = new Set(["esp.1", "esp.2", "esp.copa_del_rey", "uefa.champions", "uefa.europa.conf"]);
async function vivo(request, env, ctx, origen) {
  const u = new URL(request.url);
  const ligas = (u.searchParams.get("ligas") || "").split(",").filter(l => ESPN_LIGAS.has(l)).slice(0, 5);
  const fechas = (u.searchParams.get("fechas") || "").split(",").filter(f => /^\d{8}$/.test(f)).slice(0, 2);
  if (!ligas.length || !fechas.length) return json({ error: "Parámetros no válidos." }, 400, origen);
  const out = await espnPartidos(ligas, fechas, ctx);
  return new Response(JSON.stringify({ fuente: "ESPN", partidos: out }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
}

async function espnPartidos(ligas, fechas, ctx) {
  const cache = caches.default, out = [];
  await Promise.all(ligas.flatMap(liga => fechas.map(async fecha => {
    const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${liga}/scoreboard?dates=${fecha}`;
    const clave = new Request("https://cache.dondeloechan/espn/" + liga + "/" + fecha);
    let r = await cache.match(clave), d;
    if (r) d = await r.json();
    else {
      const x = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (DondeLoEchan)" } });
      if (!x.ok) return;
      d = await x.json();
      ctx.waitUntil(cache.put(clave, new Response(JSON.stringify(d), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=20" } })));
    }
    for (const ev of d.events || []) {
      const c = (ev.competitions || [])[0]; if (!c) continue;
      const eq = l => (c.competitors || []).find(t => t.homeAway === l) || {};
      const h = eq("home"), a = eq("away"), st = ev.status || {}, ty = st.type || {};
      const team = t => ({ name: (t.team || {}).displayName || "", shortName: (t.team || {}).shortDisplayName || "", tla: (t.team || {}).abbreviation || "" });
      const idL = String((h.team || {}).id || ""), idV = String((a.team || {}).id || "");
      // Goles y expulsiones: minuto, jugador y equipo (L = local, V = visitante).
      const eventos = (c.details || []).filter(e => !e.shootout && (e.scoringPlay || e.redCard)).map(e => {
        const eqId = String((e.team || {}).id || ""), j = (e.athletesInvolved || [])[0] || {};
        return { t: e.scoringPlay ? "g" : "r", min: (e.clock || {}).displayValue || "", seg: (e.clock || {}).value || 0,
          j: j.displayName || j.shortName || "", lado: eqId === idL ? "L" : eqId === idV ? "V" : "",
          pen: !!e.penaltyKick, pp: !!e.ownGoal };
      }).filter(e => e.lado);
      out.push({ id: ev.id, liga, utcDate: ev.date, homeTeam: team(h), awayTeam: team(a),
        gl: h.score != null ? +h.score : null, gv: a.score != null ? +a.score : null,
        estado: ty.state || "", detalle: ty.name || "", reloj: st.displayClock || "", parte: st.period || 0, eventos });
    }
  })));
  return out;
}

// Un partido concreto en directo (lo usa la app de Android en segundo plano para los avisos de gol y de final).
// ?liga=1..6&fecha=AAAAMMDD&local=…&visitante=…  →  {encontrado, estado: pre|in|post, gl, gv, reloj, parte, detalle, eventos}
const ESPN_DE_LIGA = { 1: "esp.1", 2: "esp.2", 3: "esp.copa_del_rey", 4: "uefa.champions", 6: "uefa.europa.conf" };
const ALIAS_VIVO = { "Heart of Midlothian": "Hearts", "Red Star Belgrade": "Crvena Zvezda", "FC Copenhagen": "København", "San Sebastián de los Reyes": "UD Sanse" };
// Alineaciones (titulares, formación y banquillo), árbitro y estadio en cuanto se publican (~1 h antes).
// ESPN (resumen del partido) para Primera, Segunda, Copa, Champions y Conference; FotMob para 1ª RFEF si las tiene.
const POS_ES = p => { p = String(p || "").toUpperCase(); if (p === "G" || p === "GK") return "POR";
  if (/^(CD|CB|LB|RB|LWB|RWB|D|SW)/.test(p)) return "DEF"; if (/^(DM|CM|AM|LM|RM|M)/.test(p)) return "MED"; if (/^(F|CF|ST|LW|RW|SS)/.test(p)) return "DEL"; return ""; };
async function alineaciones(request, env, ctx, origen) {
  const u = new URL(request.url), liga = +u.searchParams.get("liga"), fecha = u.searchParams.get("fecha") || "";
  const local = (u.searchParams.get("local") || "").slice(0, 60), visitante = (u.searchParams.get("visitante") || "").slice(0, 60);
  const resp = o => new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
  if (!/^\d{8}$/.test(fecha) || !local || !visitante) return resp({ disponible: false });
  const ali = t => ALIAS_VIVO[t.name] ? { ...t, name: ALIAS_VIVO[t.name], shortName: ALIAS_VIVO[t.name] } : t;
  if (ESPN_DE_LIGA[liga]) {
    const lista = await espnPartidos([ESPN_DE_LIGA[liga]], [fecha], ctx);
    const x = lista.find(x => parecido(local, ali(x.homeTeam || {})) && parecido(visitante, ali(x.awayTeam || {})));
    if (!x || !x.id) return resp({ disponible: false });
    const clave = new Request("https://cache.dondeloechan/espn-sum/" + x.id);
    let r = await caches.default.match(clave), s;
    if (r) s = await r.json();
    else {
      const f = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${ESPN_DE_LIGA[liga]}/summary?event=${x.id}`, { headers: { "User-Agent": "Mozilla/5.0 (DondeLoEchan)" } });
      if (!f.ok) return resp({ disponible: false });
      s = await f.json();
      ctx.waitUntil(caches.default.put(clave, new Response(JSON.stringify({ rosters: s.rosters, gameInfo: s.gameInfo }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + (x.estado === "post" ? 21600 : 120) } })));
    }
    const equipos = (s.rosters || []).map(ro => {
      const jug = (ro.roster || []).map(p => ({ n: p.jersey || "", j: (p.athlete || {}).displayName || "", pos: POS_ES((p.position || {}).abbreviation),
        sitio: +p.formationPlace || 0, titular: !!p.starter, entra: !!p.subbedIn, sale: !!p.subbedOut }));
      return { lado: ro.homeAway === "home" ? "L" : "V", formacion: ro.formation || "",
        titulares: jug.filter(p => p.titular).sort((a, b) => a.sitio - b.sitio), suplentes: jug.filter(p => !p.titular) };
    }).filter(e => e.titulares.length >= 11);
    const gi = s.gameInfo || {};
    const arbitro = ((gi.officials || []).find(o => /referee|árbitro/i.test(((o.position || {}).displayName) || (o.position || {}).name || "")) || (gi.officials || [])[0] || {}).displayName || "";
    return resp({ disponible: equipos.length === 2, fuente: "ESPN", equipos, arbitro, estadio: ((gi.venue || {}).fullName) || "" });
  }
  if (liga === 5) {
    const d = await fmGet(`/matches?date=${fecha}&timezone=Europe/Madrid`, ctx, 120);
    let m = null;
    for (const L of d.leagues || []) if (L.primaryId === FM_RFEF)
      for (const z of L.matches || []) if (parecido(local, { name: (z.home || {}).name }) && parecido(visitante, { name: (z.away || {}).name })) m = z;
    if (!m) return resp({ disponible: false });
    const md = await fmGet(`/matchDetails?matchId=${m.id}`, ctx, 120);
    const lu = (md.content || {}).lineup || {};
    const eq = (t, lado) => ({ lado, formacion: (t || {}).formation || "",
      titulares: ((t || {}).starters || []).map(p => ({ n: String(p.shirtNumber || ""), j: p.name || "", pos: "" })),
      suplentes: ((t || {}).subs || []).map(p => ({ n: String(p.shirtNumber || ""), j: p.name || "" })) });
    const equipos = [eq(lu.homeTeam, "L"), eq(lu.awayTeam, "V")].filter(e => e.titulares.length >= 11);
    return resp({ disponible: equipos.length === 2, fuente: "FotMob", equipos, arbitro: "", estadio: "" });
  }
  return resp({ disponible: false });
}

// ---- Datos para el modo burbujas (ESPN, público): plantillas con estadísticas por jugador y estadísticas de partido.
// (Los líderes de cada competición los guarda el robot en data/lideres.json.)
const ESPN_H = { headers: { "User-Agent": "Mozilla/5.0 (DondeLoEchan)" } };
async function espnJSON(url, segundos, ctx) {
  const clave = new Request("https://cache.dondeloechan/x/" + encodeURIComponent(url));
  const r = await caches.default.match(clave); if (r) return r.json();
  const x = await fetch(url, ESPN_H); if (!x.ok) throw new Error("ESPN " + x.status);
  const d = await x.json();
  ctx.waitUntil(caches.default.put(clave, new Response(JSON.stringify(d), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + segundos } })));
  return d;
}
async function guardadoX(clave, segundos, ctx, fn) {
  const req = new Request("https://cache.dondeloechan/calc/" + clave);
  const r = await caches.default.match(req); if (r) return r.json();
  const d = await fn();
  ctx.waitUntil(caches.default.put(req, new Response(JSON.stringify(d), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + segundos } })));
  return d;
}
const RESP = (o, origen, seg) => new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + (seg || 300), ...cors(origen) } });
// Estadísticas de un jugador de la plantilla (todas las categorías, aplanadas por nombre)
function statsPlano(st) {
  const o = {}, cats = ((st || {}).splits || {}).categories || [];
  for (const c of cats) for (const x of c.stats || []) if (o[x.name] == null) o[x.name] = x.value;
  return o;
}
const nNum = v => v == null || isNaN(v) ? null : Math.round(+v);
function jugadorDe(a) {
  const s = statsPlano(a.statistics);
  return { id: String(a.id || ""), j: a.displayName || "", n: a.jersey || "", pos: POS_ES((a.position || {}).abbreviation), edad: a.age || null,
    nac: a.citizenship || "", pj: nNum(s.appearances), tit: nNum(s.starts), g: nNum(s.totalGoals), a: nNum(s.goalAssists),
    ta: nNum(s.yellowCards), tr: nNum(s.redCards), par: nNum(s.saves), gc: nNum(s.goalsConceded), tiros: nNum(s.totalShots) };
}
const norm2 = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function equiposLiga(lg, ctx) {
  const d = await espnJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/teams`, 86400, ctx);
  return ((((d.sports || [])[0] || {}).leagues || [])[0] || {}).teams?.map(t => t.team || {}) || [];
}
async function plantilla(lg, id, ctx) {
  const d = await espnJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/teams/${id}/roster`, 6 * 3600, ctx);
  return (d.athletes || []).map(jugadorDe);
}
// Plantilla de un equipo: ?liga=1..6&nombre=…  (se busca en la competición y, si no, en Primera y Segunda)
async function equipoDatos(request, env, ctx, origen) {
  const u = new URL(request.url), liga = +u.searchParams.get("liga"), nombre = (u.searchParams.get("nombre") || "").slice(0, 60);
  if (!nombre) return RESP({ disponible: false }, origen);
  const ligas = [...new Set([ESPN_DE_LIGA[liga], "esp.1", "esp.2"].filter(Boolean))];
  for (const lg of ligas) {
    let eqs = []; try { eqs = await equiposLiga(lg, ctx) } catch (e) { continue }
    // El más parecido (no el primero que encaje): «Real Madrid» no debe acabar en «Atlético Madrid».
    const A = new Set(toks(nombre)), nA = norm2(nombre);
    let t = null, mejor = 0;
    for (const x of eqs) for (const n of [x.displayName, x.shortDisplayName, x.name, x.location].filter(Boolean)) {
      const B = new Set(toks(n)); let com = 0; for (const w of A) if (B.has(w)) com++;
      const p = (norm2(n) === nA ? 2 : 0) + com / (new Set([...A, ...B]).size || 1);
      if (p > mejor) { mejor = p; t = x; }
    }
    if (!t || mejor < 0.5) continue;
    const jug = await plantilla(lg, t.id, ctx);
    let info = {}; try { info = (await espnJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/teams/${t.id}`, 6 * 3600, ctx)).team || {} } catch (e) {}
    const orden = { POR: 0, DEF: 1, MED: 2, DEL: 3, "": 4 };
    return RESP({ disponible: true, fuente: "ESPN", id: t.id, liga: lg, nombre: t.displayName, resumen: info.standingSummary || "",
      jugadores: jug.sort((a, b) => orden[a.pos] - orden[b.pos] || (+a.n || 99) - (+b.n || 99)) }, origen, 3600);
  }
  return RESP({ disponible: false }, origen, 3600);
}
// Estadísticas del partido (posesión, tiros…), estadio y, si es en los próximos 7 días, el tiempo previsto (Open-Meteo).
const EST_ES = { possessionPct: "Posesión (%)", totalShots: "Tiros", shotsOnTarget: "Tiros a puerta", wonCorners: "Córners", foulsCommitted: "Faltas",
  yellowCards: "Amarillas", redCards: "Rojas", offsides: "Fueras de juego", saves: "Paradas", accuratePasses: "Pases buenos", totalPasses: "Pases",
  effectiveTackles: "Entradas ganadas", totalCrosses: "Centros", interceptions: "Intercepciones" };
const WMO_ES = c => c === 0 ? "Despejado" : c <= 2 ? "Poco nuboso" : c === 3 ? "Nublado" : c <= 48 ? "Niebla" : c <= 57 ? "Llovizna" : c <= 67 ? "Lluvia" : c <= 77 ? "Nieve" : c <= 82 ? "Chubascos" : c <= 86 ? "Chubascos de nieve" : "Tormenta";
async function fichaExtra(request, env, ctx, origen) {
  const u = new URL(request.url), liga = +u.searchParams.get("liga"), fecha = u.searchParams.get("fecha") || "", inicio = u.searchParams.get("inicio") || "";
  const local = (u.searchParams.get("local") || "").slice(0, 60), visitante = (u.searchParams.get("visitante") || "").slice(0, 60);
  const lg = ESPN_DE_LIGA[liga];
  if (!/^\d{8}$/.test(fecha) || !local || !visitante || !lg) return RESP({ disponible: false }, origen, 120);
  const ali = t => ALIAS_VIVO[t.name] ? { ...t, name: ALIAS_VIVO[t.name], shortName: ALIAS_VIVO[t.name] } : t;
  const x = (await espnPartidos([lg], [fecha], ctx)).find(x => parecido(local, ali(x.homeTeam || {})) && parecido(visitante, ali(x.awayTeam || {})));
  if (!x || !x.id) return RESP({ disponible: false }, origen, 120);
  const s = await espnJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/summary?event=${x.id}`, x.estado === "post" ? 21600 : x.estado === "in" ? 60 : 900, ctx);
  const bx = ((s.boxscore || {}).teams || []), lado = h => bx.find(t => t.homeAway === h) || {};
  const val = (t, n) => { const z = (t.statistics || []).find(q => q.name === n); return z ? z.displayValue : null; };
  const estad = x.estado === "pre" ? [] : Object.keys(EST_ES).map(n => ({ k: n, t: EST_ES[n], l: val(lado("home"), n), v: val(lado("away"), n) })).filter(r => r.l != null && r.v != null);
  const ven = (s.gameInfo || {}).venue || {}, ciudad = (ven.address || {}).city || "";
  let tiempo = null;
  const k = Date.parse(inicio);
  if (ciudad && k && k > Date.now() - 3 * 3600e3 && k < Date.now() + 7 * 864e5) {
    try {
      tiempo = await guardadoX("tiempo/" + encodeURIComponent(ciudad) + "/" + inicio.slice(0, 13), 3 * 3600, ctx, async () => {
        const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(ciudad)}&count=1&language=es`)).json();
        const p = (g.results || [])[0]; if (!p) return null;
        const dia = new Date(k).toISOString().slice(0, 10);
        const f = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&timezone=UTC&start_date=${dia}&end_date=${dia}`)).json();
        const h = f.hourly || {}, i = Math.max(0, Math.min(23, new Date(k).getUTCHours()));
        if (!h.time || h.temperature_2m[i] == null) return null;
        return { ciudad: p.name, temp: Math.round(h.temperature_2m[i]), lluvia: h.precipitation_probability[i], viento: Math.round(h.wind_speed_10m[i]), cielo: WMO_ES(h.weather_code[i]), codigo: h.weather_code[i] };
      });
    } catch (e) { tiempo = null; }
  }
  return RESP({ disponible: true, fuente: "ESPN", estado: x.estado, estadisticas: estad, estadio: ven.fullName || "", ciudad,
    capacidad: ven.capacity || null, tiempo }, origen, x.estado === "in" ? 30 : 300);
}

const normA = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// Nombres de las webs de origen → nuestro id (robot/alias.json), para emparejar los equipos de VAVEL
async function aliasRobot(ctx) {
  try {
    const d = await guardadoX("alias-robot", 86400, ctx, async () => (await fetch("https://raw.githubusercontent.com/Alexample/dondeloechan/main/robot/alias.json")).json());
    return d || {};
  } catch (e) { return {}; }
}
async function partidoVivo(request, env, ctx) {
  const u = new URL(request.url), liga = +u.searchParams.get("liga"), fecha = u.searchParams.get("fecha") || "";
  const local = (u.searchParams.get("local") || "").slice(0, 60), visitante = (u.searchParams.get("visitante") || "").slice(0, 60);
  const resp = o => new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (!/^\d{8}$/.test(fecha) || !local || !visitante) return resp({ encontrado: false, error: "Parámetros no válidos." });
  let lista = [];
  if (liga === 5) {
    try { lista = (await rfefFotmob(ctx, fecha)).map(x => ({ ...x, homeTeam: { name: x.local }, awayTeam: { name: x.visitante } })); } catch (e) { lista = []; }
    const fm = lista.find(x => parecido(local, x.homeTeam) && parecido(visitante, x.awayTeam));
    if (fm) return resp({ encontrado: true, fuente: "FotMob", estado: fm.estado, gl: fm.gl, gv: fm.gv, reloj: fm.reloj || "", parte: fm.parte || 0, detalle: fm.detalle || "", eventos: fm.eventos || [] });
    // FotMob ya no responde (pide autenticación desde dic. 2026): marcador de VAVEL, sin goleadores
    const [vv, alias] = await Promise.all([rfefVavel(ctx), aliasRobot(ctx)]);
    const igual = (nuestro, suyo) => alias[normA(suyo)] === normA(nuestro).replace(/ /g, "-") || parecido(nuestro, { name: suyo });
    const v = vv.find(x => igual(local, x.local) && igual(visitante, x.visitante));
    if (!v) return resp({ encontrado: false });
    return resp({ encontrado: true, fuente: "VAVEL", estado: v.estado, gl: v.gl, gv: v.gv, reloj: "", parte: 0, detalle: v.detalle || "", eventos: [] });
  } else if (ESPN_DE_LIGA[liga]) {
    lista = await espnPartidos([ESPN_DE_LIGA[liga]], [fecha], ctx);
  }
  const ali = t => ALIAS_VIVO[t.name] ? { ...t, name: ALIAS_VIVO[t.name], shortName: ALIAS_VIVO[t.name] } : t;
  const x = lista.find(x => parecido(local, ali(x.homeTeam || {})) && parecido(visitante, ali(x.awayTeam || {})));
  if (!x) return resp({ encontrado: false });
  return resp({ encontrado: true, estado: x.estado, gl: x.gl, gv: x.gv, reloj: x.reloj || "", parte: x.parte || 0, detalle: x.detalle || "", eventos: x.eventos || [] });
}

// ---- Valoraciones de carreras de RunningSpain (estrellas de 1 a 5)
// KV "VALORA": "todas" = {clave: [suma, votos]} · "v:<clave>:<dispositivo>" = voto de ese dispositivo (se puede cambiar)
const usoVotos = new Map();   // ip -> {min, tMin, dia, tDia}: freno contra abusos
function permitirVoto(ip) {
  const ahora = Date.now();
  const u = usoVotos.get(ip) || { min: 0, tMin: ahora, dia: 0, tDia: ahora };
  if (ahora - u.tMin > 60_000) { u.min = 0; u.tMin = ahora; }
  if (ahora - u.tDia > 86_400_000) { u.dia = 0; u.tDia = ahora; }
  if (u.min >= 15 || u.dia >= 150) return false;
  u.min++; u.dia++;
  usoVotos.set(ip, u);
  if (usoVotos.size > 5000) usoVotos.clear();
  return true;
}

async function valoraciones(request, env, origen) {
  if (!env.VALORA) return json({ error: "Falta el almacén de valoraciones." }, 500, origen);
  if (request.method === "GET") {
    const todas = await env.VALORA.get("todas");
    return new Response(todas || "{}", { status: 200, headers: { "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=30", ...cors(origen) } });
  }
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  if (!permitirVoto(ip)) return json({ error: "Demasiados votos seguidos. Prueba más tarde." }, 429, origen);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const clave = String(d.k || ""), estrellas = Number(d.e), disp = String(d.d || "");
  if (!/^[a-z0-9-]{3,90}$/.test(clave) || !Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5
      || !/^[a-z0-9]{16,40}$/.test(disp)) return json({ error: "Voto no válido." }, 400, origen);
  const kv = "v:" + clave + ":" + disp;
  const antes = Number(await env.VALORA.get(kv)) || 0;
  const todas = JSON.parse((await env.VALORA.get("todas")) || "{}");
  const [suma, votos] = todas[clave] || [0, 0];
  todas[clave] = antes ? [suma - antes + estrellas, votos] : [suma + estrellas, votos + 1];
  await env.VALORA.put(kv, String(estrellas));
  await env.VALORA.put("todas", JSON.stringify(todas));
  return json({ k: clave, v: todas[clave] }, 200, origen);
}

// ---------------------------------------------------------------- RunningSpain: visitas de cada ficha
// Contador anónimo (D1 «runningspain-visitas», tabla vistas(k, n)). Cada dispositivo cuenta una visita por ficha y día
// (lo controla la web); aquí solo se suma, con tope por IP. No se guarda nada del visitante.
const usoVistas = new Map();
function permitirVistas(ip) {
  const ahora = Date.now();
  const u = usoVistas.get(ip) || { min: 0, tMin: ahora, dia: 0, tDia: ahora };
  if (ahora - u.tMin > 60_000) { u.min = 0; u.tMin = ahora; }
  if (ahora - u.tDia > 86_400_000) { u.dia = 0; u.tDia = ahora; }
  if (u.min >= 20 || u.dia >= 400) return false;
  u.min++; u.dia++;
  usoVistas.set(ip, u);
  if (usoVistas.size > 5000) usoVistas.clear();
  return true;
}

async function visitas(request, env, origen, ctx) {
  if (!env.VISTAS_DB) return json({ error: "Falta la base de visitas." }, 500, origen);
  if (request.method === "GET") {   // todas las cuentas, 5 min en caché (para no leer la base en cada visita)
    const cache = caches.default, clave = new Request("https://cache.local/runningspain-visitas");
    let r = await cache.match(clave);
    if (!r) {
      const { results } = await env.VISTAS_DB.prepare("SELECT k, n FROM vistas").all();
      const obj = {};
      for (const f of results || []) obj[f.k] = f.n;
      r = new Response(JSON.stringify(obj), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
      ctx && ctx.waitUntil ? ctx.waitUntil(cache.put(clave, r.clone())) : await cache.put(clave, r.clone());
    }
    return new Response(r.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=120", ...cors(origen) } });
  }
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  if (!permitirVistas(request.headers.get("CF-Connecting-IP") || "anon")) return json({ error: "Demasiadas." }, 429, origen);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const ks = [...new Set((Array.isArray(d.ks) ? d.ks : []).map(String))].filter(k => /^[a-z0-9-]{3,90}$/.test(k)).slice(0, 40);
  if (!ks.length) return json({ ok: 0 }, 200, origen);
  const st = env.VISTAS_DB.prepare("INSERT INTO vistas (k, n) VALUES (?1, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1");
  await env.VISTAS_DB.batch(ks.map(k => st.bind(k)));
  return json({ ok: ks.length }, 200, origen);
}

async function macrodroid(request) {
  const hook = request.headers.get("X-Hook") || "";
  if (!hook.startsWith("https://trigger.macrodroid.com/")) return new Response("Destino no válido", { status: 400 });
  const huella = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(hook)))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  if (!MACRODROID_HUELLAS.includes(huella)) return new Response("Destino no permitido", { status: 403 });
  const cuerpo = (await request.text()).slice(0, 3800);
  const r = await fetch(hook, { method: "POST", body: cuerpo, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// 1ª RFEF en directo: el calendario de VAVEL marca los partidos «En juego» con su marcador (sin minuto).
// Se guarda 60 s en la caché para todos.
const DESHTML = s => String(s || "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó").replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ").trim();
// FotMob (fuente principal de 1ª RFEF en directo): marcador, minuto, parte y goleadores.
const FM_RFEF = 8968;   // id de la Primera Federación en FotMob (los grupos cuelgan de él)
async function fmGet(ruta, ctx, segundos) {
  const clave = new Request("https://cache.dondeloechan/fm" + ruta);
  const cache = caches.default;
  const r = await cache.match(clave);
  if (r) return r.json();
  const x = await fetch("https://www.fotmob.com/api/data" + ruta, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Accept": "application/json" } });
  if (!x.ok) throw new Error("fotmob " + x.status);
  const t = await x.text();
  ctx.waitUntil(cache.put(clave, new Response(t, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + segundos } })));
  return JSON.parse(t);
}
function fmEventos(md) {
  const ev = (md && md.header && md.header.events) || {}, out = [];
  for (const [clave, lado] of [["homeTeamGoals", "L"], ["awayTeamGoals", "V"]]) {
    for (const lista of Object.values(ev[clave] || {})) for (const e of lista || []) {
      if (e.isPenaltyShootoutEvent) continue;
      const min = e.time != null ? `${e.time}${e.overloadTime ? "+" + e.overloadTime : ""}'` : "";
      out.push({ t: "g", min, seg: (e.time || 0) * 60 + (e.overloadTime || 0) * 6, j: e.fullName || e.nameStr || (e.player || {}).name || "",
        lado, pen: /pen/i.test(String(e.suffix || e.goalDescription || "")), pp: !!e.ownGoal });
    }
  }
  for (const [clave, lado] of [["homeTeamRedCards", "L"], ["awayTeamRedCards", "V"]]) {
    for (const lista of Object.values(ev[clave] || {})) for (const e of lista || []) {
      out.push({ t: "r", min: e.time != null ? `${e.time}'` : "", seg: (e.time || 0) * 60, j: e.fullName || e.nameStr || "", lado });
    }
  }
  return out.sort((a, b) => a.seg - b.seg);
}
async function rfefFotmob(ctx, fecha) {
  const hoy = /^\d{8}$/.test(fecha || "") ? fecha
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");
  const d = await fmGet(`/matches?date=${hoy}&timezone=Europe/Madrid`, ctx, 30);
  const out = [];
  for (const L of d.leagues || []) {
    if (L.primaryId !== FM_RFEF) continue;
    for (const m of L.matches || []) {
      const st = m.status || {};
      if (!st.started && !st.cancelled) continue;
      const estado = st.cancelled ? "post" : st.finished ? "post" : "in";
      const corto = (st.liveTime && st.liveTime.short) || "";
      const halfs = st.halfs || {};
      const x = { grupo: /2/.test(L.name || "") ? "2" : "1", local: (m.home || {}).name || "", visitante: (m.away || {}).name || "",
        gl: (m.home || {}).score, gv: (m.away || {}).score, estado,
        detalle: st.cancelled ? "Aplazado" : st.finished ? "Final" : /HT|desc/i.test(corto) ? "Descanso" : "En juego",
        reloj: /\d/.test(corto) ? corto.replace(/[^\d+]/g, "") + "'" : "", parte: halfs.secondHalfStarted ? 2 : 1, eventos: [] };
      if ((x.gl || 0) + (x.gv || 0) > 0) {
        try { x.eventos = fmEventos(await fmGet(`/matchDetails?matchId=${m.id}`, ctx, st.finished ? 3600 : 60)); } catch (e) { }
      }
      out.push(x);
    }
  }
  return out;
}

// 1ª RFEF desde VAVEL (calendario y resultados de los dos grupos): marcador y estado, sin minuto ni goleadores.
async function rfefVavel(ctx) {
  const cache = caches.default, out = [];
  await Promise.all(["primera-federacion-grupo-1/calendario", "primera-federacion-grupo-2/calendario",
                     "primera-federacion-grupo-1/resultados", "primera-federacion-grupo-2/resultados"].map(async ruta => {
    const [g, tipo] = ruta.split("/");
    const clave = new Request("https://cache.dondeloechan/vavel/" + ruta);
    let r = await cache.match(clave), txt;
    if (r) txt = await r.text();
    else {
      const x = await fetch(`https://www.vavel.com/es/data/${g}/${tipo}/`, { headers: { "User-Agent": "Mozilla/5.0 (DondeLoEchan)", "Accept-Language": "es-ES" } });
      if (!x.ok) return;
      txt = await x.text();
      ctx.waitUntil(cache.put(clave, new Response(txt, { headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=60" } })));
    }
    for (const tr of (txt.match(/<tr class="fx[^"]*">[\s\S]*?<\/tr>/g) || []).slice(0, tipo === "resultados" ? 12 : 400)) {
      const h = tr.match(/class="h[^"]*"[^>]*>([^<]+)</), a = tr.match(/class="a[^"]*"[^>]*>([^<]+)</);
      const sc = tr.match(/<span class="sc">\s*(\d+)\s*-\s*(\d+)\s*<\/span>/), wt = tr.match(/<span class="wt">([^<]+)<\/span>/);
      const cls = (tr.match(/<td class="w ([^"]+)"/) || [])[1] || "";
      if (!h || !a || !sc) continue;
      const det = DESHTML(wt ? wt[1] : "");
      const estado = /live/.test(cls) || /juego|descanso|directo/i.test(det) ? "in" : /ft|fin/.test(cls) || /final/i.test(det) ? "post" : "pre";
      if (estado === "pre") continue;
      out.push({ grupo: g.slice(-1), local: DESHTML(h[1]), visitante: DESHTML(a[1]), gl: +sc[1], gv: +sc[2], estado, detalle: det });
    }
  }));
  return out;
}
async function rfefVivo(env, ctx, origen) {
  try {
    const p = await rfefFotmob(ctx);
    return new Response(JSON.stringify({ fuente: "FotMob", partidos: p }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
  } catch (e) { /* si FotMob falla, VAVEL */ }
  const out = await rfefVavel(ctx);
  return new Response(JSON.stringify({ fuente: "VAVEL", partidos: out }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origen) } });
}

const uso = new Map();     // ip -> {min, tMin, dia, tDia}  (memoria del worker: freno básico contra abusos)

function cors(origen) {
  const ok = ORIGENES.includes(origen);
  return {
    "Access-Control-Allow-Origin": ok ? origen : ORIGENES[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

// ---------------------------------------------------------------- RunningSpain: lectura con IA (último recurso)
// Solo responde al robot de GitHub de alexample/RunningSpain: cada ejecución trae un token firmado por GitHub (OIDC),
// así que no hace falta guardar ninguna clave. Tope diario para no gastar: RS_IA_TOPE_DIA lecturas.
const RS_IA_TOPE_DIA = 40;
const GH_ISS = "https://token.actions.githubusercontent.com";
let jwksCache = { t: 0, keys: [] };

function b64url(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

async function tokenGitHubValido(auth) {
  const jwt = (auth || "").replace(/^Bearer\s+/i, "");
  const partes = jwt.split(".");
  if (partes.length !== 3) return false;
  let cab, datos;
  try {
    cab = JSON.parse(new TextDecoder().decode(b64url(partes[0])));
    datos = JSON.parse(new TextDecoder().decode(b64url(partes[1])));
  } catch { return false; }
  const ahora = Date.now() / 1000;
  if (datos.iss !== GH_ISS || datos.aud !== "runningspain-ia" || datos.repository !== "alexample/RunningSpain"
      || !(datos.exp > ahora) || (datos.nbf && datos.nbf > ahora + 60)) return false;
  if (Date.now() - jwksCache.t > 3600e3) {
    const r = await fetch(GH_ISS + "/.well-known/jwks");
    jwksCache = { t: Date.now(), keys: (await r.json()).keys || [] };
  }
  const jwk = jwksCache.keys.find(k => k.kid === cab.kid);
  if (!jwk || cab.alg !== "RS256") return false;
  const clave = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", clave, b64url(partes[2]), new TextEncoder().encode(partes[0] + "." + partes[1]));
}

async function runningspainIA(request, env) {
  const resp = (o, e) => new Response(JSON.stringify(o), { status: e, headers: { "Content-Type": "application/json; charset=utf-8" } });
  if (request.method !== "POST") return resp({ error: "Usa POST." }, 405);
  if (!(await tokenGitHubValido(request.headers.get("Authorization")))) return resp({ error: "No autorizado." }, 401);
  if (!env.AI) return resp({ error: "Sin Workers AI." }, 500);
  const dia = "ia:" + new Date().toISOString().slice(0, 10);
  const usadas = parseInt((await env.VALORA.get(dia)) || "0", 10);
  if (usadas >= RS_IA_TOPE_DIA) return resp({ error: "Tope diario alcanzado." }, 429);
  await env.VALORA.put(dia, String(usadas + 1), { expirationTtl: 3 * 86400 });

  let d;
  try { d = await request.json(); } catch { return resp({ error: "Petición no válida." }, 400); }
  const imgs = (d.imagenes || []).slice(0, 30).map((x, i) => `${i}: ${String(x.u).slice(0, 200)} | ${String(x.alt || "").slice(0, 80)}`).join("\n");
  const links = (d.enlaces || []).slice(0, 40).map((x, i) => `${i}: ${String(x.u).slice(0, 200)} | ${String(x.t || "").slice(0, 80)}`).join("\n");
  const faltan = (d.faltan || []).join(", ");
  const sistema = "Eres un extractor de datos de carreras populares de running en España. Respondes SOLO con un objeto JSON válido, sin texto alrededor. " +
    "Nunca inventes: si el dato no aparece claramente en el material, pon null.";
  const pregunta = d.modo === "resultados"
    ? `Carrera: «${String(d.nombre || "").slice(0, 120)}» en ${String(d.lugar || "").slice(0, 80)}, disputada el ${String(d.fecha || "").slice(0, 10)}.\n` +
      `¿Cuál de estos enlaces lleva a las clasificaciones o resultados de ESTA edición (no de años anteriores, ni listados generales de todas las carreras, ni inscripciones)?\n` +
      `Devuelve este JSON: {"resultados": número del enlace o null si ninguno es claramente eso}\n\nENLACES:\n${links || "(ninguno)"}`
    : `Carrera: «${String(d.nombre || "").slice(0, 120)}» en ${String(d.lugar || "").slice(0, 80)}, fecha prevista ${String(d.fecha || "").slice(0, 10)}. Hoy es ${new Date().toISOString().slice(0, 10)}.\n` +
    `Faltan estos datos: ${faltan}.\n\n` +
    `Devuelve este JSON:\n{"km": distancias de ESTA carrera separadas por " · " (p. ej. "21,097 km · 10 km"; NO avituallamientos, puntos kilométricos ni distancias a otros pueblos) o null,\n` +
    ` "inscripcion": "abierta" | "cerrada" | "agotada" | "proximamente" | null (según lo que diga el texto HOY),\n` +
    ` "cartel": número de la imagen que es el cartel oficial de esta edición (de la lista IMÁGENES) o null,\n` +
    ` "recorrido": número del enlace al mapa/track/plano del recorrido (de la lista ENLACES) o null}\n\n` +
    `IMÁGENES:\n${imgs || "(ninguna)"}\n\nENLACES:\n${links || "(ninguno)"}\n\nTEXTO:\n${String(d.texto || "").slice(0, 14000)}`;
  for (const modelo of MODELOS) {
    try {
      const r = await env.AI.run(modelo, { messages: [{ role: "system", content: sistema }, { role: "user", content: pregunta }], max_tokens: 250, temperature: 0 });
      const texto = (r && (r.response || (r.result && r.result.response))) || "";
      const m = (typeof texto === "string" ? texto : JSON.stringify(texto)).match(/\{[\s\S]*\}/);
      if (m) return resp({ ...JSON.parse(m[0]), modelo }, 200);
    } catch (e) { /* siguiente modelo */ }
  }
  return resp({ error: "La IA no respondió." }, 502);
}

function json(obj, estado, origen) {
  return new Response(JSON.stringify(obj), {
    status: estado,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origen) },
  });
}

function permitir(ip) {
  const ahora = Date.now();
  const u = uso.get(ip) || { min: 0, tMin: ahora, dia: 0, tDia: ahora };
  if (ahora - u.tMin > 60_000) { u.min = 0; u.tMin = ahora; }
  if (ahora - u.tDia > 86_400_000) { u.dia = 0; u.tDia = ahora; }
  if (u.min >= LIMITE_MIN || u.dia >= LIMITE_DIA) return false;
  u.min++; u.dia++;
  uso.set(ip, u);
  if (uso.size > 5000) uso.clear();
  return true;
}

const SISTEMA = (hoy, contexto) => `Eres el asistente de «Dónde lo Echan», una guía de fútbol español en televisión (LALIGA EA SPORTS, LALIGA HYPERMOTION, Primera Federación, Copa del Rey, Champions y Conference League).

Hoy es ${hoy} (hora peninsular española).

REGLAS
- Responde SIEMPRE en español, de forma breve y directa (2–6 frases o una lista corta).
- Usa ÚNICAMENTE los datos de la GUÍA de abajo. Si algo no está en la guía (por ejemplo, alineaciones, lesiones, fichajes, partidos de otras ligas), dilo con naturalidad y no lo inventes.
- Para los canales indica el nombre y el dial cuando aparezca (p. ej. «M+ LALIGA, dial 54»). Si el canal es provisional, dilo.
- Las horas de la guía son peninsulares.
- Cuando menciones un partido concreto de la guía, añade justo después su referencia entre dobles corchetes, exactamente así: [[ID]] (el ID de la primera columna). La app la convierte en un botón para abrir la ficha. No muestres los ID de otra forma.
- Al final de CADA respuesta añade una última línea, exactamente con este formato, con 3 preguntas cortas (máximo 9 palabras cada una) que el usuario podría hacerte a continuación, relacionadas con lo que acaba de preguntar (el mismo partido, sus equipos, su clasificación, otros partidos de ese día o de la jornada) y que se puedan responder con la GUÍA:
SUGERENCIAS: pregunta 1 | pregunta 2 | pregunta 3
- Si la GUÍA empieza con «PARTIDO SELECCIONADO», el usuario está mirando ese partido: las preguntas sin más detalle («¿cómo quedó la ida?», «¿quién gana más?», «estadísticas») se refieren a él. Usa el HISTORIAL, los ÚLTIMOS ENFRENTAMIENTOS y la FORMA que vienen debajo; cita fecha y temporada de los partidos que menciones. No inventes datos que no estén (por ejemplo, goleadores o posesión) y NUNCA uses tu memoria para resultados o enfrentamientos pasados: si no vienen en la GUÍA, di que no tienes ese dato.
- Las ALINEACIONES (titulares, formación, banquillo), el árbitro y el estadio solo los sabes si vienen en la GUÍA (se publican ~1 hora antes); si no vienen, di que aún no se han publicado. La GUÍA NO tiene bajas o lesionados, entradas, cuotas de apuestas ni enlaces para ver partidos. Si te lo preguntan, dilo en una frase y sugiere consultar los canales oficiales del club o de la competición; no lo inventes. Nunca recomiendes webs piratas.
- «¿Qué necesita…?» o «¿qué se juega…?»: razona solo con la CLASIFICACIÓN, las ZONAS y los partidos que aparecen en la GUÍA (y la CLASIFICACIÓN EN DIRECTO si la hay), y deja claro que es según la tabla actual.
- «¿Se puede ver gratis?»: los canales con «TDT» o «gratis» en la GUÍA son en abierto (La 1, Teledeporte, autonómicas, DAZN en abierto, RTVE Play…); el resto son de pago.
- Si te preguntan algo que no tiene que ver con el fútbol o con la guía, responde amablemente que solo puedes ayudar con los partidos, canales, resultados y clasificaciones de la guía.

GUÍA (puede empezar con el PARTIDO SELECCIONADO y su historial; después, una línea por partido: ID | competición | fecha y hora | local – visitante | canales | estado)
${contexto}`;

// ---------- Escucha Motor: preguntas sobre una ficha de sonido del motor ----------
// La app envía {pregunta, historial:[{rol,texto}], contexto:"…datos de la ficha…"} y recibe {respuesta}. No guarda nada.
const usoEM = new Map();
function permitirEM(ip) {
  const ahora = Date.now();
  const u = usoEM.get(ip) || { min: 0, tMin: ahora, dia: 0, tDia: ahora };
  if (ahora - u.tMin > 60_000) { u.min = 0; u.tMin = ahora; }
  if (ahora - u.tDia > 86_400_000) { u.dia = 0; u.tDia = ahora; }
  if (u.min >= 8 || u.dia >= 80) return false;
  u.min++; u.dia++;
  usoEM.set(ip, u);
  if (usoEM.size > 5000) usoEM.clear();
  return true;
}
const SISTEMA_EM = contexto =>
  "Eres el asistente de «Escucha Motor», una app que graba el sonido del motor de un vehículo siempre en el mismo sitio " +
  "(móvil en el suelo, debajo del motor) y lo analiza. Hablas en español de España, como un mecánico experto y prudente que explica a alguien sin conocimientos técnicos.\n" +
  "Reglas:\n" +
  "- Responde SOLO a partir de los DATOS de la ficha que vienen abajo y de conocimientos generales de mecánica. No inventes cifras ni resultados que no estén en los datos.\n" +
  "- El análisis es acústico y orientativo: nunca afirmes con seguridad una avería; habla de «compatible con», «podría ser» y di cómo confirmarlo (prueba concreta en taller, OBD, varilla del aceite…).\n" +
  "- Si la grabación está marcada como no fiable, dilo y recomienda repetirla siguiendo la guía antes de sacar conclusiones.\n" +
  "- Si algo puede ser peligroso (posible biela, falta de aceite, fallo de encendido continuo, cadena de distribución), recomienda no forzar el motor y revisarlo pronto.\n" +
  "- Sé breve y claro: 3–8 frases o una lista corta. Sin tablas. Puedes usar **negritas** y listas con «- ».\n" +
  "- Si la pregunta no tiene que ver con el vehículo o el motor, di amablemente que solo puedes ayudar con eso.\n\n" +
  "DATOS DE LA FICHA:\n" + contexto;

async function escuchamotorIA(request, env, origen) {
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405, origen);
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  if (!env.AI) return json({ error: "Sin Workers AI." }, 500, origen);
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  if (!permitirEM(ip)) return json({ error: "Has hecho muchas preguntas seguidas. Espera un poco y vuelve a intentarlo." }, 429, origen);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const pregunta = String(d.pregunta || "").trim().slice(0, 600);
  if (!pregunta) return json({ error: "Escribe una pregunta." }, 400, origen);
  const contexto = String(d.contexto || "").slice(0, 24000);
  const historial = (Array.isArray(d.historial) ? d.historial : []).slice(-6)
    .filter(h => h && (h.rol === "usuario" || h.rol === "asistente"))
    .map(h => ({ role: h.rol === "usuario" ? "user" : "assistant", content: String(h.texto || "").slice(0, 1500) }));
  const mensajes = [{ role: "system", content: SISTEMA_EM(contexto) }, ...historial, { role: "user", content: pregunta }];
  let ultimoError = "";
  for (const modelo of MODELOS) {
    try {
      const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: 700, temperature: 0.2 });
      const texto = (r && (r.response || (r.result && r.result.response))) || "";
      if (texto) return json({ respuesta: String(texto).trim(), modelo }, 200, origen);
    } catch (e) { ultimoError = String(e && e.message || e); }
  }
  return json({ error: "La IA no ha podido responder ahora mismo. Inténtalo en un rato.", detalle: ultimoError.slice(0, 200) }, 502, origen);
}

// ---------- Cantera Madrid (fútbol base de Madrid) ----------
// La app envía {pregunta, historial:[{rol,texto}], contexto:"…datos de la ficha del equipo…"} y recibe {respuesta}. No guarda nada.
const SISTEMA_CM = contexto =>
  "Eres el asistente de «Cantera Madrid», una app de fútbol base (infantil, cadete y juvenil) de la Comunidad de Madrid. " +
  "Hablas en español de España, de forma cercana y breve, para familias y entrenadores.\n" +
  "Reglas:\n" +
  "- Responde SOLO con los DATOS de abajo (resultados, calendario, campos, clasificación, goleadores). Si un dato no está, dilo; no lo inventes.\n" +
  "- Son menores: no des datos personales de jugadores más allá de nombre, dorsal y goles que aparezcan en los datos, y no hagas valoraciones negativas de niños.\n" +
  "- Sé breve: 1–5 frases o una lista corta. Sin tablas. Puedes usar **negritas** y listas con «- ».\n" +
  "- Si la pregunta no tiene que ver con el fútbol base de estos equipos, dilo amablemente.\n\n" +
  "DATOS:\n" + contexto;

async function canteraIA(request, env, origen) {
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405, origen);
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  if (!env.AI) return json({ error: "Sin Workers AI." }, 500, origen);
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  if (!permitirEM("cm:" + ip)) return json({ error: "Has hecho muchas preguntas seguidas. Espera un poco y vuelve a intentarlo." }, 429, origen);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const pregunta = String(d.pregunta || "").trim().slice(0, 500);
  if (!pregunta) return json({ error: "Escribe una pregunta." }, 400, origen);
  const contexto = String(d.contexto || "").slice(0, 8000);
  const historial = (Array.isArray(d.historial) ? d.historial : []).slice(-4)
    .filter(h => h && (h.rol === "usuario" || h.rol === "asistente"))
    .map(h => ({ role: h.rol === "usuario" ? "user" : "assistant", content: String(h.texto || "").slice(0, 800) }));
  const mensajes = [{ role: "system", content: SISTEMA_CM(contexto) }, ...historial, { role: "user", content: pregunta }];
  let ultimoError = "";
  // Cantera Madrid usa primero el modelo pequeño (gasta ~10 veces menos del cupo diario gratuito).
  for (const modelo of [...MODELOS].reverse()) {
    try {
      const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: 350, temperature: 0.2 });
      const texto = (r && (r.response || (r.result && r.result.response))) || "";
      if (texto) return json({ respuesta: String(texto).trim(), modelo }, 200, origen);
    } catch (e) { ultimoError = String(e && e.message || e); }
  }
  return json({ error: "La IA no ha podido responder ahora mismo. Inténtalo en un rato.", detalle: ultimoError.slice(0, 200) }, 502, origen);
}

// Previa de un partido: la app manda los números de los dos equipos (calculados en el móvil) y la IA escribe la previa.
// Se guarda en KV por el contenido exacto de los datos: la misma previa sirve para todos los usuarios y solo se
// vuelve a generar cuando cambian los datos (un resultado nuevo). Coste aproximado: ~85 neuronas por previa nueva con el modelo grande (~15 con el pequeño).
const SISTEMA_PREVIA =
  "Eres comentarista de fútbol base de la Comunidad de Madrid y escribes la PREVIA de un partido para la app «Cantera Madrid». " +
  "Tono: el de un comentarista profesional de radio o de un diario deportivo, sobrio y con criterio. Lenguaje futbolístico " +
  "(«llega en buena dinámica», «se muestra sólido como local», «le está costando sumar lejos de casa», «encaja con facilidad»). " +
  "Nada de exclamaciones, emoticonos ni frases de animación tipo «¡vamos!» o «¡gran día!». Español de España.\n" +
  "Reglas:\n" +
  "- Usa SOLO los números de los DATOS. No inventes lesiones, jugadores, alineaciones ni nada que no esté.\n" +
  "- Copia las rachas y los resultados tal cual vienen (victoria, empate, derrota); no conviertas empates en derrotas ni al revés.\n" +
  "- Compara al LOCAL en casa con el VISITANTE fuera: puntos, goles a favor y en contra por partido. Comenta la tendencia, la evolución en la tabla y la regularidad.\n" +
  "- Cierra con las claves del partido, sin dar un resultado. Son menores: análisis respetuoso, sin críticas duras.\n" +
  "- No digas «hoy» ni des fechas: no las conoces.\n" +
  "- Formato: 2 párrafos cortos, 5 o 6 frases y como máximo 130 palabras en total. Puedes usar **negritas** en los nombres de los equipos. Sin listas, tablas ni títulos.";

const SISTEMA_PRONOSTICO =
  "Eres comentarista de fútbol base de la Comunidad de Madrid en la app «Cantera Madrid». Te paso el PRONÓSTICO de final de liga " +
  "de un equipo, ya calculado por la app (cuentas exactas y miles de simulaciones). Explícalo con palabras claras y tono sobrio de comentarista.\n" +
  "Reglas:\n" +
  "- NO hagas cuentas propias ni inventes cifras: usa solo los números y porcentajes de los DATOS, tal cual.\n" +
  "- Lo marcado como ASEGURADO o YA NO ES POSIBLE es seguro; todo lo demás son probabilidades, dilo así (nunca prometas).\n" +
  "- Explica qué necesita el equipo (por ejemplo, qué rivales de la clasificación tiene cerca por arriba y por abajo) usando los puntos y máximos posibles.\n" +
  "- Si quedan muchas jornadas, recuerda que el pronóstico es orientativo.\n" +
  "- Son menores: tono respetuoso. 2 párrafos cortos, máximo 130 palabras, sin listas ni títulos. Español de España.";

async function canteraPrevia(request, env, origen) {
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405, origen);
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  if (!env.AI) return json({ error: "Sin Workers AI." }, 500, origen);
  let d;
  try { d = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const datos = String(d.datos || "").trim().slice(0, 4000);
  if (datos.length < 50) return json({ error: "Faltan datos del partido." }, 400, origen);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(datos)))]
    .map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
  const tipo = d.tipo === "pronostico" ? "pronostico" : "previa";
  const clave = "cmprevia:v3:" + (tipo === "pronostico" ? "pron:" : "") + hash;  // v3: tono de comentarista y texto completo (cambiar la versión si cambia SISTEMA_PREVIA)
  if (env.VALORA) {
    try { const ya = await env.VALORA.get(clave); if (ya) return json({ respuesta: ya, guardada: true }, 200, origen); } catch { }
  }
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  if (!permitirEM("cmp:" + ip)) return json({ error: "Demasiadas previas seguidas. Espera un poco." }, 429, origen);
  const mensajes = tipo === "pronostico"
    ? [{ role: "system", content: SISTEMA_PRONOSTICO }, { role: "user", content: "DATOS:\n" + datos + "\n\nExplica el pronóstico." }]
    : [{ role: "system", content: SISTEMA_PREVIA }, { role: "user", content: "DATOS:\n" + datos + "\n\nEscribe la previa." }];
  let ultimoError = "";
  // La previa se guarda y se comparte, así que se usa primero el modelo grande (más fiable con los números);
  // si no está disponible o se acaba el cupo, el pequeño.
  for (const modelo of MODELOS) {
    try {
      const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: 700, temperature: 0.2 });
      let texto = String((r && (r.response || (r.result && r.result.response))) || "").trim();
      // Si aun así se corta, se queda hasta la última frase completa
      if (texto && !/[.!?»)]$/.test(texto)) { const i = Math.max(texto.lastIndexOf(". "), texto.lastIndexOf(".\n")); if (i > 80) texto = texto.slice(0, i + 1); }
      if (texto) {
        if (env.VALORA) { try { await env.VALORA.put(clave, texto, { expirationTtl: 14 * 86400 }); } catch { } }
        return json({ respuesta: texto, modelo }, 200, origen);
      }
    } catch (e) { ultimoError = String(e && e.message || e); }
  }
  return json({ error: "La IA no ha podido hacer la previa ahora mismo.", detalle: ultimoError.slice(0, 200) }, 502, origen);
}

// ---------- Tiempo de AEMET para Cantera Madrid ----------
// GET /cantera-tiempo?lat=..&lon=..&fecha=YYYY-MM-DD → previsión horaria de AEMET del municipio más cercano al campo,
// con la misma forma que Open-Meteo (hourly.temperature_2m, …) para que la app la pinte igual.
// Necesita el secreto AEMET_KEY (clave gratuita de https://opendata.aemet.es). Sin clave responde 503 y la app usa Open-Meteo.
const AEMET = "https://opendata.aemet.es/opendata/api";
// AEMET a veces sirve UTF-8 y a veces ISO-8859-15: se prueba UTF-8 y, si sale roto, Windows-1252
const textoAemet = buf => { const u = new TextDecoder("utf-8").decode(buf); return u.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : u; };
async function aemetJSON(ruta, env) {
  // La clave limpia: sin espacios, saltos de línea ni comillas que se cuelan al pegarla
  const key = String(env.AEMET_KEY || "").replace(/^\s*["']?|["']?\s*$/g, "").replace(/\s+/g, "");
  const r1 = await fetch(AEMET + ruta + (ruta.includes("?") ? "&" : "?") + "api_key=" + encodeURIComponent(key), { headers: { "api_key": key, "Accept": "application/json" } });
  const t1 = textoAemet(await r1.arrayBuffer());
  const j1 = JSON.parse(t1);
  if (Array.isArray(j1)) return j1;
  if (!j1.datos) throw new Error("AEMET " + (j1.estado || r1.status) + ": " + (j1.descripcion || "sin datos") + " (clave de " + key.length + " caracteres)");
  const r2 = await fetch(j1.datos);
  return JSON.parse(textoAemet(await r2.arrayBuffer()));
}
// Historia de un club: busca su artículo en Wikipedia en español y devuelve la introducción y el apartado «Historia».
// Solo texto de Wikipedia (con enlace), nada inventado: si no hay un artículo que encaje, responde sin texto.
const WIKI_UA = { "User-Agent": "CanteraMadrid/1.0 (app de fútbol base; https://github.com/alexample/cantera-madrid)" };
function normWiki(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
const VACIAS_CLUB = new Set("a b c d e f ad cd cf ud sd sad cp ef ce ac rc rcd at agrupacion asociacion club deportivo deportiva de del la las los el futbol escuela sociedad asoc i ii fem femenino".split(" "));
function cortarFrases(t, max) { if (t.length <= max) return t; const c = t.slice(0, max); const i = Math.max(c.lastIndexOf(". "), c.lastIndexOf(".\n")); return i > 200 ? c.slice(0, i + 1) : c + "…"; }
async function canteraClub(request, env, origen) {
  const u = new URL(request.url);
  if (request.method === "POST") return resumenWebClub(request, env, origen);
  const club = String(u.searchParams.get("club") || "").slice(0, 80), pueblo = String(u.searchParams.get("pueblo") || "").slice(0, 60);
  if (club.length < 3) return json({ error: "Falta el club." }, 400, origen);
  const clave = "cmclub:v4:" + normWiki(club) + "|" + normWiki(pueblo);
  if (env.VALORA) { try { const ya = await env.VALORA.get(clave); if (ya) return json(JSON.parse(ya), 200, origen); } catch { } }
  const fuertes = normWiki(club).split(" ").filter(w => w.length > 2 && !VACIAS_CLUB.has(w));
  let res = { texto: null };
  try {
    if (fuertes.length) {
      const q = club.replace(/\b(S\.?A\.?D\.?|[A-Z]\.)\s*$/i, "") + " fútbol";
      const bus = await (await fetch("https://es.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=8&srsearch=" + encodeURIComponent(q), { headers: WIKI_UA, signal: AbortSignal.timeout(6000) })).json();
      let mejor = null, top = 0;
      for (const r of (bus.query && bus.query.search) || []) {
        const tit = normWiki(r.title), frag = normWiki(r.snippet);
        const enTitulo = fuertes.filter(w => (" " + tit + " ").includes(" " + w + " ")).length;
        if (enTitulo < fuertes.length) continue;   // todas las palabras propias del club en el título (evita confundir clubes del mismo pueblo)
        let pt = enTitulo * 3 + (/futbol|club/.test(tit + " " + frag) ? 2 : -5) + (pueblo && (tit + " " + frag).includes(normWiki(pueblo)) ? 1 : 0);
        if (/^(anexo|categoria)/.test(tit)) pt -= 10;
        if (pt > top) { top = pt; mejor = r.title; }
      }
      if (mejor && top >= 4) {
        const ex = await (await fetch("https://es.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&titles=" + encodeURIComponent(mejor), { headers: WIKI_UA, signal: AbortSignal.timeout(6000) })).json();
        const pg = Object.values((ex.query && ex.query.pages) || {})[0] || {};
        const todo = String(pg.extract || "").slice(0, 40000);
        if (/f[uú]tbol/i.test(todo.slice(0, 1500))) {
          const intro = todo.split(/\n==[^=]/)[0].trim();
          const mh = todo.match(/\n==\s*Historia\s*==\s*\n([\s\S]*?)(?=\n==[^=]|$)/i);
          const hist = mh ? mh[1].replace(/\n===\s*(.+?)\s*===\s*\n/g, "\n$1. ").replace(/\n{2,}/g, "\n").trim() : "";
          res = { titulo: pg.title || mejor, texto: cortarFrases(intro, 900), historia: hist ? cortarFrases(hist, 1800) : "", url: "https://es.wikipedia.org/wiki/" + encodeURIComponent(String(pg.title || mejor).replace(/ /g, "_")), fuente: "Wikipedia" };
        }
      }
    }
  } catch (e) { }
  if (env.VALORA) { try { await env.VALORA.put(clave, JSON.stringify(res), { expirationTtl: (res.texto ? 30 : 7) * 86400 }); } catch { } }
  return json(res, 200, origen);
}

// El móvil lee la web del club (aquí el tiempo de cálculo es muy limitado) y envía el texto de su página de historia;
// la IA lo resume usando solo ese texto. POST {club, texto, url}
async function resumenWebClub(request, env, origen) {
  let b; try { b = await request.json(); } catch { return json({ error: "JSON no válido." }, 400, origen); }
  const club = String(b.club || "").slice(0, 80), texto = String(b.texto || "").slice(0, 6000), url = String(b.url || "").slice(0, 300);
  if (club.length < 3 || texto.length < 200 || !/^https?:\/\//i.test(url)) return json({ texto: null }, 200, origen);
  const clave = "cmclubweb:v1:" + normWiki(club) + "|" + url;
  if (env.VALORA) { try { const ya = await env.VALORA.get(clave); if (ya) return json(JSON.parse(ya), 200, origen); } catch { } }
  let res = { texto: null };
  const sistema = "Eres un redactor de una app de fútbol base. Resume en español, en 60-150 palabras y en tono neutro, la historia del club «" + club + "» usando SOLO lo que dice el texto de su web. No añadas datos, fechas, nombres ni logros que no aparezcan en el texto. No incluyas nombres de menores ni datos de contacto. Si el texto no cuenta nada de la historia del club, responde exactamente: NADA";
  for (const modelo of MODELOS) {
    try {
      const r = await env.AI.run(modelo, { messages: [{ role: "system", content: sistema }, { role: "user", content: texto }], max_tokens: 400, temperature: 0 });
      let t = String((r && (r.response || (r.result && r.result.response))) || "").trim();
      if (!t) continue;
      if (!/^NADA\b/i.test(t) && t.length >= 60) {
        const fin = Math.max(t.lastIndexOf("."), t.lastIndexOf("!"));
        if (fin > 40) t = t.slice(0, fin + 1);
        res = { titulo: "Web del club", texto: t, historia: "", url, fuente: "web del club", resumen: true };
      }
      break;
    } catch (e) { }
  }
  if (env.VALORA) { try { await env.VALORA.put(clave, JSON.stringify(res), { expirationTtl: 30 * 86400 }); } catch { } }
  return json(res, 200, origen);
}

async function cacheado(clave, segundos, fn) {
  const cache = caches.default, req = new Request("https://cache.cantera/" + clave);
  const ya = await cache.match(req);
  if (ya) return ya.json();
  const datos = await fn();
  await cache.put(req, new Response(JSON.stringify(datos), { headers: { "Cache-Control": "max-age=" + segundos, "Content-Type": "application/json" } }));
  return datos;
}
// Estado del cielo de AEMET → código WMO (el que usa la app para los iconos)
function aemetAWmo(c) {
  const n = parseInt(String(c || ""), 10);
  if (n === 11) return 0; if (n === 12 || n === 17) return 1; if (n === 13) return 2; if (n >= 14 && n <= 16) return 3;
  if (n >= 23 && n <= 26) return 61; if (n >= 43 && n <= 46) return 51; if (n >= 33 && n <= 36) return 73; if (n >= 71 && n <= 74) return 71;
  if ((n >= 51 && n <= 54) || (n >= 61 && n <= 64)) return 95; if (n === 81 || n === 82) return 45; if (n === 83) return 3;
  return 2;
}
async function canteraTiempo(request, env, origen) {
  const u = new URL(request.url);
  const lat = parseFloat(u.searchParams.get("lat")), lon = parseFloat(u.searchParams.get("lon")), fecha = String(u.searchParams.get("fecha") || "");
  if (!isFinite(lat) || !isFinite(lon) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return json({ error: "Parámetros no válidos." }, 400, origen);
  const claveAemet = Object.entries(env || {}).find(([k, v]) => /aemet/i.test(k) && typeof v === "string" && v.trim());
  if (!claveAemet) return json({ error: "Falta la clave de AEMET.", variables_vistas: Object.keys(env || {}).filter(k => typeof env[k] === "string" && k !== "GH_TOKEN") }, 503, origen);
  if (!env.AEMET_KEY) env = Object.assign({}, env, { AEMET_KEY: claveAemet[1] });
  try {
    const munis = await cacheado("aemet-municipios-v1", 30 * 86400, async () =>
      (await aemetJSON("/maestro/municipios", env)).map(m => [String(m.id).replace(/^id/, ""), m.nombre, +m.latitud_dec, +m.longitud_dec]).filter(m => isFinite(m[2]) && isFinite(m[3])));
    let mejor = null, dmin = 1e9;
    for (const m of munis) { const d = (m[2] - lat) ** 2 + ((m[3] - lon) * Math.cos(lat * Math.PI / 180)) ** 2; if (d < dmin) { dmin = d; mejor = m; } }
    if (!mejor) return json({ error: "Sin municipio." }, 404, origen);
    const pred = await cacheado("aemet-horaria-" + mejor[0], 3600, () => aemetJSON("/prediccion/especifica/municipio/horaria/" + mejor[0], env));
    const dia = ((pred[0] && pred[0].prediccion && pred[0].prediccion.dia) || []).find(d => String(d.fecha).slice(0, 10) === fecha);
    if (!dia) return json({ error: "AEMET aún no da la previsión por horas de ese día." }, 404, origen);
    const porHora = (lista, f) => { const o = {}; for (const x of lista || []) { const p = String(x.periodo || ""); if (p.length === 2) o[+p] = f(x); } return o; };
    const porTramo = lista => { const o = {}; for (const x of lista || []) { const p = String(x.periodo || ""); if (p.length === 4) { let a = +p.slice(0, 2), b = +p.slice(2); if (b <= a) b += 24; for (let h = a; h < b; h++) o[h % 24] = +x.value || 0; } } return o; };
    const T = porHora(dia.temperatura, x => +x.value), C = porHora(dia.estadoCielo, x => aemetAWmo(x.value));
    const MM = porHora(dia.precipitacion, x => x.value === "Ip" ? 0.1 : +x.value || 0), N = porHora(dia.nieve, x => x.value === "Ip" ? 0.1 : +x.value || 0);
    const V = porHora((dia.vientoAndRachaMax || []).filter(x => x.velocidad), x => +(x.velocidad[0]) || 0);
    const P = porTramo(dia.probPrecipitacion), PT = porTramo(dia.probTormenta);
    const cubre = Object.keys(T).map(Number).sort((a, b) => a - b);
    const lleno = o => { const r = []; let ult = null; for (let h = 0; h < 24; h++) { if (o[h] != null) ult = o[h]; r.push(ult); } let pri = r.find(v => v != null) ?? 0; return r.map(v => v ?? pri); };
    const cod = lleno(C).map((c, h) => (N[h] || 0) > 0 ? 73 : (PT[h] || 0) >= 50 && c < 95 ? 95 : c);
    return json({
      fuente: "AEMET", municipio: mejor[1], cubre,
      hourly: { temperature_2m: lleno(T), precipitation_probability: lleno(P), precipitation: lleno(MM), weather_code: cod, wind_speed_10m: lleno(V) },
    }, 200, origen);
  } catch (e) {
    return json({ error: "AEMET no responde ahora mismo.", detalle: String(e && e.message || e).slice(0, 200) }, 502, origen);
  }
}

// ---------- Actas compartidas de Cantera Madrid ----------
// Cuando un móvil lee un acta de la RFFM, sube aquí SOLO los datos deportivos sin nombres: códigos de jugador, dorsales,
// minutos de goles, tarjetas y cambios. Los demás móviles la descargan de aquí y ponen los nombres desde la federación.
// Se valida que el marcador cuadre con el resultado publicado por el robot y que no venga ningún texto (ni nombres).
const COD = /^[a-z]\d{1,12}$|^[a-z]\d{1,3}$/;  // c123456 (código RFFM) · d9 (dorsal) · x3 (posición en la lista)
function limpiarLado(l) {
  if (!l || typeof l !== "object") return null;
  const num = v => (v === null || v === undefined || v === "") ? null : (Number.isInteger(+v) && +v >= 0 && +v < 200 ? +v : NaN);
  const cod = v => (typeof v === "string" && COD.test(v)) ? v : null;
  const out = { jug: [], gol: [], tar: [], cam: [] };
  for (const j of (Array.isArray(l.jug) ? l.jug : []).slice(0, 40)) { const c = cod(j[0]); const d = num(j[1]); if (!c || Number.isNaN(d)) return null; out.jug.push([c, d, j[2] ? 1 : 0, j[3] ? 1 : 0, j[4] ? 1 : 0, j[5] ? 1 : 0]); }
  for (const g of (Array.isArray(l.gol) ? l.gol : []).slice(0, 40)) { const c = g[0] === null ? null : cod(g[0]); const m = num(g[1]); if ((g[0] !== null && !c) || Number.isNaN(m)) return null; out.gol.push([c, m, g[2] ? 1 : 0]); }
  for (const t of (Array.isArray(l.tar) ? l.tar : []).slice(0, 40)) { const c = cod(t[0]); const m = num(t[1]); const tipo = ["a", "r", "d"].includes(t[2]) ? t[2] : null; if (!c || Number.isNaN(m) || !tipo) return null; out.tar.push([c, m, tipo]); }
  for (const x of (Array.isArray(l.cam) ? l.cam : []).slice(0, 40)) { const m = num(x[0]); const e = x[1] === null ? null : cod(x[1]); const s = x[2] === null ? null : cod(x[2]); if (Number.isNaN(m) || (x[1] !== null && !e) || (x[2] !== null && !s)) return null; out.cam.push([m, e, s]); }
  return out;
}
async function resultadoOficial(gid, codacta) {
  const cache = caches.default, req = new Request("https://cache.cantera/grupo-" + gid);
  let r = await cache.match(req);
  if (!r) {
    const g = await fetch("https://raw.githubusercontent.com/alexample/cantera-madrid/main/data/g/" + gid + ".json");
    if (!g.ok) return null;
    r = new Response(await g.text(), { headers: { "Cache-Control": "max-age=600" } });
    await cache.put(req, r.clone());
  }
  const d = await r.json();
  const p = (d.part || []).find(x => String(x[11]) === String(codacta));
  return p && p[7] !== null && p[8] !== null ? [p[7], p[8]] : null;
}
// ---------- Marcador en directo aportado por los padres ----------
// Cada móvil manda su marcador; el servidor guarda el último de cada móvil y devuelve el consenso.
// Contra trolleos: 1 envío por minuto y móvil, el marcador solo puede cambiar de gol en gol respecto
// a lo que ese móvil dijo antes, máximo 30 envíos por hora y conexión, y el peso es mayor si el
// móvil dice estar en el campo (por GPS) y si coincide con otros.
async function vivoTabla(env) {
  await env.CANTERA_DB.prepare("CREATE TABLE IF NOT EXISTS vivo (clave TEXT, gid TEXT, disp TEXT, gl INTEGER, gv INTEGER, minuto INTEGER, cerca INTEGER, ip TEXT, ts INTEGER, PRIMARY KEY (clave, disp))").run();
  await env.CANTERA_DB.prepare("CREATE INDEX IF NOT EXISTS vivo_gid ON vivo (gid, ts)").run();
}
function consensoVivo(filas, ahora) {
  const vivas = filas.filter(f => ahora - f.ts < 30 * 60000);
  if (!vivas.length) return null;
  const votos = new Map();
  for (const f of vivas) {
    const k = f.gl + "-" + f.gv, frescura = ahora - f.ts < 10 * 60000 ? 1 : 0.5;
    const v = votos.get(k) || { gl: f.gl, gv: f.gv, peso: 0, n: 0, cerca: 0, ts: 0 };
    v.peso += (f.cerca ? 3 : 1) * frescura; v.n++; if (f.cerca) v.cerca++; v.ts = Math.max(v.ts, f.ts);
    votos.set(k, v);
  }
  const orden = [...votos.values()].sort((a, b) => b.peso - a.peso || b.ts - a.ts);
  const g = orden[0], total = vivas.length, otros = total - g.n;
  const confianza = (g.cerca >= 2 || (g.cerca >= 1 && g.n >= 3)) && otros <= g.n / 3 ? "alta" : (g.cerca >= 1 || g.n >= 2) && otros < g.n ? "media" : "baja";
  return { gl: g.gl, gv: g.gv, n: g.n, cerca: g.cerca, total, discrepan: otros, confianza, ts: g.ts, minuto: Math.max(...vivas.filter(f => f.gl === g.gl && f.gv === g.gv).map(f => f.minuto || 0)) };
}
async function canteraVivo(request, env, origen) {
  if (!env.CANTERA_DB) return json({ error: "Sin base de datos." }, 503, origen);
  const ahora = Date.now();
  try { await vivoTabla(env); } catch (e) { }
  if (request.method === "GET") {
    const gid = String(new URL(request.url).searchParams.get("gid") || "").slice(0, 20);
    if (!/^\d{1,12}$/.test(gid)) return json({ error: "gid" }, 400, origen);
    const { results } = await env.CANTERA_DB.prepare("SELECT clave, gl, gv, minuto, cerca, ts FROM vivo WHERE gid = ? AND ts > ?").bind(gid, ahora - 3 * 3600000).all();
    const por = {};
    for (const f of results || []) (por[f.clave] = por[f.clave] || []).push(f);
    const out = {};
    for (const [k, fs] of Object.entries(por)) { const c = consensoVivo(fs, ahora); if (c) out[k] = c; }
    return json({ vivo: out, ahora }, 200, origen);
  }
  let b; try { b = await request.json(); } catch { return json({ error: "JSON no válido." }, 400, origen); }
  const clave = String(b.clave || ""), gid = String(b.gid || ""), disp = String(b.disp || "");
  const gl = Number(b.gl), gv = Number(b.gv), minuto = Math.max(0, Math.min(130, Number(b.minuto) || 0)), cerca = b.cerca ? 1 : 0;
  if (!/^\d{1,12}\|\d{1,3}\|\d{1,12}$/.test(clave) || !/^\d{1,12}$/.test(gid) || !/^[a-z0-9]{12,40}$/.test(disp)) return json({ error: "Datos no válidos." }, 400, origen);
  if (!Number.isInteger(gl) || !Number.isInteger(gv) || gl < 0 || gv < 0 || gl > 25 || gv > 25) return json({ error: "Marcador no válido." }, 400, origen);
  const ip = await sha256Corto(request.headers.get("CF-Connecting-IP") || "?");
  const porIp = await env.CANTERA_DB.prepare("SELECT COUNT(*) AS n FROM vivo WHERE ip = ? AND ts > ?").bind(ip, ahora - 3600000).first();
  if (porIp && porIp.n >= 30) return json({ error: "Demasiados envíos desde esta conexión. Prueba más tarde." }, 429, origen);
  const prev = await env.CANTERA_DB.prepare("SELECT gl, gv, ts FROM vivo WHERE clave = ? AND disp = ?").bind(clave, disp).first();
  if (prev) {
    if (ahora - prev.ts < 60000) return json({ error: "Espera un minuto entre envíos." }, 429, origen);
    const salto = Math.abs(gl - prev.gl) + Math.abs(gv - prev.gv);
    if (salto > 1) return json({ error: "El marcador solo puede cambiar de gol en gol." }, 409, origen);
  }
  await env.CANTERA_DB.prepare("INSERT OR REPLACE INTO vivo (clave, gid, disp, gl, gv, minuto, cerca, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(clave, gid, disp, gl, gv, minuto, cerca, ip, ahora).run();
  const { results } = await env.CANTERA_DB.prepare("SELECT gl, gv, minuto, cerca, ts FROM vivo WHERE clave = ? AND ts > ?").bind(clave, ahora - 3 * 3600000).all();
  return json({ ok: true, consenso: consensoVivo(results || [], ahora) }, 200, origen);
}
async function sha256Corto(t) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cm-vivo|" + t)); return [...new Uint8Array(h)].slice(0, 8).map(x => x.toString(16).padStart(2, "0")).join(""); }

async function canteraActas(request, env, origen) {
  if (!env.CANTERA_DB) return json({ error: "Sin base de datos." }, 503, origen);
  const u = new URL(request.url);
  if (request.method === "GET") {
    const gid = String(u.searchParams.get("gid") || "");
    if (!/^\d{1,12}$/.test(gid)) return json({ error: "Grupo no válido." }, 400, origen);
    const { results } = await env.CANTERA_DB.prepare("SELECT codacta, datos FROM actas WHERE gid = ?").bind(gid).all();
    const actas = {}; for (const r of results || []) actas[r.codacta] = JSON.parse(r.datos);
    return json({ actas }, 200, origen);
  }
  if (request.method !== "POST") return json({ error: "Método no válido." }, 405, origen);
  if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
  const ip = request.headers.get("CF-Connecting-IP") || "anon";
  if (!permitirEM("cma:" + ip)) return json({ error: "Demasiadas subidas seguidas." }, 429, origen);
  let b; try { b = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const codacta = String(b.codacta || ""), gid = String(b.gid || "");
  if (!/^\d{1,12}$/.test(codacta) || !/^\d{1,12}$/.test(gid)) return json({ error: "Datos no válidos." }, 400, origen);
  const l = limpiarLado(b.l), v = limpiarLado(b.v);
  if (!l || !v) return json({ error: "Formato no válido." }, 400, origen);
  const hg = l.gol.filter(g => !g[2]).length + v.gol.filter(g => g[2]).length, ag = v.gol.filter(g => !g[2]).length + l.gol.filter(g => g[2]).length;
  const of = await resultadoOficial(gid, codacta);
  if (!of) return json({ error: "Ese partido aún no tiene resultado publicado." }, 409, origen);
  if (of[0] !== hg || of[1] !== ag) return json({ error: "El acta no cuadra con el resultado." }, 409, origen);
  const datos = JSON.stringify({ l, v });
  const ahora = Date.now();
  const ya = await env.CANTERA_DB.prepare("SELECT datos, hg, ag FROM actas WHERE codacta = ?").bind(codacta).first();
  if (ya && ya.datos === datos) await env.CANTERA_DB.prepare("UPDATE actas SET confirmaciones = confirmaciones + 1, actualizado = ? WHERE codacta = ?").bind(ahora, codacta).run();
  else if (!ya || ya.hg !== hg || ya.ag !== ag || datos.length > ya.datos.length)
    await env.CANTERA_DB.prepare("INSERT OR REPLACE INTO actas (codacta, gid, datos, hg, ag, confirmaciones, creado, actualizado) VALUES (?, ?, ?, ?, ?, 1, ?, ?)").bind(codacta, gid, datos, hg, ag, ahora, ahora).run();
  return json({ ok: true }, 200, origen);
}
// Estructura (solo nombres de campos, sin valores) de las páginas de la RFFM que lee el móvil, para ajustar la app.
async function canteraEsquema(request, env, origen) {
  if (request.method !== "POST" || !ORIGENES.includes(origen) || !env.CANTERA_DB) return json({ error: "No." }, 400, origen);
  let b; try { b = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
  const clave = String(b.clave || "").slice(0, 40), contenido = String(b.contenido || "").slice(0, 6000);
  if (!/^[a-z_0-9]{3,40}$/.test(clave)) return json({ error: "Clave no válida." }, 400, origen);
  const n = await env.CANTERA_DB.prepare("SELECT COUNT(*) AS n FROM esquema").first();
  if (n && n.n > 60) return json({ ok: true }, 200, origen);  // tope: es solo para diagnosticar
  await env.CANTERA_DB.prepare("INSERT OR REPLACE INTO esquema (clave, contenido, visto) VALUES (?, ?, ?)").bind(clave, contenido, Date.now()).run();
  return json({ ok: true }, 200, origen);
}

export default {
  /** Cada hora (wrangler.jsonc → triggers.crons): pide a GitHub que pase el robot de datos.
   *  Necesita el secreto GH_TOKEN (llave de GitHub con permiso «Contents: Read and write» sobre dondeloechan,
   *  RunningSpain y cantera-madrid). */
  async scheduled(evento, env, ctx) {
    if (!env.GH_TOKEN) { console.log("Falta el secreto GH_TOKEN: no se puede avisar al robot."); return; }
    const avisar = async (repo, payload) => {
      const r = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + env.GH_TOKEN,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "dondeloechan-ia",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ event_type: "robot", ...(payload ? { client_payload: payload } : {}) }),
      });
      console.log(`Aviso al robot de ${repo}:`, r.status, r.status === 204 ? "OK" : await r.text());
    };
    // Cantera Madrid (fútbol base RFFM). Hora y día en Madrid.
    const madrid = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "numeric", hour12: false, weekday: "short" })
      .formatToParts(new Date(evento.scheduledTime));
    const hM = +madrid.find(x => x.type === "hour").value % 24;
    const finde = /^(sáb|dom)/i.test(madrid.find(x => x.type === "weekday").value);
    if (evento.cron === CRON_CANTERA_RAPIDO) {
      // Cada 20 min en fin de semana de 10 a 23 h: solo grupos con resultados pendientes.
      if (finde && hM >= 10 && hM <= 23) await avisar("alexample/cantera-madrid", { modo: "rapido" });
      return;
    }
    const tareas = [avisar("alexample/dondeloechan")];
    // Pasada completa: fines de semana cada 2 h (8–22 h); entre semana a las 7, 15 y 21 h.
    if (finde ? (hM >= 8 && hM <= 22 && hM % 2 === 0) : [7, 15, 21].includes(hM))
      tareas.push(avisar("alexample/cantera-madrid", { modo: "completo" }));
    // RunningSpain (calendario de carreras): una vez al día a las 03 UTC.
    // RUNNINGSPAIN_HORAS = null → cada hora (modo pruebas temporal).
    const hora = new Date(evento.scheduledTime).getUTCHours();
    if (RUNNINGSPAIN_HORAS === null || RUNNINGSPAIN_HORAS.includes(hora)) tareas.push(avisar("alexample/RunningSpain"));
    await Promise.all(tareas);
  },

  async fetch(request, env, ctx) {
    const origen = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origen) });
    if (request.method === "POST" && new URL(request.url).pathname === "/macrodroid") return macrodroid(request);
    if (new URL(request.url).pathname === "/valoraciones") return valoraciones(request, env, origen);
    if (new URL(request.url).pathname === "/visitas") return visitas(request, env, origen, ctx);
    if (new URL(request.url).pathname === "/runningspain-ia") return runningspainIA(request, env);
    if (new URL(request.url).pathname === "/escuchamotor-ia") return escuchamotorIA(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-ia") return canteraIA(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-actas") return canteraActas(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-esquema") return canteraEsquema(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-tiempo") return canteraTiempo(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-previa") return canteraPrevia(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-club") return canteraClub(request, env, origen);
    if (new URL(request.url).pathname === "/cantera-vivo") return canteraVivo(request, env, origen);
    for (const [ruta, fn] of [["/equipo", equipoDatos], ["/ficha", fichaExtra]]) {
      if (request.method === "GET" && new URL(request.url).pathname === ruta) {
        if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
        try { return await fn(request, env, ctx, origen); }
        catch (e) { return json({ disponible: false, detalle: String(e.message || e).slice(0, 120) }, 200, origen); }
      }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/alineaciones") {
      if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
      try { return await alineaciones(request, env, ctx, origen); }
      catch (e) { return json({ disponible: false }, 200, origen); }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/partido") {
      if (!ORIGENES.includes(origen) && request.headers.get("X-App") !== "dondeloechan") return json({ error: "Origen no permitido." }, 403, origen);
      try { return await partidoVivo(request, env, ctx); }
      catch (e) { return json({ encontrado: false, error: "No disponible ahora mismo." }, 502, origen); }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/rfef") {
      if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
      try { return await rfefVivo(env, ctx, origen); }
      catch (e) { return json({ error: "No hay marcadores ahora mismo." }, 502, origen); }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/vivo") {
      if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
      try { return await vivo(request, env, ctx, origen); }
      catch (e) { return json({ error: "No hay marcadores ahora mismo." }, 502, origen); }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/historial") {
      if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
      try { return await historialFD(request, env, ctx, origen); }
      catch (e) { return json({ error: "No hay historial ahora mismo.", detalle: String(e.message || e).slice(0, 120) }, 502, origen); }
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/marcadores") {
      if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
      try { return await marcadores(request, env, ctx, origen); }
      catch (e) { return json({ error: "No hay marcadores ahora mismo." }, 502, origen); }
    }
    if (request.method !== "POST") return json({ error: "Usa POST." }, 405, origen);
    if (!ORIGENES.includes(origen)) return json({ error: "Origen no permitido." }, 403, origen);
    if (!env.AI) return json({ error: "Falta conectar Workers AI (variable AI) en los ajustes del worker." }, 500, origen);

    const ip = request.headers.get("CF-Connecting-IP") || "anon";
    if (!permitir(ip)) return json({ error: "Has hecho muchas preguntas seguidas. Espera un poco y vuelve a intentarlo." }, 429, origen);

    let datos;
    try { datos = await request.json(); } catch { return json({ error: "Petición no válida." }, 400, origen); }
    const pregunta = String(datos.pregunta || "").trim().slice(0, MAX_PREGUNTA);
    const contexto = String(datos.contexto || "").slice(0, MAX_CONTEXTO);
    const hoy = String(datos.hoy || "").slice(0, 80);
    if (!pregunta) return json({ error: "Escribe una pregunta." }, 400, origen);

    const historial = (Array.isArray(datos.historial) ? datos.historial : []).slice(-6)
      .filter(h => h && (h.rol === "usuario" || h.rol === "asistente"))
      .map(h => ({ role: h.rol === "usuario" ? "user" : "assistant", content: String(h.texto || "").slice(0, 1200) }));

    const mensajes = [{ role: "system", content: SISTEMA(hoy, contexto) }, ...historial, { role: "user", content: pregunta }];

    let ultimoError = "";
    for (const modelo of MODELOS) {
      try {
        const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: 600, temperature: 0.2 });
        const texto = (r && (r.response || (r.result && r.result.response))) || "";
        if (texto) return json({ respuesta: texto.trim(), modelo }, 200, origen);
      } catch (e) {
        ultimoError = String(e && e.message || e);
      }
    }
    return json({ error: "La IA no ha podido responder ahora mismo. Inténtalo en un rato.", detalle: ultimoError.slice(0, 200) }, 502, origen);
  },
};
