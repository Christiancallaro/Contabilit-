// Supabase Edge Function "chiedi": risponde a voce (Siri / Comandi Rapidi) alle domande sui conti.
// Chiamata: POST {"k":"<chiave personale>","q":"quanto ho speso in cibo"}  oppure GET ?k=...&q=...
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const txt = (s: string, status = 200) =>
  new Response(s, { status, headers: { ...cors, "content-type": "text/plain; charset=utf-8" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const rest = (path: string) =>
  fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: SR, Authorization: `Bearer ${SR}` } }).then((r) => r.json());

const norm = (x: string) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const STOP = new Set(("quanto quanta quanti quante ho abbiamo hai ha guadagnato guadagnati guadagnata incassato incassati preso presi ricevuto ricevuti " +
  "speso spesi spesa spese pagato pagati comprato fatto fatti dato in totale tot somma soldi euro da dal dalla dallo dai dagli dalle di del della dello dei degli delle " +
  "per con a al alla allo ai agli alle su sul sulla il lo la i gli le un uno una e ed che mi me tutto tutti totali finora fino ora adesso quest questo questa " +
  "mese anno oggi ieri settimana scorsa scorso giorno giornata sempre lavoro lavori bro fra dimmi fammi sapere vedere calcola calcolami fai fare mostra elenco lista ce c tra quel quello quella " +
  "siri conti ehi hey ok quanto'").split(" "));
const pad = (n: number) => String(n).padStart(2, "0");
const dkey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const euro = (n: number) => {
  const s = Math.abs(n).toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return (n < 0 ? "meno " : "") + s + " euro";
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const u = new URL(req.url);
  let k = u.searchParams.get("k") ?? "", q = u.searchParams.get("q") ?? "";
  if (req.method === "POST") {
    try {
      const b = await req.json();
      k = b.k ?? k;
      q = b.q ?? q;
    } catch { /* corpo vuoto */ }
  }
  if (!k || k.length < 20) return txt("Chiave mancante. Ricopia il link da Collega Siri nell'app.", 401);
  const t = await rest(`siri_tokens?token=eq.${encodeURIComponent(k)}&select=user_id`);
  const uid = Array.isArray(t) && t[0]?.user_id;
  if (!uid) return txt("Chiave non valida. Ricopia il link da Collega Siri nell'app.", 401);
  if (!q.trim()) return txt("Non ho sentito la domanda.");

  // ora italiana
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Rome" }));
  const low = norm(q);
  const tipo = /guadagn|incass|entrat|ricevut|pagato da|mi ha(nno)? (dato|pagato)|lavor/.test(low) ? "entrata"
    : /spes|pagat|comprat|uscit/.test(low) ? "spesa" : null;
  let from: string | null = null, to: string | null = null, lab = "in totale";
  if (/mese scorso|scorso mese/.test(low)) { from = dkey(new Date(now.getFullYear(), now.getMonth() - 1, 1)); to = dkey(new Date(now.getFullYear(), now.getMonth(), 0)); lab = "il mese scorso"; }
  else if (/settimana scorsa|scorsa settimana/.test(low)) { const m = new Date(now); m.setDate(m.getDate() - ((m.getDay() + 6) % 7) - 7); const e = new Date(m); e.setDate(m.getDate() + 6); from = dkey(m); to = dkey(e); lab = "la settimana scorsa"; }
  else if (/\bmese\b/.test(low)) { from = dkey(new Date(now.getFullYear(), now.getMonth(), 1)); lab = "questo mese"; }
  else if (/\banno\b/.test(low)) { from = `${now.getFullYear()}-01-01`; lab = "quest'anno"; }
  else if (/settimana/.test(low)) { const m = new Date(now); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); from = dkey(m); lab = "questa settimana"; }
  else if (/\bieri\b/.test(low)) { from = to = dkey(new Date(now.getTime() - 864e5)); lab = "ieri"; }
  else if (/\boggi\b|\bgiorno\b|giornat/.test(low)) { from = to = dkey(now); lab = "oggi"; }

  const rows: { tipo: string; importo: number; descr: string; cat: string; data: string }[] =
    await rest(`movimenti?user_id=eq.${uid}&select=tipo,importo,descr,cat,data&limit=10000`);
  const words = low.replace(/[^a-z0-9' ]/g, " ").split(/\s+/).map((w) => w.replace(/^[a-z]'/, "")).filter((w) => w.length >= 3 && !STOP.has(w));
  const hay = (r: { descr: string; cat: string }) => norm(r.descr + " " + r.cat);
  const pool = rows.filter((r) => (!tipo || r.tipo === tipo) && (!from || r.data >= from) && (!to || r.data <= to));
  let hits = words.length ? pool.filter((r) => words.every((w) => hay(r).includes(w))) : pool;
  if (words.length && !hits.length) hits = pool.filter((r) => words.some((w) => hay(r).includes(w)));
  const sum = (t: string) => hits.filter((r) => r.tipo === t).reduce((s, r) => s + Number(r.importo), 0);
  const tin = sum("entrata"), tout = sum("spesa");
  const chi = words.length ? " per " + words.join(" ") : "";
  if (!hits.length) return txt(`Non trovo movimenti${chi} ${lab}.`);
  const n = hits.length, mov = n === 1 ? "un movimento" : `${n} movimenti`;
  if (tipo === "entrata") return txt(`${lab.charAt(0).toUpperCase() + lab.slice(1)}${chi} hai guadagnato ${euro(tin)}, in ${mov}.`);
  if (tipo === "spesa") return txt(`${lab.charAt(0).toUpperCase() + lab.slice(1)}${chi} hai speso ${euro(tout)}, in ${mov}.`);
  return txt(`${lab.charAt(0).toUpperCase() + lab.slice(1)}${chi}: entrate ${euro(tin)}, uscite ${euro(tout)}, saldo ${euro(tin - tout)}.`);
});
