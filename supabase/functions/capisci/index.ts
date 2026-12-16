// Supabase Edge Function "capisci": trasforma la frase dettata in movimenti.
// Richiede il secret ANTHROPIC_API_KEY (Edge Functions > Secrets).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // solo utenti con accesso all'app
    const auth = req.headers.get("Authorization") ?? "";
    const who = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
    });
    if (!who.ok) {
      return new Response(JSON.stringify({ error: "non autorizzato" }), { status: 401, headers: { ...cors, "content-type": "application/json" } });
    }
    const { text, today, wd, cats } = await req.json();
    if (!text || typeof text !== "string") throw new Error("testo mancante");
    const prompt = `Sei il contabile personale di un ragazzo italiano che detta spese e guadagni a voce, in modo informale (es. "bro, ho preso il panzerotto, 20 euro").
Dalla frase estrai OGNI movimento di denaro. Oggi è ${wd} ${today}.
Regole:
- tipo: "spesa" se ha pagato/comprato/speso, "entrata" se ha guadagnato/incassato/ricevuto soldi.
- importo: numero in euro, positivo. Interpreta anche i numeri scritti a parole.
- desc: descrizione breve e pulita in italiano (max 50 caratteri), senza "bro", "uhm" e intercalari. Es. "Panzerotto in pizzeria", "Capo da Ronix", "Lavoro sito".
- cat: preferibilmente una tra ${JSON.stringify(cats)}. Se la frase inizia con una categoria (es. "cibo 20", "macchina 30", "software 12") usa quella. Se nessuna va bene, inventa una categoria nuova breve (1-2 parole, iniziale maiuscola, es. "Palestra", "Regali"). Per le entrate da lavoro usa "Lavoro".
- data: YYYY-MM-DD; oggi, salvo che dica ieri, l'altro ieri, sabato scorso ecc.
Se non c'è nessun importo restituisci items vuoto.
Rispondi SOLO con JSON valido, senza altro testo: {"items":[{"tipo":"spesa","importo":20,"desc":"...","cat":"...","data":"${today}"}]}
Frase: """${text.slice(0, 1500)}"""`;
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "",
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 800, messages: [{ role: "user", content: prompt }] }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message ?? "errore AI");
    const out = (j.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
    const json = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    return new Response(JSON.stringify(json), { headers: { ...cors, "content-type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message ?? e) }), {
      status: 400, headers: { ...cors, "content-type": "application/json" },
    });
  }
});
