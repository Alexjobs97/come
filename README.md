# Ricettario

Il tuo ricettario personale: gratis, in italiano, sincronizzato tra i vostri dispositivi e visibile solo a voi due.

Cosa fa: ricette con tag (cucina, portata, difficoltà, veloci), ricerca con connettori logici («pasta o riso, patate, no carne»), aggiunta da link o da testo incollato, dosi interattive (anche «ho solo 100 g di farina»), valori nutrizionali, dispensa, «cosa cucino», lista della spesa, modalità «cucina ora» con timer e lettura ad alta voce, note, condivisione come testo, backup.

## Come funziona (e perché è gratis)

- **App**: pagina statica ospitata su **GitHub Pages** (gratis).
- **Dati e sincronizzazione**: **Supabase**, piano gratuito. Solo le email che scrivi tu nella tabella `members` possono leggere e scrivere; per tutti gli altri l'archivio è vuoto e inaccessibile.
- **Offline**: ogni dispositivo tiene una copia locale e si sincronizza appena c'è rete.
- **Foto di frigo e scontrini** (facoltativo): chiave gratuita di Google Gemini, da incollare in Impostazioni. Gli scontrini si leggono anche senza chiave, con un OCR integrato meno preciso.

## Installazione, passo per passo (circa 20 minuti)

### 1. GitHub
1. Crea un repository **nuovo** su GitHub (può essere privato) e carica tutti i file di questa cartella (`git push`, oppure «Add file → Upload files»).
2. Vai in **Settings → Pages** e, sotto *Build and deployment → Source*, scegli **GitHub Actions**.
3. Ad ogni push sul ramo `main` l'app viene compilata e pubblicata; l'indirizzo compare in Settings → Pages.

### 2. Supabase
Ti consiglio un progetto **nuovo**: il piano gratuito ne permette due. Se riusi quello del vecchio Heirloom, le sue vecchie tabelle restano aperte a chiunque abbia la chiave pubblica; in quel caso eliminale.

1. Su supabase.com crea un progetto (regione UE).
2. **SQL Editor → New query**: apri `supabase/schema.sql`, **sostituisci le due email** (la tua e quella della tua ragazza) e premi *Run*. Si può rieseguire senza danni.
3. **Authentication → Providers → Email**: lascia attivo **Confirm email**.
4. **Project Settings → API**: copia *Project URL* e la chiave *anon / publishable*.
5. Passale all'app, a scelta:
   - in GitHub: **Settings → Secrets and variables → Actions → Variables**, crea `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; oppure
   - scrivile in `src/config.ts`.
   La chiave anon è pensata per stare nel browser: la protezione vera sono login + regole `RLS` dello schema.
6. Apri l'app, scegli **Prima volta qui** e crea l'account con la tua email; lo stesso fa la tua ragazza con la sua. Conferma le email.
7. **Dopo che avete entrambi l'account**: Authentication → Sign In / Providers → disattiva *Allow new users to sign up*. Anche senza, chi non è in `members` non vede nulla, ma così è ancora più chiuso.

### 3. Importazione da link (consigliato)
Molti siti non permettono di scaricare le pagine direttamente dal browser. Una piccola funzione di Supabase lo fa per te (gratis, solo per i membri):

```bash
npm i -g supabase
supabase login
supabase link --project-ref IL-TUO-PROJECT-REF
supabase functions deploy fetch-recipe
```

Senza questo passaggio l'app prova con due servizi pubblici di appoggio, meno affidabili. Incollare il testo funziona sempre.

### 4. Evitare la pausa del progetto gratuito
Supabase mette in pausa i progetti gratuiti dopo circa 7 giorni senza attività. Il file `.github/workflows/keep-alive.yml` lo evita: in Settings → Secrets and variables → Actions → **Secrets** crea `SUPABASE_URL` e `SUPABASE_ANON_KEY` (gli stessi valori di prima).

### 5. Chiave Gemini (facoltativa)
Su aistudio.google.com → *Get API key* (gratis). Incollala in **Impostazioni → Foto di frigo e scontrini**. Resta nel tuo account e serve solo per le foto.

## Sul telefono
Apri l'indirizzo dell'app e scegli **Aggiungi a schermata Home** (iPhone: Condividi → Aggiungi alla schermata Home; Android: menu ⋮ → Installa app).

## Sviluppo

```bash
npm install
npm run dev      # sviluppo
npm test         # test della logica (61)
npm run build    # compila in dist/
```

## Limiti da conoscere
- Se la stessa ricetta viene modificata contemporaneamente su due dispositivi, vince la modifica più recente.
- I valori nutrizionali sono stime calcolate da un dizionario di circa 260 ingredienti: gli ingredienti sconosciuti non contano (l'app te lo dice) e puoi aggiungerli in Impostazioni.
- I limiti gratuiti di Supabase (500 MB di database) bastano per migliaia di ricette; le foto vengono ridotte prima del salvataggio.
- La lettura ad alta voce e i comandi vocali dipendono dalle voci italiane del dispositivo; i comandi vocali funzionano solo nei browser che li supportano (Chrome, Android, Safari recente).
- Non ho potuto provare la sincronizzazione con il tuo progetto Supabase reale: lo schema SQL è stato verificato su un Postgres locale, ma il primo accesso dal tuo account è il vero collaudo.
