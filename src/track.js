// Estadisticas propias, sin cookies ni IP. Cada visita es una foto acumulada (tiempo por
// seccion, casos abiertos, acciones) que se reenvia entera: si un envio se pierde, el
// siguiente lo corrige. La recibe functions/api/visita.js.
import { getProgress } from "./state.js";

const KEY = "visita";
const OPT_OUT = "sin-estadisticas"; // lo activa el panel: asi no cuentan las visitas propias
const IDLE_MS = 60_000;             // sin actividad se deja de sumar tiempo
const RESEND_MS = 30_000;
const SECTIONS = ["inicio", "sobre-mi", "trabajo", "contacto"];

let visit = null;
let openCase = null;

export function trackCase(id) {
  openCase = id;
  if (visit) { add(visit.casos, id, 0); send(); }
  return () => { if (openCase === id) openCase = null; };
}

const add = (bag, key, n) => { bag[key] = (bag[key] || 0) + n; };

function send() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(visit));
  } catch { /* sin sessionStorage la visita vive hasta recargar */ }
  navigator.sendBeacon?.("/api/visita", JSON.stringify({ ...visit, idioma: document.documentElement.lang }));
}

function currentSection() {
  const name = SECTIONS[getProgress().section];
  // La trayectoria vive dentro de "Sobre mi", pero interesa medirla aparte.
  if (name === "sobre-mi") {
    const exp = document.querySelector(".exp");
    if (exp && exp.getBoundingClientRect().top < window.innerHeight * 0.5) return "trayectoria";
  }
  return name;
}

function referrer() {
  try {
    const host = new URL(document.referrer).hostname;
    return host === location.hostname ? "" : host;
  } catch { return ""; }
}

// ?r=codigo identifica a que empresa se le mando el link. Se borra de la barra para que
// no se copie al compartir la pagina.
function takeCode() {
  const url = new URL(location.href);
  const code = (url.searchParams.get("r") || "").toLowerCase();
  if (!code) return "";
  url.searchParams.delete("r");
  history.replaceState(history.state, "", url);
  return /^[a-z0-9]{4,12}$/.test(code) ? code : "";
}

export function startTracking() {
  const code = takeCode();
  if (import.meta.env.DEV || navigator.webdriver || navigator.globalPrivacyControl) return;
  try {
    if (localStorage.getItem(OPT_OUT)) return;
    visit = JSON.parse(sessionStorage.getItem(KEY));
  } catch { /* almacenamiento bloqueado */ }
  // Un link con otro codigo en la misma pestana es otra visita.
  if (!visit || (code && code !== visit.codigo)) {
    visit = { id: crypto.randomUUID(), codigo: code, origen: referrer(), secciones: {}, casos: {}, acciones: {} };
  }

  let lastActive = Date.now();
  let lastTick = Date.now();
  let lastSend = Date.now();
  const active = () => { lastActive = Date.now(); };
  for (const ev of ["pointermove", "pointerdown", "keydown", "scroll", "touchmove"]) {
    window.addEventListener(ev, active, { passive: true });
  }

  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(now - lastTick, 2000);
    lastTick = now;
    if (document.hidden || now - lastActive > IDLE_MS) return;
    if (openCase) add(visit.casos, openCase, dt);
    else add(visit.secciones, currentSection(), dt);
    if (now - lastSend > RESEND_MS) { lastSend = now; send(); }
  }, 1000);

  // Los links y botones que interesan llevan data-track="accion".
  document.addEventListener("click", (e) => {
    const el = e.target.closest?.("[data-track]");
    if (el) { add(visit.acciones, el.dataset.track, 1); send(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) send(); });
  send();
}
