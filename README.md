# Conti a voce

App web per segnare spese e guadagni a voce. Si installa sull'iPhone da Safari con "Aggiungi alla schermata Home".

- `index.html`: l'app
- `config.js`: URL e chiave pubblica di Supabase
- `supabase/schema.sql`: tabelle e regole di sicurezza (da eseguire una volta nel SQL Editor)
- `supabase/functions/capisci`: funzione AI (richiede il secret `ANTHROPIC_API_KEY`)
