// Base D1 compartida por las funciones. Las tablas se crean solas la primera vez.
let ready = false;

export async function getDb(env) {
  if (!env.DB) return null;
  if (!ready) {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS visitas (
        id TEXT PRIMARY KEY, codigo TEXT, inicio INTEGER, ultima INTEGER, pais TEXT, ciudad TEXT,
        dispositivo TEXT, origen TEXT, idioma TEXT, total INTEGER, datos TEXT)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS visitas_inicio ON visitas (inicio)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS enlaces (codigo TEXT PRIMARY KEY, empresa TEXT, creado INTEGER)"),
    ]);
    ready = true;
  }
  return env.DB;
}
