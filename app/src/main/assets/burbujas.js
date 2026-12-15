/* ---------- Modo burbujas ----------
   Navegación 100 % por burbujas: una burbuja central y sus relacionadas en órbita. Las que tienen más niveles
   (competición, equipo, partido, jugador…) pasan al centro al tocarlas; las hojas abren un panel debajo.
   Convive con el diseño clásico: usa sus mismos datos (matches, CLAS, FAV, SIGUE…) y sus funciones
   (status, tiempo, eventosHTML, alinDe, datosH2H, iaAbrir…). Se activa en el menú › Diseño (localStorage «dle-modo»). */
(function(){
"use strict";
const LS_MODO="dle-modo",LS_SON="dle-bur-son",LS_TEMA="dle-bur-tema";
const activo=()=>{try{return localStorage.getItem(LS_MODO)==="burbujas"}catch(e){return false}};
const reducido=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
const WURL=()=>String(window.IA_URL||"").replace(/\/$/,"");
const ahora=()=>Date.now();
const LIGAS=[1,2,5,3,4,6];
const LIGA_CORTA={1:"Primera",2:"Segunda",5:"1ª RFEF",3:"Copa",4:"Champions",6:"Conference"};
const LIGA_BUR={...LIGA_CORTA,4:"Cham\u00ADpions",6:"Confe\u00ADrence"};
const LIGA_SUB={1:"LALIGA EA SPORTS",2:"LALIGA HYPERMOTION",5:"Primera Federación",3:"Copa del Rey",4:"UEFA Champions League",6:"UEFA Conference League"};
const DOMESTICAS=[1,2,5];
const IC={
  atras:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  inicio:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8.5"/></svg>',
  ajustes:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/></svg>',
  ia:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 10h6M9 14h4"/></svg>',
  lupa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  tv:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 2l3 4 3-4"/></svg>',
  reloj:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg>',
  tabla:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16M9 6v12"/></svg>',
  balon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8l3.3 2.4-1.3 3.9h-4l-1.3-3.9z"/></svg>',
  personas:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.6M17.5 14.2A5.5 5.5 0 0 1 20.5 19"/></svg>',
  historial:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4M12 8v4l2.5 2.5"/></svg>',
  barras:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 20V11M12 20V5M18 20v-6"/></svg>',
  sol:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  mapa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  tarjeta:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="4" width="10" height="16" rx="1.5"/></svg>',
  guante:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 21v-4l-2.5-4.5a1.5 1.5 0 0 1 2.6-1.5L8.5 13V5a1.5 1.5 0 0 1 3 0v5-6a1.5 1.5 0 0 1 3 0v6-4.5a1.5 1.5 0 0 1 3 0V16l-2 5"/></svg>',
  asist:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18c4 0 6-3 8-6s4-6 8-6"/><path d="M16 4l4 2-2 4"/></svg>',
  calendario:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  directo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>',
  estrella:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
  estrellaLlena:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
  campana:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9"/><path d="M10.3 20.5a2 2 0 0 0 3.4 0"/></svg>',
  alin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 12h17"/><circle cx="12" cy="12" r="2.5"/></svg>',
  forma:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l5-5 4 3 8-9"/></svg>',
  persona:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>'
};

/* ---------- Sonidos (Web Audio, sintetizados; se pueden quitar en Ajustes) ---------- */
let SON=true;try{SON=localStorage.getItem(LS_SON)!=="no"}catch(e){}
let ac=null;
function sonido(tipo){
  if(!SON)return;
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    if(ac.state==="suspended")ac.resume();
    const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();
    const P={toque:[620,700,.05,"sine"],abrir:[480,860,.12,"sine"],atras:[700,420,.11,"sine"],hoja:[760,760,.06,"triangle"],accion:[520,1040,.09,"triangle"]}[tipo]||[600,600,.05,"sine"];
    o.type=P[3];o.frequency.setValueAtTime(P[0],t);o.frequency.exponentialRampToValueAtTime(P[1],t+P[2]);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.06,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+P[2]+.06);
    o.connect(g).connect(ac.destination);o.start(t);o.stop(t+P[2]+.08);
  }catch(e){}
}

/* ---------- Datos auxiliares ---------- */
const CACHE={};
function pedir(url,ttl){
  const c=CACHE[url];if(c&&ahora()-c.t<ttl)return c.p;
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
  const p=fetch(url,{cache:"no-store",signal:ctl.signal}).then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>clearTimeout(tm));
  CACHE[url]={t:ahora(),p};p.then(d=>{if(!d)delete CACHE[url]});
  return p;
}
const lideres=()=>window.LIDERES_URL?pedir(window.LIDERES_URL+(window.LIDERES_URL.includes("?")?"&":"?")+"h="+Math.floor(ahora()/9e5),30*60e3):Promise.resolve(null);
const plantillaDe=(nombre,liga)=>WURL()?pedir(WURL()+"/equipo?"+new URLSearchParams({liga:liga||1,nombre}),60*60e3):Promise.resolve(null);
const fechaE=iso=>fechaMad(iso).replace(/-/g,"");
function fichaDe(m){
  if(!WURL()||![1,2,3,4,6].includes(m.liga))return Promise.resolve(null);
  const st=status(m,ahora());
  return pedir(WURL()+"/ficha?"+new URLSearchParams({liga:m.liga,fecha:fechaE(m.inicio),local:m.local,visitante:m.visitante,inicio:new Date(m.inicio).toISOString()}),st==="live"?30e3:st==="done"?6*36e5:10*60e3);
}
// Resultado de una carga asíncrona ya resuelta (para no parpadear al repintar)
const LISTO=new Map();
function seguir(p,clave){p.then(v=>{LISTO.set(clave,v)});return LISTO.has(clave)?LISTO.get(clave):undefined}

const todos=()=>Array.isArray(matches)?matches:[];
const hayEsc=id=>!!id&&typeof ESCUDOS!=="undefined"&&ESCUDOS.has(id);
const escudo=(id,px,cl)=>hayEsc(id)?`<img class="esc${cl?" "+cl:""}" src="escudos/${esc(id)}.png" alt="" width="${px}" height="${px}" loading="lazy" decoding="async">`:"";
const vivoM=m=>status(m,ahora())==="live";
const hecho=m=>status(m,ahora())==="done";
const ord=(a,b)=>new Date(a.inicio)-new Date(b.inicio);
const nomEq=id=>{const t=equipoDe(id);return t?t.name:id};
const abrEq=id=>{const t=equipoDe(id);return (t&&t.abbr)||siglas(nomEq(id))};
const corto=n=>String(n||"").replace(/^(CD|UD|SD|CF|FC|RC|RCD|CA|AD|CE|UE|CP|SCR|Real Club|Club)\s+/i,"").replace(/\s+(CF|FC|UD|SD|CD|SAD|BP)$/i,"");
const hora=iso=>fTime.format(new Date(iso));
const diaC=iso=>cap(fDayShort.format(new Date(iso)).replace(/\./g,""));
const hoyK=()=>fKey.format(new Date());
function txtCuando(m){
  const k=fKey.format(new Date(m.inicio)),h=hoyK(),man=fKey.format(new Date(ahora()+864e5));
  const d=k===h?"Hoy":k===man?"Mañana":diaC(m.inicio);
  return m.horaPendiente?d+" · hora por confirmar":d+" "+hora(m.inicio);
}
function subPartido(m){
  const st=status(m,ahora());
  if(st==="off")return m.estado==="suspendido"?"Suspendido":"Aplazado";
  if(st==="live"){const t=tiempo(m,ahora());return (tieneMarcador(m)?m.marcador.join("–")+" · ":"")+(t?t.c.split(" · ")[0]:"En juego")}
  if(tieneMarcador(m)&&(st==="done"||m.estado==="final"))return m.marcador.join("–");
  if(st==="done")return "Terminado";
  const k=fKey.format(new Date(m.inicio));
  return m.horaPendiente?(k===hoyK()?"Hoy":diaC(m.inicio)):(k===hoyK()?hora(m.inicio):diaC(m.inicio).split(" ").slice(0,2).join(" ")+" "+hora(m.inicio));
}
const ariaPartido=m=>`${m.local} contra ${m.visitante}, ${COMP[m.liga]?COMP[m.liga].name:""}. ${status(m,ahora())==="live"?"En juego, "+(tieneMarcador(m)?m.marcador.join(" a "):""):tieneMarcador(m)?"Resultado "+m.marcador.join(" a "):txtCuando(m)}`;
const esFavM=m=>FAV.has(m.localId)||FAV.has(m.visitanteId);
function partidosEq(id){return todos().filter(m=>m.localId===id||m.visitanteId===id).sort(ord)}
function ligaPrincipal(id){
  const c={};for(const m of partidosEq(id))if(DOMESTICAS.includes(m.liga))c[m.liga]=(c[m.liga]||0)+1;
  const k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0];return k?+k:(partidosEq(id)[0]||{}).liga||1;
}
function filaTabla(id,liga){
  if(!CLAS)return null;
  let t=CLAS[liga];if(!t)return null;
  const gr=t.grupos?Object.entries(t.grupos):[[null,t]];
  for(const [g,tt] of gr){const i=(tt.filas||[]).findIndex(r=>r[0]===id||(r[8]&&norm(r[8])===norm(nomEq(id))));if(i>=0)return {pos:i+1,n:tt.filas.length,r:tt.filas[i],grupo:g,t:tt}}
  return null;
}
// Jornadas: la actual es la del próximo partido sin jugar (o el que se juega); si no hay, la última.
function jornadas(liga,grupo){
  const L=todos().filter(m=>m.liga===liga&&(!grupo||m.etiqueta===grupo));
  const por=new Map();
  for(const m of L){const j=String(m.jornada||"?");if(!por.has(j))por.set(j,[]);por.get(j).push(m)}
  const arr=[...por.entries()].map(([j,ps])=>({j,ps:ps.sort(ord),ini:Math.min(...ps.map(p=>new Date(p.inicio).getTime())),fin:Math.max(...ps.map(p=>new Date(p.inicio).getTime()))})).sort((a,b)=>a.ini-b.ini);
  const n=ahora();
  let i=arr.findIndex(x=>x.ps.some(p=>vivoM(p))||(x.fin>n-3*36e5&&x.ps.some(p=>!tieneMarcador(p)&&p.estado!=="aplazado")));
  if(i<0)i=arr.length-1;
  return {arr,i};
}

/* ---------- Nodos ----------
   Un nodo es {k: clave, et: etiqueta, sub, ic, clase, aria, centro: html, hijos(): [nodos] | null (cargando),
   panel(): html | Promise<html>, accion(), ir: spec}. Los que tienen «ir» llevan al centro; los que tienen «panel», a una hoja. */
const ESPEC={};
function construir(spec){const f=ESPEC[spec[0]];return f?f(...spec.slice(1)):ESPEC.inicio()}
function nodoPartido(m,et){
  const st=status(m,ahora());
  return {k:"p:"+m._id,ir:["partido",m._id],clase:(st==="live"?" vivo":"")+(esFavM(m)?" fav-p":"")+(st==="off"?" off":""),
    html:hayEsc(m.localId)&&hayEsc(m.visitanteId)?`${et&&et!=="vs"?`<span class="sub et-p">${esc({"en juego":"en juego","próximo":"próximo","último":"último"}[et]||et)}</span>`:""}<span class="eqs-esc">${escudo(m.localId,24)}<em>–</em>${escudo(m.visitanteId,24)}</span><span class="sub">${esc(subPartido(m))}</span>`:`<span class="eqs"><span>${esc(abrEq(m.localId))}</span><em>${et||"vs"}</em><span>${esc(abrEq(m.visitanteId))}</span></span><span class="sub">${esc(subPartido(m))}</span>`,
    aria:ariaPartido(m)};
}
function nodoEquipo(id,liga){
  const f=FAV.has(id);
  return {k:"e:"+id,ir:["equipo",id,liga||0],et:corto(nomEq(id)),sub:hayEsc(id)?"":abrEq(id),icHtml:escudo(id,30),clase:f?" fav":"",aria:nomEq(id)+(f?", lo sigues":"")};
}
const hoja=(k,et,ic,panel,extra)=>({k,et,ic:IC[ic]||"",panel,clase:" hoja",...(extra||{})});
const grupo=(k,et,ic,ir,extra)=>({k,et,ic:IC[ic]||"",ir,clase:" grupo",...(extra||{})});

ESPEC.inicio=()=>{
  const n=ahora(),vivos=todos().filter(vivoM);
  const hijos=[];
  if(vivos.length)hijos.push(grupo("vivo","En directo","directo",["lista","vivo"],{sub:vivos.length+(vivos.length>1?" partidos":" partido"),clase:" grupo vivo"}));
  const hoy=todos().filter(m=>fKey.format(new Date(m.inicio))===hoyK());
  hijos.push(grupo("hoy",hoy.length?"Hoy":"Próximos","calendario",["lista","hoy"],{sub:hoy.length?hoy.length+(hoy.length>1?" partidos":" partido"):"sin partidos hoy"}));
  hijos.push(grupo("mis","Mis equipos","estrella",["lista","mis"],{sub:FAV.size?FAV.size+(FAV.size>1?" equipos":" equipo"):"elige los tuyos",clase:" grupo"+(FAV.size?" fav-g":"")}));
  for(const l of LIGAS){
    const nv=todos().filter(m=>m.liga===l&&vivoM(m)).length;
    if(!todos().some(m=>m.liga===l))continue;
    hijos.push(grupo("c"+l,LIGA_BUR[l],"",["comp",l],{sub:nv?"● "+nv+" en juego":"",clase:" grupo"+(nv?" vivo":""),aria:LIGA_SUB[l]+(nv?", "+nv+" en juego":"")}));
  }
  hijos.push(grupo("buscar","Buscar","lupa",["buscar"]));
  return {k:"inicio",tipo:"inicio",et:"Inicio",mini:"DLE",
    centro:`<b>Dónde lo echan</b><small>${esc(cap(fDayShort.format(new Date()).replace(/\./g,"")))}${vivos.length?`</small><span class="vivo"><i></i>${vivos.length} en juego</span>`:"</small>"}`,
    aria:"Inicio",hijos:()=>hijos,extra:carrusel};
};
ESPEC.lista=(tipo)=>{
  const n=ahora();
  if(tipo==="vivo"){
    const L=todos().filter(vivoM).sort((a,b)=>(esFavM(b)-esFavM(a))||ord(a,b));
    return {k:"l:vivo",et:"En directo",mini:"●",centro:`<b>En directo</b><small>${L.length} ${L.length===1?"partido":"partidos"}</small>`,hijos:()=>L.map(m=>nodoPartido(m)),vacio:"Ahora no se juega ningún partido."};
  }
  if(tipo==="hoy"){
    let L=todos().filter(m=>fKey.format(new Date(m.inicio))===hoyK()).sort(ord),tit="Hoy";
    if(!L.length){const sig=todos().filter(m=>new Date(m.inicio).getTime()>n).sort(ord)[0];if(sig){const k=fKey.format(new Date(sig.inicio));L=todos().filter(m=>fKey.format(new Date(m.inicio))===k).sort(ord);tit=diaC(sig.inicio)}}
    return {k:"l:hoy",et:tit,mini:"HOY",centro:`<b>${esc(tit)}</b><small>${L.length} ${L.length===1?"partido":"partidos"}</small>`,hijos:()=>L.map(m=>nodoPartido(m)),vacio:"No hay partidos próximos en la guía."};
  }
  if(tipo==="mis"){
    const ids=[...FAV].sort((a,b)=>nomEq(a).localeCompare(nomEq(b),"es"));
    return {k:"l:mis",et:"Mis equipos",mini:"★",centro:`<b>Mis equipos</b><small>${ids.length?ids.length+(ids.length>1?" equipos":" equipo"):"ninguno todavía"}</small>`,
      hijos:()=>ids.map(id=>{const nd=nodoEquipo(id);const p=partidosEq(id).find(m=>vivoM(m));if(p){nd.clase+=" vivo";nd.sub="● "+subPartido(p)}return nd}),
      vacio:"Aún no sigues a ningún equipo. Entra en un equipo (desde una competición o un partido) y toca la burbuja «Seguir»."};
  }
  return ESPEC.inicio();
};
ESPEC.comp=(liga)=>{
  const J=jornadas(liga),act=J.arr[J.i],hijos=[];
  const etJ=x=>x?(/^\d+$/.test(x.j)?"Jornada "+x.j:x.j):"";
  if(act)hijos.push(grupo("jact",/^\d+$/.test(act.j)?"Jornada "+act.j:"Ronda actual","calendario",["jornada",liga,act.j],{sub:act.ps.some(vivoM)?"● en juego":act.ps.every(p=>tieneMarcador(p)||p.estado==="aplazado")?"jugada":"actual",clase:" grupo"+(act.ps.some(vivoM)?" vivo":""),aria:etJ(act)}));
  const sig=J.arr[J.i+1],ant=J.arr[J.i-1];
  if(sig)hijos.push(grupo("jsig","Siguiente","calendario",["jornada",liga,sig.j],{sub:/^\d+$/.test(sig.j)?"J"+sig.j:"",aria:"Siguiente: "+etJ(sig)}));
  if(ant)hijos.push(grupo("jant","Anterior","historial",["jornada",liga,ant.j],{sub:/^\d+$/.test(ant.j)?"J"+ant.j:"",aria:"Anterior: "+etJ(ant)}));
  const t=CLAS&&CLAS[liga];
  if(t&&t.grupos)for(const g of Object.keys(t.grupos))hijos.push(hoja("t:"+g,"Tabla",'tabla',()=>panelTablaComp(liga,g),{sub:g.replace("Grupo ","G"),aria:"Clasificación del "+g}));
  else if(t&&t.filas&&t.filas.length)hijos.push(hoja("tabla","Tabla","tabla",()=>panelTablaComp(liga),{aria:"Clasificación"}));
  if([1,2,3,4,5,6].includes(liga)){
    hijos.push(hoja("gol","Golea­dores","balon",()=>panelLideres(liga,"goles")));
    if(liga!==5)hijos.push(hoja("asi","Asis­tencias","asist",()=>panelLideres(liga,"asistencias")));
  }
  if(liga===1||liga===2){
    hijos.push(hoja("tar","Tarjetas","tarjeta",()=>panelLideres(liga,"tarjetas")));
    hijos.push(hoja("por","Porteros","guante",()=>panelLideres(liga,"porteros")));
  }
  hijos.push(grupo("eqs","Equipos","personas",["equiposComp",liga]));
  const nv=todos().filter(m=>m.liga===liga&&vivoM(m)).length;
  return {k:"c:"+liga,tipo:"comp",et:LIGA_CORTA[liga],mini:LIGA_CORTA[liga].slice(0,3).toUpperCase(),
    centro:`<b>${esc(LIGA_CORTA[liga])}</b><small>${esc(LIGA_SUB[liga])}</small>${nv?`<span class="vivo"><i></i>${nv} en juego</span>`:""}`,
    aria:LIGA_SUB[liga],hijos:()=>hijos};
};
ESPEC.jornada=(liga,j)=>{
  const J=jornadas(liga),x=J.arr.find(a=>a.j===String(j))||{j,ps:[]};
  const tit=/^\d+$/.test(x.j)?"Jornada "+x.j:x.j;
  const d1=x.ps[0],d2=x.ps[x.ps.length-1];
  return {k:"j:"+liga+":"+j,et:/^\d+$/.test(x.j)?"J"+x.j:"Ronda",mini:/^\d+$/.test(x.j)?"J"+x.j:"R",
    centro:`<b>${esc(tit)}</b><small>${esc(LIGA_CORTA[liga])}${d1?" · "+esc(diaC(d1.inicio).split(" ").slice(1).join(" "))+(d2&&fKey.format(new Date(d2.inicio))!==fKey.format(new Date(d1.inicio))?" – "+esc(diaC(d2.inicio).split(" ").slice(1).join(" ")):""):""}</small>`,
    aria:LIGA_CORTA[liga]+", "+tit,hijos:()=>x.ps.map(m=>nodoPartido(m)),vacio:"Sin partidos en esta jornada."};
};
ESPEC.equiposComp=(liga)=>{
  let ids=[];const t=CLAS&&CLAS[liga];
  const filas=t?(t.grupos?Object.values(t.grupos).flatMap(g=>g.filas||[]):(t.filas||[])):[];
  ids=filas.map(r=>r[0]).filter(Boolean);
  if(!ids.length){const s=new Set();for(const m of todos())if(m.liga===liga){s.add(m.localId);s.add(m.visitanteId)}ids=[...s].filter(Boolean)}
  if(liga===3||liga===4||liga===6){const s=new Set();for(const m of todos())if(m.liga===liga){s.add(m.localId);s.add(m.visitanteId)}ids=[...s].filter(Boolean).sort((a,b)=>(!!T[b]-!!T[a])||nomEq(a).localeCompare(nomEq(b),"es"))}
  return {k:"q:"+liga,et:"Equipos",mini:"EQ",centro:`<b>Equipos</b><small>${esc(LIGA_CORTA[liga])} · ${ids.length}</small>`,hijos:()=>ids.map(id=>nodoEquipo(id,liga))};
};
ESPEC.equipo=(id,liga)=>{
  const nombre=nomEq(id),L=partidosEq(id),n=ahora();
  liga=+liga||ligaPrincipal(id);
  const vivo=L.find(vivoM),prox=L.find(m=>new Date(m.inicio).getTime()>n&&!tieneMarcador(m)&&m.estado!=="aplazado"),ult=L.filter(m=>tieneMarcador(m)&&!vivoM(m)).pop();
  const fila=filaTabla(id,ligaPrincipal(id));
  const hijos=[];
  if(vivo){const nd=nodoPartido(vivo,"en juego");nd.k="vivo";hijos.push(nd)}
  if(prox&&prox!==vivo){const nd=nodoPartido(prox,"próximo");nd.k="prox";hijos.push(nd)}
  if(ult){const nd=nodoPartido(ult,"último");nd.k="ult";hijos.push(nd)}
  hijos.push(hoja("cal","Calen­dario","calendario",()=>panelCalendario(id)));
  if(fila)hijos.push(hoja("tabla","Tabla","tabla",()=>panelTablaEq(id),{sub:fila.pos+"º"}));
  hijos.push(hoja("forma","Forma","forma",()=>panelForma(id)));
  // 1ª RFEF: no hay fuente de plantillas (ESPN no la cubre), así que no se ofrecen burbujas vacías
  if(ligaPrincipal(id)!==5){
    hijos.push(grupo("plant","Plantilla","personas",["plantilla",id,liga]));
    hijos.push(hoja("golEq","Golea­dores","balon",()=>panelGolEq(id,liga)));
  }else hijos.push(hoja("golEq","Golea­dores","balon",()=>panelGolRfef(id)));
  const f=FAV.has(id);
  hijos.push({k:"seguir",et:f?"Siguiendo":"Seguir",ic:f?IC.estrellaLlena:IC.estrella,clase:" accion"+(f?" on":""),aria:f?"Dejar de seguir a "+nombre:"Seguir a "+nombre+": destacado y avisos",
    accion:()=>{alternarFav(id,nombre);sonido("accion");pintar(false)}});
  return {k:"e:"+id,tipo:"equipo",et:corto(nombre),mini:abrEq(id),miniEsc:id,
    centro:`${escudo(id,32,"c")}<b>${esc(nombre)}</b><small>${fila?fila.pos+"º en "+esc(LIGA_CORTA[ligaPrincipal(id)]||"")+" · "+fila.r[7]+" pts":esc(abrEq(id))}</small>${vivo?`<span class="vivo"><i></i>${esc(subPartido(vivo))}</span>`:""}`,
    aria:nombre,hijos:()=>hijos,m:vivo||prox||ult||null};
};
ESPEC.plantilla=(id,liga)=>{
  const nombre=nomEq(id);
  const d=seguir(plantillaDe(nombre,liga),"pl:"+nombre+":"+liga);
  return {k:"pl:"+id,et:"Plantilla",mini:"PL",
    centro:`<b>Plantilla</b><small>${esc(corto(nombre))}${d&&d.disponible?" · "+d.jugadores.length:""}</small>`,
    cargar:d===undefined?plantillaDe(nombre,liga):null,
    hijos:()=>{
      if(d===undefined)return null;
      if(!d||!d.disponible)return [];
      return d.jugadores.map(p=>({k:"j:"+p.id,ir:["jugador",p.id,nombre,liga],et:apellido(p.j),sub:(p.n?p.n+" · ":"")+(p.pos||""),
        clase:(p.g?" con-g":""),aria:`${p.j}, ${({POR:"portero",DEF:"defensa",MED:"centrocampista",DEL:"delantero"})[p.pos]||""}${p.n?", dorsal "+p.n:""}`}));
    },vacio:"No hay plantilla disponible para este equipo (ESPN no la publica)."};
};
const apellido=n=>{const w=String(n||"").trim().split(/\s+/);return w.length>1&&w[w.length-1].length>2?w.slice(1).join(" "):w[0]||n};
ESPEC.jugador=(pid,eqNombre,liga)=>{
  const d=seguir(plantillaDe(eqNombre,liga),"pl:"+eqNombre+":"+liga);
  const p=d&&d.jugadores?d.jugadores.find(x=>x.id===String(pid)):null;
  const eqId=idPorNombre(eqNombre);
  const hijos=[];
  if(p){
    hijos.push(hoja("datos","Ficha","persona",()=>panelJugador(p,eqNombre,"datos")));
    hijos.push(hoja("temp","Temporada","barras",()=>panelJugador(p,eqNombre,"temp"),{sub:(p.g||0)+" G · "+(p.a||0)+" A"}));
    hijos.push(hoja("disc","Tarjetas","tarjeta",()=>panelJugador(p,eqNombre,"disc"),{sub:(p.ta||0)+" · "+(p.tr||0)}));
    if(p.pos==="POR")hijos.push(hoja("port","Portería","guante",()=>panelJugador(p,eqNombre,"port")));
  }
  if(eqId)hijos.push(nodoEquipo(eqId,liga));
  return {k:"j:"+pid,tipo:"jugador",et:p?apellido(p.j):"Jugador",mini:p&&p.n?p.n:"J",
    centro:p?`<b>${esc(p.j)}</b><small>${p.n?"Dorsal "+esc(p.n)+" · ":""}${esc(({POR:"Portero",DEF:"Defensa",MED:"Centrocampista",DEL:"Delantero"})[p.pos]||"")}</small><small>${esc(corto(eqNombre))}</small>`:`<b>Jugador</b><small>${esc(eqNombre)}</small>`,
    cargar:d===undefined?plantillaDe(eqNombre,liga):null,
    hijos:()=>d===undefined?null:hijos,vacio:"No hay datos de este jugador."};
};
function idPorNombre(nombre){
  const n=norm(nombre);
  for(const id in T)if(norm(T[id].name)===n||norm(T[id].name).includes(n)||n.includes(norm(corto(T[id].name))))return id;
  for(const m of todos()){if(norm(m.local)===n)return m.localId;if(norm(m.visitante)===n)return m.visitanteId}
  return null;
}
ESPEC.partido=(mid)=>{
  const m=todos().find(x=>x._id===mid);
  if(!m)return {k:"p:"+mid,et:"Partido",mini:"?",centro:"<b>Partido</b><small>Ya no está en la guía</small>",hijos:()=>[]};
  const st=status(m,ahora()),fase=st==="live"?"vivo":(st==="done"||tieneMarcador(m))?"jugado":"proximo";
  const hijos=[];
  hijos.push(nodoEquipo(m.localId,m.liga));
  if(fase!=="proximo")hijos.push(hoja("marc",fase==="vivo"?"Marcador":"Resultado","balon",()=>panelMarcador(m),{sub:tieneMarcador(m)?m.marcador.join("–"):"",clase:" hoja"+(fase==="vivo"?" vivo":"")}));
  if(fase!=="jugado")hijos.push(hoja("tv","Dónde verlo","tv",()=>panelCanales(m),{sub:(m.canales||[]).length?chOf(m.canales[0]).short:"por confirmar"}));
  if(fase==="proximo")hijos.push(hoja("hora","Hora","reloj",()=>panelHora(m),{sub:m.horaPendiente?"pendiente":hora(m.inicio)}));
  if(fase!=="proximo"&&[1,2,3,4,6].includes(m.liga))hijos.push(hoja("est","Esta­dís­ticas","barras",()=>panelEstadisticas(m)));
  if(ventanaAlin(m))hijos.push(hoja("alin","Alinea­ciones","alin",()=>panelAlineaciones(m)));
  hijos.push(hoja("h2h","Historial","historial",()=>panelHistorial(m)));
  if(tablaDe(m))hijos.push(hoja("tabla","Tabla","tabla",()=>panelTablaPartido(m),{clase:" hoja"+(fase==="vivo"?" vivo":""),sub:fase==="vivo"?"en directo":""}));
  if(fase==="proximo"&&[1,2,3,4,6].includes(m.liga)&&new Date(m.inicio).getTime()-ahora()<7*864e5)hijos.push(hoja("tiempo","El tiempo","sol",()=>panelTiempo(m)));
  if([1,2,3,4,6].includes(m.liga))hijos.push(hoja("estadio","Estadio","mapa",()=>panelEstadio(m)));
  if(fase!=="jugado"){const s=SIGUE.has(m._id);hijos.push({k:"avisar",et:s?"Avisándote":"Avisarme",ic:IC.campana,clase:" accion"+(s?" on":""),aria:s?"Quitar avisos de este partido":"Avisarme de los goles y el resultado de este partido",accion:()=>{alternarSigue(m);sonido("accion");pintar(false)}})}
  hijos.push(nodoEquipo(m.visitanteId,m.liga));
  const t=st==="live"?tiempo(m,ahora()):null;
  const marc=tieneMarcador(m)?`<span class="marc">${m.marcador[0]}–${m.marcador[1]}</span>`:"";
  return {k:"p:"+mid,tipo:"partido",et:abrEq(m.localId)+"–"+abrEq(m.visitanteId),mini:abrEq(m.localId).slice(0,3),miniEsc:m.localId,
    centro:`${hayEsc(m.localId)&&hayEsc(m.visitanteId)?`<span class="c-fila">${escudo(m.localId,30)}${marc||'<span class="vs">vs</span>'}${escudo(m.visitanteId,30)}</span>${marc?"":`<span class="cuando">${esc(txtCuando(m))}</span>`}`:`<span class="eqn">${esc(corto(m.local))}</span>${marc||`<span class="cuando">${esc(txtCuando(m))}</span>`}<span class="eqn">${esc(corto(m.visitante))}</span>`}${t?`<span class="vivo"><i></i>${esc(t.c)}</span>`:st==="off"?`<small>${m.estado==="suspendido"?"Suspendido":"Aplazado"}</small>`:marc&&st==="done"?"<small>Final</small>":""}`,
    aria:ariaPartido(m),hijos:()=>hijos,m};
};
ESPEC.buscar=()=>({k:"buscar",tipo:"buscar",et:"Buscar",mini:"⌕",centro:`<b>Buscar</b><small>${BQ?"«"+esc(BQ)+"»":"equipo o partido"}</small>`,
  hijos:()=>resultadosBusqueda(),extra:cajaBusqueda,vacio:BQ?"No hay nada con «"+BQ+"».":"Escribe el nombre de un equipo."});
let BQ="";
function resultadosBusqueda(){
  const q=norm(BQ.trim());if(q.length<2)return [];
  const ids=new Set();
  for(const id in T)if(norm(T[id].name).includes(q)||T[id].abbr.toLowerCase()===q)ids.add(id);
  for(const m of todos()){if(norm(m.local).includes(q))ids.add(m.localId);if(norm(m.visitante).includes(q))ids.add(m.visitanteId)}
  const eqs=[...ids].filter(Boolean).slice(0,10).map(id=>nodoEquipo(id));
  const n=ahora();
  const ps=todos().filter(m=>(ids.has(m.localId)||ids.has(m.visitanteId))&&new Date(m.inicio).getTime()>n-3*36e5).sort(ord).slice(0,6).map(m=>nodoPartido(m));
  return eqs.concat(ps);
}

/* ---------- Paneles (hojas) ---------- */
const cargando='<p class="nota">Cargando…</p>';
function lista(items){return `<ul class="bur-lista">${items.join("")}</ul>`}
function filaP(m){
  const st=status(m,ahora()),r=tieneMarcador(m)?m.marcador.join("–"):(m.horaPendiente?"—":hora(m.inicio));
  return `<li class="${st==="live"?"vivo":""}"><button type="button" class="fila" data-ir='${esc(JSON.stringify(["partido",m._id]))}'><span class="t"><b>${esc(corto(m.local))} – ${esc(corto(m.visitante))}</b><small>${esc(txtCuando(m))} · ${esc(LIGA_CORTA[m.liga]||"")}${st==="live"?" · en juego":""}</small></span><span class="v">${esc(r)}</span></button></li>`;
}
function panelCalendario(id){
  const n=ahora(),L=partidosEq(id).filter(m=>new Date(m.inicio).getTime()>n-2*36e5&&!(tieneMarcador(m)&&!vivoM(m)));
  const R=partidosEq(id).filter(m=>tieneMarcador(m)&&!vivoM(m)).reverse().slice(0,8);
  return `<h3>Próximos</h3>${L.length?lista(L.slice(0,10).map(filaP)):'<p class="nota">No hay próximos partidos en la guía.</p>'}${R.length?`<h3>Últimos resultados</h3>${lista(R.map(filaP))}`:""}`;
}
function tablaHTMLb(liga,t,resaltar,completa){
  const m={liga,etiqueta:null};
  const tv=tablaViva(Object.assign(m,{liga}),t),F=tv.filas,n=F.length;
  let ver=F.map((_,i)=>i);
  if(!completa&&resaltar.length){const s=new Set();for(const id of resaltar){const i=F.findIndex(r=>r[0]===id);for(let k=i-2;k<=i+2;k++)if(i>=0&&k>=0&&k<n)s.add(k)}ver=[...s].sort((a,b)=>a-b)}
  const z=ZONAS[liga]||[];
  return `${tv.vivo?'<p class="bur-estado vivo">● Clasificación en directo</p>':t.tras?`<p class="nota">Tras ${esc(String(t.tras).toLowerCase())}</p>`:""}
  <table class="bur-tabla"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>${ver.map(i=>{const r=F[i],k=r[0]||r[8],mv=tv.mov[k]||0,jg=tv.jugando[k],dg=r[5]-r[6];
    return `<tr class="${zonaDe(liga,i+1,n)}${resaltar.includes(r[0])?" yo":""}"><td>${i+1}${mv?`<span class="mv ${mv>0?"up":"dn"}">${mv>0?"▲":"▼"}${Math.abs(mv)}</span>`:""}</td><td>${r[0]?`<button type="button" data-ir='${esc(JSON.stringify(["equipo",r[0],liga]))}'>${escudo(r[0],18,"t")}${esc(corto(nomEq(r[0])||r[8]))}</button>`:esc(r[8]||"")}${jg?`<span class="jg">${esc(jg)}</span>`:""}</td><td>${r[1]}</td><td>${dg>0?"+"+dg:dg}</td><td><b>${r[7]}</b></td></tr>`}).join("")}</tbody></table>
  <div class="bur-ley">${z.map(([,c,txt])=>`<span><i style="background:var(--b-${c==="z1"?"ok":c==="z2"?"acento":"mal"})"></i>${esc(txt)}</span>`).join("")}</div>`;
}
function panelTablaComp(liga,grupo){
  const t=CLAS&&CLAS[liga];if(!t)return '<p class="nota">Sin clasificación.</p>';
  const tt=grupo?t.grupos[grupo]:t;
  return (grupo?`<p class="nota">${esc(grupo)}</p>`:"")+tablaHTMLb(liga,tt,[...FAV],true);
}
function panelTablaEq(id){
  const liga=ligaPrincipal(id),f=filaTabla(id,liga);if(!f)return '<p class="nota">Sin clasificación.</p>';
  return tablaHTMLb(liga,f.t,[id],false)+`<div class="bur-acciones"><button type="button" class="bur-btn sec" data-ir='${esc(JSON.stringify(["comp",liga]))}'>Ver ${esc(LIGA_CORTA[liga])}</button></div>`;
}
function panelTablaPartido(m){const t=tablaDe(m);return t?tablaHTMLb(m.liga,t,[m.localId,m.visitanteId],false):'<p class="nota">Sin clasificación.</p>'}
async function panelForma(id){
  const d=await h2hDe(id);
  let f=d&&d.forma&&d.forma.length?d.forma.slice(0,5).map(r=>({k:resLetra(r[3],r[4]),t:fCorta(r[0])+" "+(r[2]==="C"?"vs ":"en ")+nomCorto(r[1])+" "+r[3]+"–"+r[4]})):null;
  if(!f){
    f=partidosEq(id).filter(m=>tieneMarcador(m)&&!vivoM(m)).slice(-5).reverse().map(m=>{const c=m.localId===id,gf=c?m.marcador[0]:m.marcador[1],gc=c?m.marcador[1]:m.marcador[0];return {k:resLetra(gf,gc),t:diaC(m.inicio)+" "+(c?"vs ":"en ")+corto(c?m.visitante:m.local)+" "+gf+"–"+gc}});
  }
  if(!f.length)return '<p class="nota">Aún no hay resultados para calcular la forma.</p>';
  const pts=f.reduce((a,x)=>a+(x.k==="G"?3:x.k==="E"?1:0),0);
  return `<div class="bur-forma" role="img" aria-label="Últimos ${f.length}: ${f.map(x=>x.k==="G"?"ganado":x.k==="E"?"empate":"perdido").join(", ")}"><span>Últimos ${f.length}</span>${f.slice().reverse().map(x=>`<i class="${x.k}" title="${esc(x.t)}">${x.k}</i>`).join("")}</div>
    <p class="nota">${pts} de ${f.length*3} puntos posibles. El más reciente, a la derecha.</p>${lista(f.map(x=>`<li><span class="t">${esc(x.t)}</span><span class="v">${x.k}</span></li>`))}`;
}
async function panelGolEq(id,liga){
  const d=await plantillaDe(nomEq(id),liga);
  if(!d||!d.disponible)return '<p class="nota">No hay estadísticas de jugadores para este equipo.</p>';
  const G=d.jugadores.filter(p=>p.g).sort((a,b)=>b.g-a.g||b.a-a.a),A=d.jugadores.filter(p=>p.a).sort((a,b)=>b.a-a.a);
  const fila=(p,v)=>`<li><button type="button" class="fila" data-ir='${esc(JSON.stringify(["jugador",p.id,nomEq(id),liga]))}'><span class="n">${esc(p.n||"")}</span><span class="t">${esc(p.j)}<small>${p.pj!=null?p.pj+" partidos":""}</small></span><span class="v">${v}</span></button></li>`;
  return `<h3>Goles</h3>${G.length?lista(G.slice(0,8).map(p=>fila(p,p.g))):'<p class="nota">Nadie ha marcado todavía.</p>'}${A.length?`<h3>Asistencias</h3>${lista(A.slice(0,5).map(p=>fila(p,p.a)))}`:""}<p class="nota">Todas las competiciones de la temporada. Fuente: ESPN.</p>`;
}
// 1ª RFEF: goleadores del equipo contados con los goles guardados de sus partidos de liga (Futbolme)
function panelGolRfef(id){
  const P=partidosEq(id).filter(m=>m.liga===5&&tieneMarcador(m)&&!vivoM(m));
  const c=new Map();let conDatos=0,sinDatos=0,pp=0;
  for(const m of P){
    const tot=m.marcador[0]+m.marcador[1];
    if(tot&&!(m.goles||[]).length){sinDatos++;continue}
    conDatos++;
    const lado=m.localId===id?"L":"V";
    for(const g of (m.goles||[]))if(g.t==="g"&&g.lado===lado){if(g.pp){pp++;continue}c.set(g.j,(c.get(g.j)||0)+1)}
  }
  const L=[...c.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"es"));
  if(!L.length)return '<p class="nota">Aún no hay goles con nombre en los partidos de 1ª RFEF de este equipo.</p>';
  return `${lista(L.slice(0,12).map(([j,n],i)=>`<li><span class="n">${i+1}</span><span class="t">${esc(j)}</span><span class="v">${n}</span></li>`))}
    <p class="nota">1ª RFEF, temporada actual (${conDatos} partidos${sinDatos?`; faltan los goleadores de ${sinDatos}`:""}${pp?`; ${pp} en propia puerta a favor`:""}). Fuente: Futbolme.</p>`;
}
async function panelLideres(liga,tipo){
  const d=await lideres();const L=d&&d.ligas&&d.ligas[liga]&&d.ligas[liga][tipo];
  if(!L||!L.length)return '<p class="nota">Aún no hay datos (se actualizan cada 3 horas).</p>';
  const fila=(p,i,v,s)=>{const cont=`<span class="n">${i+1}</span><span class="t">${esc(p.j)}<small>${esc(p.eq)}${p.grupo?" · "+esc(p.grupo):""}${s?" · "+s:""}</small></span><span class="v">${v}</span>`;
    return String(p.id).startsWith("fm")?`<li>${cont}</li>`:`<li><button type="button" class="fila" data-ir='${esc(JSON.stringify(["jugador",p.id,p.eq,liga]))}'>${cont}</button></li>`};
  let filas;
  if(tipo==="tarjetas")filas=L.map((p,i)=>fila(p,i,`${p.ta}<small> 🟨</small>${p.tr?` ${p.tr}<small> 🟥</small>`:""}`,""));
  else if(tipo==="porteros")filas=L.map((p,i)=>fila(p,i,String(p.media).replace(".",","),`${p.gc} goles en ${p.pj} partidos · ${p.par} paradas`));
  else filas=L.map((p,i)=>fila(p,i,p.v,p.pj!=null?p.pj+" partidos":""));
  const exp={goles:"Máximos goleadores",asistencias:"Máximos asistentes",tarjetas:"Más amonestados (las rojas cuentan triple)",porteros:"Menos goles encajados por partido (mínimo 3 partidos)"}[tipo];
  return `<p class="nota">${exp}. Fuente: ${liga===5?"Futbolme":"ESPN"}${d.actualizado?" · "+esc(ago(d.actualizado)):""}.</p>${lista(filas)}`;
}
function panelJugador(p,eq,que){
  const dato=(v,t)=>`<div class="bur-dato"><b>${v==null?"—":esc(String(v))}</b><small>${t}</small></div>`;
  if(que==="datos")return `<div class="bur-datos">${dato(p.n||"—","Dorsal")}${dato(({POR:"POR",DEF:"DEF",MED:"MED",DEL:"DEL"})[p.pos]||"—","Posición")}${dato(p.edad,"Años")}</div><p>${esc(p.j)} · ${esc(eq)}${p.nac?" · "+esc(nacES(p.nac)):""}</p><p class="nota">Fuente: ESPN.</p>`;
  if(que==="temp")return `<div class="bur-datos">${dato(p.pj,"Partidos")}${dato(p.g,"Goles")}${dato(p.a,"Asistencias")}${p.tiros!=null&&p.pos!=="POR"?dato(p.tiros,"Tiros"):""}</div><p class="nota">Temporada actual, todas las competiciones que sigue ESPN.</p>`;
  if(que==="disc")return `<div class="bur-datos">${dato(p.ta,"Amarillas")}${dato(p.tr,"Rojas")}</div>`;
  if(que==="port")return `<div class="bur-datos">${dato(p.gc,"Goles encajados")}${dato(p.par,"Paradas")}${dato(p.pj?String(Math.round(100*(p.gc||0)/p.pj)/100).replace(".",","):null,"Encajados / partido")}</div>`;
  return "";
}
const NAC={Spain:"España",Argentina:"Argentina",Brazil:"Brasil",France:"Francia",Portugal:"Portugal",Uruguay:"Uruguay",Germany:"Alemania",England:"Inglaterra",Italy:"Italia",Netherlands:"Países Bajos",Belgium:"Bélgica",Morocco:"Marruecos",Colombia:"Colombia",Croatia:"Croacia",Norway:"Noruega",Poland:"Polonia",Mexico:"México",Senegal:"Senegal",Nigeria:"Nigeria",Ghana:"Ghana","United States":"Estados Unidos",Japan:"Japón",Serbia:"Serbia",Denmark:"Dinamarca",Sweden:"Suecia",Switzerland:"Suiza",Austria:"Austria",Turkey:"Turquía",Greece:"Grecia",Ukraine:"Ucrania",Venezuela:"Venezuela",Ecuador:"Ecuador",Paraguay:"Paraguay",Chile:"Chile",Peru:"Perú","Ivory Coast":"Costa de Marfil",Cameroon:"Camerún",Algeria:"Argelia",Wales:"Gales",Scotland:"Escocia",Ireland:"Irlanda","Dominican Republic":"República Dominicana","Equatorial Guinea":"Guinea Ecuatorial",Georgia:"Georgia","Czech Republic":"Chequia"};
const nacES=n=>NAC[n]||n;
function panelMarcador(m){
  const st=status(m,ahora()),t=tiempo(m,ahora());
  return `<div class="bur-marcador"><b>${esc(m.local)}</b><span class="r">${tieneMarcador(m)?m.marcador.join("–"):"–"}</span><b>${esc(m.visitante)}</b></div>
    <p class="bur-estado${st==="live"?" vivo":""}">${st==="live"?"● "+esc(t?t.l:"En juego"):st==="done"?"Final":esc(countdown(m,ahora()))}</p>${eventosHTML(m,ahora())||'<p class="nota" style="text-align:center">Sin goles todavía.</p>'}`;
}
function panelCanales(m){
  const C=(m.canales||[]).map(chOf);
  if(!C.length)return `<p>Canal <b>por confirmar</b>.</p><p class="nota">Suele saberse unos días antes. Si sigues a uno de los equipos o activas «Avisarme», te avisamos cuando se confirme.</p>`;
  return C.map(k=>`<div class="bur-canal"><span class="lg">${esc(k.short)}</span><span><b>${esc(k.name)}${k.dial?" · dial "+esc(k.dial):""}</b><small>${esc(k.how||"")}</small></span></div>`).join("")+(m.provisional?'<p class="nota">Canal provisional: puede cambiar.</p>':"");
}
function panelHora(m){
  const d=new Date(m.inicio);
  return `<div class="bur-datos"><div class="bur-dato"><b>${m.horaPendiente?"—":esc(hora(m.inicio))}</b><small>Península</small></div>${m.horaPendiente?"":`<div class="bur-dato"><b>${esc(fTimeCan.format(d))}</b><small>Canarias</small></div>`}</div>
    <p>${esc(cap(fDay.format(d)))}${m.horaPendiente?" · hora por confirmar":""}</p><p class="nota">${esc(countdown(m,ahora()))}. ${esc(jornLabel(m.jornada))}${m.etiqueta?" · "+esc(m.etiqueta):""}.</p>`;
}
async function panelEstadisticas(m){
  const d=await fichaDe(m);
  if(!d||!d.disponible||!d.estadisticas||!d.estadisticas.length)return '<p class="nota">Las estadísticas aparecen cuando empieza el partido.</p>';
  return `<div class="bur-forma" style="margin-bottom:8px"><span>${esc(corto(m.local))}</span><span style="text-align:right">${esc(corto(m.visitante))}</span></div><div class="bur-barras">${d.estadisticas.map(r=>{
    const a=parseFloat(r.l)||0,b=parseFloat(r.v)||0,s=a+b||1;
    return `<div class="bur-barra"><div class="cab"><b>${esc(r.l)}</b><span>${esc(r.t)}</span><b>${esc(r.v)}</b></div><div class="pista" aria-hidden="true"><i style="width:${100*a/s}%"></i><i style="width:${100*b/s}%"></i></div></div>`}).join("")}</div><p class="nota">Fuente: ESPN.</p>`;
}
async function panelAlineaciones(m){
  const d=await alinDe(m);
  if(!d)return '<p class="nota">Se publican una hora antes del partido, más o menos. Vuelve a mirar entonces.</p>';
  const eq=l=>d.equipos.find(e=>e.lado===l)||{titulares:[],suplentes:[]};
  const col=(e,nom)=>`<div><h3 style="margin-top:0">${esc(corto(nom))}${e.formacion?" · "+esc(e.formacion):""}</h3><ol>${e.titulares.map(p=>`<li><em>${esc(p.n)}</em>${esc(p.j)}${p.sale?" ↓":""}</li>`).join("")}</ol>${e.suplentes&&e.suplentes.some(p=>p.entra)?`<h3>Entraron</h3><ol>${e.suplentes.filter(p=>p.entra).map(p=>`<li><em>${esc(p.n)}</em>${esc(p.j)}</li>`).join("")}</ol>`:""}</div>`;
  return `<div class="bur-alin">${col(eq("L"),m.local)}${col(eq("V"),m.visitante)}</div>${d.arbitro?`<p class="nota">Árbitro: ${esc(d.arbitro)}</p>`:""}<p class="nota">Fuente: ${esc(d.fuente||"ESPN")}.</p>`;
}
async function panelHistorial(m){
  const d=await datosH2H(m);
  if(!d)return '<p class="nota">No hay historial gratuito para esta competición.</p>';
  const L=corto(nomCorto(m.localId)),V=corto(nomCorto(m.visitanteId));
  let h="";
  if(d.vs&&d.vs.pj){const x=d.vs;
    h+=`<div class="bur-datos">${[[x.g,"Gana "+L],[x.e,"Empates"],[x.p,"Gana "+V]].map(([v,t])=>`<div class="bur-dato"><b>${v}</b><small>${esc(t)}</small></div>`).join("")}</div>
    <p class="nota">${x.pj} ${esc(d.alcance)} · goles ${x.gf}–${x.gc}</p>${lista(x.ult.slice(0,5).map(u=>`<li><span class="t">${esc(corto(nomCorto(u[3])))} – ${esc(corto(nomCorto(u[4])))}<small>${fCorta(u[0])} · ${esc(u[2])} ${esc(u[1])}</small></span><span class="v">${u[5]}–${u[6]}</span></li>`))}`;
  }else h+=`<p>${esc(d.sinDuelos)}</p>`;
  const forma=(f,nom)=>f&&f.forma&&f.forma.length?`<div class="bur-forma"><span>${esc(nom)}</span>${f.forma.slice(0,5).reverse().map(r=>{const k=resLetra(r[3],r[4]);return `<i class="${k}" title="${esc(fCorta(r[0])+" "+(r[2]==="C"?"vs ":"en ")+nomCorto(r[1])+" "+r[3]+"–"+r[4])}">${k}</i>`}).join("")}</div>`:"";
  const fm=forma(d.a,L)+forma(d.b,V);
  return h+(fm?`<h3>Forma</h3>${fm}`:"")+`<p class="nota">${esc(d.pie)}</p>`;
}
async function panelTiempo(m){
  const d=await fichaDe(m);const t=d&&d.tiempo;
  if(!t)return '<p class="nota">Aún no hay previsión para la hora del partido (sale con unos 7 días de antelación).</p>';
  return `<div class="bur-datos"><div class="bur-dato"><b>${t.temp}°</b><small>${esc(t.cielo)}</small></div><div class="bur-dato"><b>${t.lluvia!=null?t.lluvia+"%":"—"}</b><small>Prob. de lluvia</small></div><div class="bur-dato"><b>${t.viento}</b><small>Viento km/h</small></div></div>
    <p class="nota">Previsión para ${esc(t.ciudad)} a la hora del partido. Fuente: Open-Meteo.</p>`;
}
async function panelEstadio(m){
  const [d,a]=await Promise.all([fichaDe(m),alinDe(m)]);
  const est=(d&&d.estadio)||(a&&a.estadio)||"",ciu=(d&&d.ciudad)||"";
  if(!est)return '<p class="nota">Aún no tenemos el estadio de este partido.</p>';
  const q=encodeURIComponent(est+(ciu?", "+ciu:""));
  return `<p><b>${esc(est)}</b>${ciu?"<br>"+esc(ciu):""}</p>${d&&d.capacidad?`<p class="nota">Aforo: ${Number(d.capacidad).toLocaleString("es-ES")} espectadores</p>`:""}${a&&a.arbitro?`<p class="nota">Árbitro: ${esc(a.arbitro)}</p>`:""}
    <div class="bur-acciones"><a class="bur-btn" href="https://www.google.com/maps/dir/?api=1&destination=${q}" target="_blank" rel="noopener">${IC.mapa.replace('<svg','<svg width="16" height="16"')}Cómo llegar</a><a class="bur-btn sec" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Ver en el mapa</a></div>`;
}
function panelAjustes(){
  let tema="auto";try{tema=localStorage.getItem(LS_TEMA)||"auto"}catch(e){}
  return `<div class="bur-op"><span><b>Sonidos</b><small>Pequeños sonidos al tocar las burbujas.</small></span><span class="bur-seg" role="group" aria-label="Sonidos"><button type="button" data-son="si" aria-pressed="${SON}">Sí</button><button type="button" data-son="no" aria-pressed="${!SON}">No</button></span></div>
  <div class="bur-op"><span><b>Tema</b><small>Claro, oscuro o el del sistema.</small></span><span class="bur-seg" role="group" aria-label="Tema">${[["auto","Auto"],["claro","Claro"],["oscuro","Oscuro"]].map(([k,t])=>`<button type="button" data-tema="${k}" aria-pressed="${tema===k}">${t}</button>`).join("")}</span></div>
  <div class="bur-op"><span><b>Avisos, equipos y más</b><small>Los ajustes completos de avisos de la guía.</small></span><button type="button" class="bur-btn sec" data-menu="1">Abrir</button></div>
  <div class="bur-op"><span><b>Diseño clásico</b><small>Vuelve a la lista de partidos por competición. Puedes cambiar cuando quieras desde el menú.</small></span><button type="button" class="bur-btn" data-clasico="1">Volver</button></div>`;
}

/* ---------- Extras de arriba: carrusel de Inicio y caja de búsqueda ---------- */
function tarjetasInicio(){
  const n=ahora(),T2=[];
  const vivos=todos().filter(vivoM).sort((a,b)=>(esFavM(b)-esFavM(a))||ord(a,b));
  for(const m of vivos.slice(0,4)){const t=tiempo(m,n);T2.push({m,k:"En directo"+(t?" · "+t.c:""),c:"vivo",r:tieneMarcador(m)?m.marcador.join("–"):""})}
  for(const id of [...FAV]){const p=partidosEq(id).find(m=>new Date(m.inicio).getTime()>n&&!tieneMarcador(m)&&m.estado!=="aplazado");if(p&&!T2.some(x=>x.m===p))T2.push({m:p,k:"Tu equipo · "+corto(nomEq(id)),c:"fav",r:""})}
  const hoy=todos().filter(m=>fKey.format(new Date(m.inicio))===hoyK()&&!vivoM(m)&&new Date(m.inicio).getTime()>n).sort(ord);
  for(const m of hoy.slice(0,3))if(!T2.some(x=>x.m===m))T2.push({m,k:"Hoy · "+hora(m.inicio),c:"",r:""});
  if(T2.length<2){const ult=todos().filter(m=>tieneMarcador(m)&&!vivoM(m)).sort(ord).slice(-3).reverse();for(const m of ult)if(!T2.some(x=>x.m===m))T2.push({m,k:"Resultado · "+LIGA_CORTA[m.liga],c:"",r:m.marcador.join("–")})}
  return T2.slice(0,7);
}
let carIdx=0,carPausa=0,carN=0;
function carrusel(){
  const L=tarjetasInicio();carN=L.length;
  if(!L.length)return "";
  if(carIdx>=L.length)carIdx=0;
  return `<div class="bur-car" role="region" aria-roledescription="carrusel" aria-label="Destacados"><div class="bur-car-pista" id="bur-car">${L.map(({m,k,c,r},i)=>`<button type="button" class="bur-tarj" data-ir='${esc(JSON.stringify(["partido",m._id]))}' aria-roledescription="diapositiva" aria-label="${i+1} de ${L.length}: ${esc(k)}. ${esc(ariaPartido(m))}">${hayEsc(m.localId)||hayEsc(m.visitanteId)?`<span class="car-escs">${escudo(m.localId,30)||"<i></i>"}${escudo(m.visitanteId,30)||"<i></i>"}</span>`:""}<span><span class="k ${c}">${esc(k)}</span><b>${esc(corto(m.local))} – ${esc(corto(m.visitante))}</b><small>${esc(LIGA_CORTA[m.liga]||"")} · ${esc(c==="vivo"?subPartido(m):txtCuando(m))}${(m.canales||[]).length&&c!=="vivo"?" · "+esc(chOf(m.canales[0]).name):""}</small></span>${r?`<span class="r">${esc(r)}</span>`:""}</button>`).join("")}</div>
  ${L.length>1?`<div class="bur-puntos" role="group" aria-label="Elegir destacado">${L.map((_,i)=>`<button type="button" data-car="${i}" aria-label="Destacado ${i+1}" aria-current="${i===carIdx}"></button>`).join("")}</div>`:""}</div>`;
}
function irCarrusel(i,suave){
  const p=document.getElementById("bur-car");if(!p||!carN)return;
  carIdx=(i+carN)%carN;
  const t=p.children[carIdx];if(t)p.scrollTo({left:t.offsetLeft-p.offsetLeft,behavior:suave&&!reducido()?"smooth":"auto"});
  raiz.querySelectorAll("[data-car]").forEach((b,k)=>b.setAttribute("aria-current",String(k===carIdx)));
}
setInterval(()=>{if(!activo()||!raiz||raiz.hidden||ahora()<carPausa||document.hidden)return;const p=document.getElementById("bur-car");if(!p||carN<2)return;if(p.matches(":focus-within"))return;irCarrusel(carIdx+1,true)},4500);
function cajaBusqueda(){
  return `<label class="bur-busca">${IC.lupa.replace('<svg','<svg width="18" height="18"')}<input id="bur-q" type="search" placeholder="Busca un equipo" autocomplete="off" aria-label="Buscar equipo o partido" value="${esc(BQ)}"></label>`;
}

/* ---------- Pintado: órbita, rueda, panel y migas ---------- */
let raiz=null,orb=null,pila=[["inicio"]],hojaK=null,nodo=null,hijosAct=[],rot=0,vel=0,geo=null,animando=false,arrastre=null,rafInercia=0;
function crearRaiz(){
  if(raiz)return;
  raiz=document.createElement("div");raiz.className="bur";raiz.id="bur";raiz.hidden=true;
  raiz.innerHTML=`<div class="bur-cab"><span class="bur-marca" aria-hidden="true">D<span>L</span>E</span><nav class="bur-migas" id="bur-migas" aria-label="Dónde estás"></nav><button type="button" class="bur-icono" id="bur-aj" aria-label="Ajustes">${IC.ajustes}</button></div>
  <main class="bur-main" id="bur-main"><div class="bur-extra" id="bur-extra"></div><div class="bur-orbita" id="bur-orb" role="group"></div><p class="bur-pista" id="bur-pista" hidden></p><section class="bur-panel" id="bur-panel" tabindex="-1" aria-live="polite" hidden></section></main>
  <div class="bur-pie"><button type="button" class="bur-fija" id="bur-atras" aria-label="Atrás">${IC.atras}<span>Atrás</span></button>${window.IA_URL?`<button type="button" class="bur-fija preg" id="bur-ia" aria-label="Pregúntale a la guía">${IC.ia}<span>Pregunta</span></button>`:""}<button type="button" class="bur-fija prin" id="bur-inicio" aria-label="Inicio">${IC.inicio}<span>Inicio</span></button></div>`;
  document.body.appendChild(raiz);
  orb=raiz.querySelector("#bur-orb");
  aplicarTema();
  raiz.addEventListener("click",alClic);
  raiz.addEventListener("input",e=>{if(e.target.id==="bur-q"){BQ=e.target.value;pintar(false,true)}});
  raiz.addEventListener("pointerdown",e=>{if(e.target.closest("#bur-car"))carPausa=ahora()+12e3});
  orb.addEventListener("pointerdown",alBajar);
  orb.addEventListener("keydown",alTecla);
  document.addEventListener("keydown",e=>{if(e.key!=="Escape"||!activo()||raiz.hidden||(e.target.closest&&e.target.closest("input")))return;if(!iaEl.hidden||!menuEl.hidden||!sheet.hidden)return;if(atras()){e.preventDefault();enfocarCentro()}});
  window.addEventListener("resize",()=>{if(activo()&&!raiz.hidden)pintar(false)});
}
function aplicarTema(){let t="auto";try{t=localStorage.getItem(LS_TEMA)||"auto"}catch(e){}if(raiz){if(t==="auto")raiz.removeAttribute("data-tema");else raiz.setAttribute("data-tema",t)}}
function medidas(n){
  const W=Math.min(window.innerWidth-24,420);
  const s=n<=6?88:n<=9?80:78;
  const c=Math.round(W*(n>9?.32:.36));
  const R=W/2-s/2-4;
  const cap=Math.max(3,Math.floor(2*Math.PI*R/(s+6)));
  return {W,s,c,R,cap,rueda:n>cap};
}
function posicion(i,g){
  const paso=2*Math.PI/(g.rueda?g.cap:Math.max(1,hijosAct.length));
  const a=i*paso+rot;
  const ang=-Math.PI/2+a;
  const x=g.W/2+g.R*Math.cos(ang)-g.s/2,y=g.W/2+g.R*Math.sin(ang)-g.s/2;
  let op=1;
  if(g.rueda){const lo=-paso/2,hi=2*Math.PI-paso/2;if(a<lo||a>=hi)op=0;else{const d=Math.min(a-lo,hi-a);op=Math.max(0,Math.min(1,d/(paso*.6)))}}
  return {x,y,op,a};
}
function limitarRot(g){if(!g.rueda){rot=0;return}const paso=2*Math.PI/g.cap,min=-(hijosAct.length-g.cap)*paso;if(rot>0)rot=0;if(rot<min)rot=min}
function colocar(){
  if(!geo)return;limitarRot(geo);
  orb.querySelectorAll(".bur-hijo").forEach((el,i)=>{
    const p=posicion(i,geo);el.style.transform=`translate(${p.x}px,${p.y}px)`;el.style.opacity=p.op;
    const oculto=p.op<.35;el.style.pointerEvents=oculto?"none":"";const b=el.firstElementChild;b.tabIndex=oculto?-1:0;el.setAttribute("aria-hidden",oculto?"true":"false");
  });
}
function htmlBurbuja(h,i){
  const sel=h.k===hojaK&&h.panel;
  const cont=h.html||`${h.icHtml?`<span class="ic esc-ic">${h.icHtml}</span>`:h.ic?`<span class="ic">${h.ic}</span>`:""}<span class="et"${ajusteTexto(h.et)}>${esc(h.et||"")}</span>${h.sub?`<span class="sub">${esc(h.sub)}</span>`:""}`;
  const aria=(h.aria||[h.et,h.sub].filter(Boolean).join(", ")).replace(/\u00AD/g,"")+(h.ir?"":h.panel?(sel?", abierto":""):"");
  return `<div class="bur-hijo" style="width:${geo.s}px;height:${geo.s}px"><button type="button" class="bur-b${h.clase||""}${sel?" sel":""}" data-i="${i}" aria-label="${esc(aria)}"${h.panel?` aria-expanded="${sel?"true":"false"}" aria-controls="bur-panel"`:""}${h.accion&&/ on/.test(h.clase||"")?' aria-pressed="true"':h.accion?' aria-pressed="false"':""}>${cont}</button></div>`;
}
function ajusteTexto(t){
  const larga=Math.max(0,...String(t||"").split(/[\s\u00AD]+/).map(w=>w.length));
  const fs=Math.max(9,Math.min(12.5,(geo.s-14)/(larga*.6||1)));
  return fs<12.5?` style="font-size:${fs.toFixed(1)}px"`:"";
}
function nodoActual(){return construir(pila[pila.length-1])}
let firmaPintada="";
function pintar(anim,soloOrbita){
  if(!raiz||raiz.hidden)return;
  nodo=nodoActual();
  let hs=nodo.hijos();
  const cargandoH=hs===null;
  if(cargandoH){hs=[];if(nodo.cargar)nodo.cargar.then(()=>{if(activo()&&nodoActual().k===nodo.k)pintar(true)})}
  // Si no ha cambiado nada visible, no se toca (evita parpadeos en los refrescos de cada minuto)
  const firma=JSON.stringify([pila,hojaK,nodo.centro,hs.map(h=>[h.k,h.html,h.et,h.sub,h.clase]),window.innerWidth,cargandoH]);
  if(!anim&&firma===firmaPintada){if(hojaK)pintarPanel(false);return}
  firmaPintada=firma;
  const mismoNodo=hijosAct.length&&nodo.k===(orb.dataset.k||"");
  hijosAct=hs;
  geo=medidas(hs.length);
  if(!mismoNodo)rot=0;
  orb.dataset.k=nodo.k;
  orb.style.width=orb.style.height=geo.W+"px";
  orb.classList.toggle("rueda",geo.rueda);
  orb.setAttribute("aria-label",(nodo.aria||nodo.et||"")+": "+hs.length+" burbujas"+(geo.rueda?". Desliza en círculo o usa las flechas para ver más":""));
  const cpos=(geo.W-geo.c)/2;
  orb.innerHTML=`<div class="bur-aro" style="inset:${geo.s/2+4}px"></div><div class="bur-centro${cargandoH?" cargando":""}" style="width:${geo.c}px;height:${geo.c}px;left:${cpos}px;top:${cpos}px" role="heading" aria-level="1" tabindex="-1">${nodo.centro||`<b>${esc(nodo.et||"")}</b>`}</div>`+hs.map(htmlBurbuja).join("");
  const pista=raiz.querySelector("#bur-pista");
  if(!hs.length&&!cargandoH){pista.hidden=false;pista.textContent=nodo.vacio||"Nada por aquí."}
  else if(geo.rueda){pista.hidden=false;pista.textContent="Gira la rueda para ver las "+hs.length+" burbujas"}
  else pista.hidden=true;
  const ex=raiz.querySelector("#bur-extra");
  if(!soloOrbita){const h=nodo.extra?nodo.extra():"";if(ex.innerHTML!==h){const foco=document.activeElement&&document.activeElement.id==="bur-q";ex.innerHTML=h;if(foco){const q=raiz.querySelector("#bur-q");q.focus();q.setSelectionRange(q.value.length,q.value.length)}if(nodo.extra===carrusel)requestAnimationFrame(()=>irCarrusel(carIdx,false))}}
  if(anim&&!reducido()){
    const els=[...orb.querySelectorAll(".bur-hijo")];
    els.forEach(el=>{el.style.transform=`translate(${geo.W/2-geo.s/2}px,${geo.W/2-geo.s/2}px) scale(.3)`;el.style.opacity=0});
    orb.offsetWidth;
    els.forEach((el,i)=>{el.style.transition=`transform .5s cubic-bezier(.2,.85,.25,1) ${i*35}ms,opacity .5s cubic-bezier(.2,.85,.25,1) ${i*35}ms`});
    colocar();
    const fin=500+els.length*35;
    setTimeout(()=>els.forEach(el=>{el.style.transition=""}),fin+20);
  }else colocar();
  pintarMigas();
  if(!soloOrbita)pintarPanel(false);
  raiz.querySelector("#bur-atras").disabled=pila.length<2&&!hojaK;
  raiz.querySelector("#bur-inicio").disabled=pila.length<2;
}
function pintarMigas(){
  const el=raiz.querySelector("#bur-migas");
  const nodos=pila.map(construir);
  const N=nodos.length;
  el.innerHTML=nodos.map((n,i)=>{const solo=N>2&&i<N-2;return `${i?'<span class="bur-sep" aria-hidden="true">›</span>':""}<button type="button" class="bur-miga${solo?" solo":""}" data-miga="${i}"${i===N-1?' aria-current="page"':""} aria-label="${esc(n.aria||n.et||"")}"><i aria-hidden="true">${n.miniEsc&&hayEsc(n.miniEsc)?escudo(n.miniEsc,18):esc(String(n.mini||"").slice(0,3))}</i>${solo?"":`<span>${esc(n.et||"")}</span>`}</button>`}).join("");
  const ult=el.lastElementChild;if(ult&&ult.scrollIntoView)try{ult.scrollIntoView({block:"nearest",inline:"end"})}catch(e){}
}
let panelFirma="",panelTok=0;
function pintarPanel(enfocar){
  const pan=raiz.querySelector("#bur-panel");
  const h=hojaK&&(hojaK==="ajustes"?{k:"ajustes",et:"Ajustes",panel:panelAjustes}:hijosAct.find(x=>x.k===hojaK));
  if(!h||!h.panel){pan.hidden=true;pan.innerHTML="";panelFirma="";if(hojaK&&hojaK!=="ajustes")hojaK=null;return}
  const tok=++panelTok;
  const cab=`<h2><span>${esc(h.et)}${h.sub&&!/^(●|en directo)/.test(h.sub)?` <small style="color:var(--b-sec);font-weight:600;font-size:13px">${esc(h.sub)}</small>`:""}</span><button type="button" data-cerrar="1" aria-label="Cerrar panel">×</button></h2>`;
  const r=h.panel();
  const poner=html=>{if(tok!==panelTok)return;const full=cab+html;if(full===panelFirma)return;panelFirma=full;const y=raiz.querySelector("#bur-main").scrollTop;pan.innerHTML=full;pan.hidden=false;raiz.querySelector("#bur-main").scrollTop=y};
  if(r&&typeof r.then==="function"){if(enfocar||pan.hidden)poner(cargando);r.then(poner).catch(()=>poner('<p class="nota">No se ha podido cargar ahora mismo.</p>'))}
  else poner(r);
  if(enfocar){pan.hidden=false;requestAnimationFrame(()=>{try{pan.focus({preventScroll:true})}catch(e){}pan.scrollIntoView({block:"nearest",behavior:reducido()?"auto":"smooth"})})}
}

/* ---------- Navegación ---------- */
function ir(spec,desde){
  if(animando)return;
  sonido("abrir");
  const nueva=()=>{pila.push(spec);hojaK=null;rot=0;raiz.querySelector("#bur-main").scrollTop=0;pintar(true);enfocarCentro()};
  if(desde&&!reducido()){
    animando=true;
    const r=desde.getBoundingClientRect(),c=orb.querySelector(".bur-centro").getBoundingClientRect();
    const f=document.createElement("div");f.className="bur-fantasma";
    Object.assign(f.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px",transition:"all .26s cubic-bezier(.2,.85,.25,1)"});
    document.body.appendChild(f);
    orb.querySelectorAll(".bur-hijo").forEach(el=>{el.style.transition="opacity .2s";el.style.opacity=0});
    requestAnimationFrame(()=>Object.assign(f.style,{left:c.left+"px",top:c.top+"px",width:c.width+"px",height:c.height+"px"}));
    setTimeout(()=>{f.remove();animando=false;nueva()},270);
  }else nueva();
}
function enfocarCentro(){const a=document.activeElement;if(a&&a!==document.body&&raiz.contains(a)&&a.isConnected&&!orb.contains(a))return;const c=orb.querySelector(".bur-centro");if(c)try{c.focus({preventScroll:true})}catch(e){}}
function atras(){
  if(!activo()||!raiz||raiz.hidden)return false;
  if(hojaK){hojaK=null;sonido("atras");pintar(false);return true}
  if(pila.length>1){pila.pop();hojaK=null;sonido("atras");pintar(true);enfocarCentro();return true}
  return false;
}
function alClic(e){
  if(arrastre&&arrastre.movido){e.preventDefault();return}
  const t=e.target;
  const b=t.closest(".bur-b");
  if(b&&orb.contains(b)){
    const h=hijosAct[+b.dataset.i];if(!h)return;
    b.classList.add("pulsada");setTimeout(()=>b.classList.remove("pulsada"),160);
    if(h.ir){ir(h.ir,b);return}
    if(h.accion){h.accion();return}
    if(h.panel){sonido("hoja");hojaK=hojaK===h.k?null:h.k;pintar(false,true);pintarPanel(!!hojaK);orb.querySelectorAll(".bur-b").forEach((x,i)=>{const on=hijosAct[i]&&hijosAct[i].k===hojaK&&hijosAct[i].panel;x.classList.toggle("sel",!!on);if(hijosAct[i]&&hijosAct[i].panel)x.setAttribute("aria-expanded",String(!!on))});raiz.querySelector("#bur-atras").disabled=pila.length<2&&!hojaK;return}
    return;
  }
  const irA=t.closest("[data-ir]");
  if(irA){try{const s=JSON.parse(irA.dataset.ir);if(s[0]==="partido"&&pila[pila.length-1][0]==="partido"&&pila[pila.length-1][1]===s[1])return;ir(s,null)}catch(_){}return}
  const mg=t.closest("[data-miga]");
  if(mg){const i=+mg.dataset.miga;if(i<pila.length-1){pila=pila.slice(0,i+1);hojaK=null;sonido("atras");pintar(true);enfocarCentro()}return}
  if(t.closest("#bur-atras")){atras();return}
  if(t.closest("#bur-inicio")){if(pila.length>1||hojaK){pila=[["inicio"]];hojaK=null;sonido("atras");pintar(true)}return}
  if(t.closest("#bur-ia")){sonido("toque");abrirIA(nodo&&nodo.m||null);return}
  if(t.closest("#bur-aj")){sonido("hoja");hojaK=hojaK==="ajustes"?null:"ajustes";pintarPanel(true);return}
  if(t.closest("[data-cerrar]")){hojaK=null;sonido("atras");pintar(false);return}
  const ca=t.closest("[data-car]");if(ca){carPausa=ahora()+12e3;irCarrusel(+ca.dataset.car,true);return}
  const so=t.closest("[data-son]");if(so){SON=so.dataset.son==="si";try{localStorage.setItem(LS_SON,SON?"si":"no")}catch(_){}sonido("accion");pintarPanel(false);return}
  const te=t.closest("[data-tema]");if(te&&te.tagName==="BUTTON"){try{localStorage.setItem(LS_TEMA,te.dataset.tema)}catch(_){}aplicarTema();pintarPanel(false);return}
  if(t.closest("[data-menu]")){abrirMenu();return}
  if(t.closest("[data-clasico]")){activar(false);return}
}
function abrirIA(m){try{iaAbrir(m&&m._id?m:null)}catch(e){}}

/* Rueda: arrastre circular con umbral de 8 px e inercia (×0,93 por fotograma) */
function anguloDe(e){const r=orb.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))}
function alBajar(e){
  if(!geo||!geo.rueda||e.button>0)return;
  cancelAnimationFrame(rafInercia);vel=0;
  arrastre={x:e.clientX,y:e.clientY,a:anguloDe(e),movido:false,id:e.pointerId,ult:[]};
  const mover=ev=>{
    if(!arrastre)return;
    if(!arrastre.movido){if(Math.hypot(ev.clientX-arrastre.x,ev.clientY-arrastre.y)<8)return;arrastre.movido=true;try{orb.setPointerCapture(arrastre.id)}catch(_){}}
    const a=anguloDe(ev);let d=a-arrastre.a;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;
    arrastre.a=a;rot+=d;colocar();
    arrastre.ult.push([performance.now(),d]);if(arrastre.ult.length>5)arrastre.ult.shift();
    ev.preventDefault();
  };
  const soltar=()=>{
    window.removeEventListener("pointermove",mover);window.removeEventListener("pointerup",soltar);window.removeEventListener("pointercancel",soltar);
    if(!arrastre)return;
    const fue=arrastre.movido,u=arrastre.ult;
    if(fue&&u.length>1&&!reducido()){const dt=Math.max(1,u[u.length-1][0]-u[0][0]);vel=u.reduce((s,x)=>s+x[1],0)/dt*16.7;inercia()}
    setTimeout(()=>{arrastre=null},0);
    if(fue)sonido("toque");
  };
  window.addEventListener("pointermove",mover,{passive:false});window.addEventListener("pointerup",soltar);window.addEventListener("pointercancel",soltar);
}
function inercia(){
  cancelAnimationFrame(rafInercia);
  const paso=()=>{if(Math.abs(vel)<.0005){vel=0;return}rot+=vel;vel*=.93;const antes=rot;colocar();if(rot!==antes)vel=0;rafInercia=requestAnimationFrame(paso)};
  rafInercia=requestAnimationFrame(paso);
}
function alTecla(e){
  const b=e.target.closest(".bur-b");if(!b)return;
  const i=+b.dataset.i,n=hijosAct.length;let j=null;
  if(e.key==="ArrowRight"||e.key==="ArrowDown")j=Math.min(n-1,i+1);
  else if(e.key==="ArrowLeft"||e.key==="ArrowUp")j=Math.max(0,i-1);
  else if(e.key==="Home")j=0;else if(e.key==="End")j=n-1;
  if(j==null)return;
  e.preventDefault();
  if(geo.rueda){const paso=2*Math.PI/geo.cap,a=j*paso+rot;if(a<0)rot=-j*paso;else if(a>(geo.cap-1)*paso)rot=-(j-geo.cap+1)*paso;colocar()}
  const sig=orb.querySelector(`.bur-b[data-i="${j}"]`);if(sig){sig.tabIndex=0;sig.focus()}
}

/* ---------- Activar / desactivar el modo ---------- */
function activar(si){
  try{localStorage.setItem(LS_MODO,si?"burbujas":"clasico")}catch(e){}
  document.documentElement.classList.toggle("modo-bur",si);
  if(si){crearRaiz();raiz.hidden=false;try{cerrarMenu()}catch(e){}try{if(!sheet.hidden)close()}catch(e){}pintar(true)}
  else{if(raiz)raiz.hidden=true;try{render()}catch(e){}try{aviso("Diseño clásico. Puedes volver a las burbujas desde el menú.")}catch(e){}}
}
function refrescar(){if(activo()&&raiz&&!raiz.hidden&&!animando&&!(arrastre&&arrastre.movido)&&!vel)pintar(false)}
window.BUR={activo,activar,refrescar,atras,ir:s=>{if(activo()){crearRaiz();ir(s,null)}}};

// Atrás de Android, abrir un partido desde un aviso y el interruptor del menú clásico
const atras0=window.atras;
window.atras=()=>{if(!activo())return atras0();if(!iaEl.hidden||!menuEl.hidden||!sheet.hidden)return atras0();return atras()};
const abrir0=window.abrirPartido;
window.abrirPartido=id=>{if(!activo())return abrir0(id);crearRaiz();raiz.hidden=false;pila=[["inicio"],["partido",id]];hojaK=null;pintar(true)};
menuEl.addEventListener("change",e=>{if(e.target.id==="aj-bur"){activar(e.target.checked)}});
setInterval(()=>{if(!activo()||!raiz||raiz.hidden||document.hidden)return;if(todos().some(vivoM))refrescar()},15e3);

if(activo()){crearRaiz();raiz.hidden=false;document.documentElement.classList.add("modo-bur");pintar(true)}
})();
