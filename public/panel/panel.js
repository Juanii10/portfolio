// Panel privado de visitas. Los datos salen de functions/api/panel.js.
// Todo lo que viene de la base se escribe con textContent, nunca como HTML.
const KEY = "panel-clave";
const $ = (id) => document.getElementById(id);
const SECCIONES = { inicio: "Inicio", "sobre-mi": "Sobre mí", trayectoria: "Trayectoria", trabajo: "Trabajo", contacto: "Contacto" };
const CASOS = { nula: "Nula", ticketing: "Ticketing distribuido", battle: "Battle City", forja: "Forja", jaz: "Jazmín B." };
const ACCIONES = { cv: "CV", mail: "Mail", whatsapp: "WhatsApp", linkedin: "LinkedIn", github: "GitHub", demo: "Demo", codigo: "Código" };

let data = { visitas: [], enlaces: [] };
let request = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const sum = (bag) => Object.values(bag).reduce((a, b) => a + b, 0);
const caseName = (id) => CASOS[id] ?? id;
function actionName(key) {
  const [kind, id] = key.split(":");
  return [ACCIONES[kind] ?? kind, id && caseName(id)].filter(Boolean).join(" de ");
}
function time(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}
const company = (code) => (code ? data.enlaces.find((e) => e.codigo === code)?.empresa ?? code : "");

async function api(method = "GET", query = "", body) {
  const res = await fetch(`/api/panel${query}`, {
    method,
    headers: { Authorization: `Bearer ${encodeURIComponent(localStorage.getItem(KEY) || "")}` },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401) { showLogin("Clave incorrecta"); throw new Error("clave"); }
  if (res.status === 503) throw new Error("Falta configurar DB o PANEL_CLAVE en Cloudflare");
  if (!res.ok) throw new Error("No se pudo completar la operación");
  return res.json();
}

function showLogin(message = "") {
  localStorage.removeItem(KEY);
  $("app").hidden = true;
  $("login").hidden = false;
  $("login-error").textContent = message;
  $("clave").focus();
}

async function load() {
  const mine = ++request;
  $("datos").classList.add("is-loading");
  try {
    const fresh = await api("GET", `?dias=${$("dias").value}`);
    if (mine !== request) return; // ya se pidio otro periodo
    data = fresh;
    localStorage.setItem("sin-estadisticas", "1"); // las visitas propias no cuentan
    $("error").textContent = "";
    $("login").hidden = true;
    $("app").hidden = false;
    renderFilter();
    render();
    renderLinks();
  } catch (e) {
    if (e.message !== "clave") {
      const target = $("app").hidden ? "login" : "app";
      $("login").hidden = target !== "login";
      $(target === "login" ? "login-error" : "error").textContent = e.message;
    }
  } finally {
    if (mine === request) $("datos").classList.remove("is-loading");
  }
}

// Una accion que falla avisa en pantalla en vez de perderse en la consola.
async function run(action) {
  try { await action(); await load(); } catch (e) { if (e.message !== "clave") $("error").textContent = e.message; }
}

function renderFilter() {
  const select = $("empresa");
  const current = select.value;
  select.replaceChildren(
    new Option("Todas las visitas", ""),
    new Option("Sin link de empresa", "-"),
    ...data.enlaces.map((e) => new Option(e.empresa, e.codigo)),
  );
  select.value = [...select.options].some((o) => o.value === current) ? current : "";
}

function bars(id, rows, format) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  $(id).replaceChildren(...(rows.length
    ? rows.map(([name, value]) => {
      const bar = el("i");
      bar.style.width = `${(value / max) * 100}%`;
      return el("li", {}, el("span", { textContent: name }), el("b", { textContent: format(value) }), bar);
    })
    : [el("li", { className: "vacio", textContent: "Sin datos" })]));
}

function renderDays(visits) {
  const days = Number($("dias").value);
  const step = days > 90 ? 7 : 1;
  $("por-dia-t").textContent = step === 7 ? "Visitas por semana" : "Visitas por día";
  const count = Math.ceil(days / step);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - count * step + 1);
  const label = (d) => d.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
  const buckets = Array.from({ length: count }, (_, i) => {
    const from = new Date(start); from.setDate(from.getDate() + i * step);
    const to = new Date(from); to.setDate(to.getDate() + step);
    return { from, n: visits.filter((v) => v.inicio >= from && v.inicio < to).length };
  });
  const max = Math.max(...buckets.map((b) => b.n), 1);
  const chart = el("div", { className: "chart" }, ...buckets.map((b) => {
    const bar = el("i");
    bar.style.height = `${(b.n / max) * 100}%`;
    const text = `${b.n} ${b.n === 1 ? "visita" : "visitas"}, ${label(b.from)}`;
    const col = el("button", { type: "button" }, bar);
    col.setAttribute("aria-label", text);
    const show = () => {
      const r = bar.getBoundingClientRect();
      const tip = $("tip");
      tip.textContent = text;
      tip.hidden = false;
      const half = tip.offsetWidth / 2 + 8;
      tip.style.left = `${Math.min(Math.max(r.left + r.width / 2, half), innerWidth - half)}px`;
      tip.style.top = `${r.top}px`;
    };
    const hide = () => { $("tip").hidden = true; };
    col.onpointerenter = col.onfocus = show;
    col.onpointerleave = col.onblur = hide;
    return col;
  }));
  $("por-dia").replaceChildren(chart, el("div", { className: "eje" },
    el("span", { textContent: label(buckets[0].from) }),
    el("span", { textContent: `Máximo: ${Math.max(...buckets.map((b) => b.n))}` }),
    el("span", { textContent: label(buckets.at(-1).from) })));
}

function render() {
  const filter = $("empresa").value;
  const visits = data.visitas.filter((v) => !filter || (filter === "-" ? !v.codigo : v.codigo === filter));
  const n = visits.length;
  const did = (...kinds) => visits.filter((v) => kinds.some((k) => v.datos.acciones[k])).length;

  $("cifras").replaceChildren(...[
    ["Visitas", n],
    ["Tiempo medio", n ? time(visits.reduce((a, v) => a + v.total, 0) / n) : "0 s"],
    ["Abrieron un proyecto", visits.filter((v) => Object.keys(v.datos.casos).length).length],
    ["Bajaron el CV", did("cv")],
    ["Tocaron mail o WhatsApp", did("mail", "whatsapp")],
  ].map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v }))));

  renderDays(visits);

  bars("secciones", n ? Object.entries(SECCIONES).map(([k, name]) =>
    [name, visits.reduce((a, v) => a + (v.datos.secciones[k] || 0), 0) / n]) : [], time);

  const count = (field, value) => {
    const out = {};
    for (const v of visits) for (const [k, x] of Object.entries(v.datos[field])) out[k] = (out[k] || 0) + value(x);
    return Object.entries(out).sort((a, b) => b[1] - a[1]);
  };
  bars("casos", count("casos", () => 1).map(([k, x]) => [caseName(k), x]), String);
  bars("acciones", count("acciones", (x) => x).map(([k, x]) => [actionName(k), x]), String);

  $("visitas").replaceChildren(...(n ? visits.map((v) => {
    const route = [
      ...Object.entries(SECCIONES).filter(([k]) => v.datos.secciones[k]).map(([k, name]) => `${name} ${time(v.datos.secciones[k])}`),
      ...Object.entries(v.datos.casos).map(([k, ms]) => `${caseName(k)} ${time(ms)}`),
      ...Object.keys(v.datos.acciones).map(actionName),
    ];
    const who = [company(v.codigo), v.origen, [v.ciudad, v.pais].filter(Boolean).join(", "), v.dispositivo].filter(Boolean);
    return el("li", {},
      el("div", {}, el("strong", { textContent: who.join(" · ") }), el("p", { textContent: route.join(" · ") })),
      el("time", { textContent: new Date(v.inicio).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) }),
      el("button", {
        textContent: "Borrar",
        onclick: () => confirm("¿Borrar esta visita?") && run(() => api("DELETE", `?visita=${v.id}`)),
      }));
  }) : [el("li", { className: "vacio", textContent: "Sin visitas" })]));
}

function renderLinks() {
  $("enlaces").replaceChildren(...data.enlaces.map((e) => {
    const url = `${location.origin}/?r=${e.codigo}`;
    const copy = el("button", { textContent: "Copiar" });
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = "Copiado"; } catch { prompt("Link", url); }
      setTimeout(() => { copy.textContent = "Copiar"; }, 1500);
    };
    return el("li", {},
      el("div", {}, el("strong", { textContent: e.empresa }), el("code", { textContent: url })),
      copy,
      el("button", {
        textContent: "Borrar",
        onclick: () => confirm(`¿Borrar el link de ${e.empresa}?`) && run(() => api("DELETE", `?enlace=${e.codigo}`)),
      }));
  }));
}

$("login").onsubmit = (e) => {
  e.preventDefault();
  localStorage.setItem(KEY, $("clave").value);
  $("clave").value = "";
  load();
};
$("salir").onclick = () => showLogin();
$("dias").onchange = load;
$("empresa").onchange = render;
$("nuevo").onsubmit = (e) => {
  e.preventDefault();
  const empresa = $("nombre").value;
  run(async () => { await api("POST", "", { empresa }); $("nombre").value = ""; });
};

if (localStorage.getItem(KEY)) load(); else showLogin();
