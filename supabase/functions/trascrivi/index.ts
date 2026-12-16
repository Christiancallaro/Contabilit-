// Supabase Edge Function "trascrivi": voce -> testo con Whisper.
// Usa il secret GROQ_API_KEY (Groq, whisper-large-v3) oppure OPENAI_API_KEY (OpenAI).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const who = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: { Authorization: req.headers.get("Authorization") ?? "", apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
  });
  if (!who.ok) return json({ error: "non autorizzato" }, 401);
  const groq = Deno.env.get("GROQ_API_KEY"), openai = Deno.env.get("OPENAI_API_KEY");
  if ((req.headers.get("content-type") ?? "").includes("application/json")) {
    return json({ ok: !!(groq || openai) }); // controllo disponibilità
  }
  if (!groq && !openai) return json({ error: "nessuna chiave per la voce" }, 501);
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 800) return json({ text: "" });
    const out = new FormData();
    out.append("file", file, file.name || "voce.m4a");
    out.append("model", groq ? "whisper-large-v3" : "whisper-1");
    out.append("language", "it");
    out.append("temperature", "0");
    out.append("prompt", "Spese e guadagni in euro: ho speso, ho pagato, ho guadagnato, pizzeria, panzerotto, benzina, macelleria, Ronix, software.");
    const r = await fetch(groq ? "https://api.groq.com/openai/v1/audio/transcriptions" : "https://api.openai.com/v1/audio/transcriptions", {
      method: "POST", headers: { Authorization: `Bearer ${groq ?? openai}` }, body: out,
    });
    const j = await r.json();
    if (!r.ok) return json({ error: j?.error?.message ?? "errore trascrizione" }, 502);
    return json({ text: String(j.text ?? "").trim() });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
