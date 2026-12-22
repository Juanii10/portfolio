// POST /api/visita: guarda la foto acumulada de una visita (ver src/track.js).
// Es publico, asi que todo lo que llega se valida. No se guardan IP ni user-agent.
import { getDb } from "../_db.js";

const BOTS = /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit|whatsapp/i;
const MAX_MS = 6 * 3600 * 1000;
const done = () => new Response(null, { status: 204 });

const matching = (value, pattern) => (typeof value === "string" && pattern.test(value) ? value : "");

function cleanBag(bag, max) {
  const out = {};
  for (const [k, v] of Object.entries(bag && typeof bag === "object" ? bag : {}).slice(0, 20)) {
    if (/^[a-z0-9:-]{1,40}$/.test(k) && Number.isFinite(v)) out[k] = Math.round(Math.min(Math.max(v, 0), max));
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  const ua = request.headers.get("user-agent") || "";
  if (request.headers.get("origin") !== new URL(request.url).origin || BOTS.test(ua)) return done();

  const text = await request.text();
  if (text.length > 4000) return done();
  let v;
  try { v = JSON.parse(text); } catch { return done(); }
  if (!matching(v?.id, /^[0-9a-f-]{36}$/)) return done();

  const db = await getDb(env);
  if (!db) return done();

  const datos = { secciones: cleanBag(v.secciones, MAX_MS), casos: cleanBag(v.casos, MAX_MS), acciones: cleanBag(v.acciones, 100) };
  const total = [...Object.values(datos.secciones), ...Object.values(datos.casos)].reduce((a, b) => a + b, 0);
  const now = Date.now();
  // Los envios pueden llegar desordenados: una foto mas vieja no pisa a una mas nueva.
  await db.prepare(`INSERT INTO visitas (id, codigo, inicio, ultima, pais, ciudad, dispositivo, origen, idioma, total, datos)
      VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
      ON CONFLICT (id) DO UPDATE SET ultima = ?3, idioma = ?8, total = ?9, datos = ?10 WHERE ?9 >= visitas.total`)
    .bind(
      v.id,
      matching(v.codigo, /^[a-z0-9]{4,12}$/),
      now,
      request.cf?.country || "",
      request.cf?.city || "",
      /Mobi|Android|iPhone|iPad/i.test(ua) ? "celular" : "computadora",
      matching(v.origen, /^[a-z0-9.-]{1,80}$/i),
      v.idioma === "en" ? "en" : "es",
      total,
      JSON.stringify(datos),
    ).run();
  return done();
}
