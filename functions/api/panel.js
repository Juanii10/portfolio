// API privada del panel (public/panel). Pide la clave en Authorization: Bearer.
// Necesita el secreto PANEL_CLAVE y la base DB configurados en Cloudflare Pages.
import { getDb } from "../_db.js";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // sin caracteres que se confunden
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const hash = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

// Compara los hashes completos para no filtrar por tiempo cuanto de la clave es correcto.
async function allowed(request, env) {
  const [a, b] = await Promise.all([hash(request.headers.get("authorization") || ""), hash(`Bearer ${encodeURIComponent(env.PANEL_CLAVE)}`)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

export async function onRequest({ request, env }) {
  if (!env.PANEL_CLAVE || !env.DB) return json({ error: "config" }, 503);
  if (!(await allowed(request, env))) return json({ error: "clave" }, 401);
  const db = await getDb(env);

  if (request.method === "GET") {
    const dias = Math.min(Math.max(Number(new URL(request.url).searchParams.get("dias")) || 30, 1), 3650);
    const [visitas, enlaces] = await db.batch([
      db.prepare("SELECT * FROM visitas WHERE inicio >= ? ORDER BY inicio DESC LIMIT 2000").bind(Date.now() - dias * 86400000),
      db.prepare("SELECT * FROM enlaces ORDER BY creado DESC"),
    ]);
    return json({
      visitas: visitas.results.map((v) => ({ ...v, datos: JSON.parse(v.datos) })),
      enlaces: enlaces.results,
    });
  }

  if (request.method === "POST") {
    const { empresa } = await request.json().catch(() => ({}));
    const nombre = String(empresa || "").trim().slice(0, 80);
    if (!nombre) return json({ error: "empresa" }, 400);
    const codigo = [...crypto.getRandomValues(new Uint8Array(6))].map((n) => ALPHABET[n % ALPHABET.length]).join("");
    await db.prepare("INSERT INTO enlaces (codigo, empresa, creado) VALUES (?, ?, ?)").bind(codigo, nombre, Date.now()).run();
    return json({ codigo }, 201);
  }

  if (request.method === "DELETE") {
    const q = new URL(request.url).searchParams;
    if (q.has("visita")) await db.prepare("DELETE FROM visitas WHERE id = ?").bind(q.get("visita")).run();
    if (q.has("enlace")) await db.prepare("DELETE FROM enlaces WHERE codigo = ?").bind(q.get("enlace")).run();
    return json({ ok: true });
  }
  return json({ error: "metodo" }, 405);
}
