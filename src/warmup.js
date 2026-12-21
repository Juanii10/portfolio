// Despierta los demos con backend gratuito (Render + Neon) mientras el visitante
// mira el portfolio, para que NULA abra rapido al hacer clic.
const TARGETS = [
  "https://nula.onrender.com/api/health?db=1",
  "https://nula-one.vercel.app/",
];
const KEY = "warmup-at";
const EVERY_MS = 4 * 60 * 1000;

export function warmUpDemos() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < EVERY_MS) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {}
  for (const url of TARGETS) fetch(url, { mode: "no-cors", cache: "no-store", keepalive: true }).catch(() => {});
}
