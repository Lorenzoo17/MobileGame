# Tocca a te

Minigiochi asincroni tra amici: gruppi privati, una sfida al giorno, classifica settimanale.
("Tocca a te" è un nome provvisorio.)

## Comandi

Su PowerShell usa `npm.cmd` al posto di `npm`.

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia app (porta 5173) e API (porta 3001) insieme |
| `npm test` | Esegue i test del server |
| `npm run build` | Controlla i tipi e compila l'app in `dist`, con le copie compresse dei file per i telefoni |
| `npm start` | Avvia la versione compilata su http://localhost:3001 |
| `npm run demo -- tua@email.it` | Crea un gruppo con 4 amici finti: oggi giocano in due. Rilancialo per far giocare gli altri |

I dati stanno in `data/app.db`. Per ripartire da zero, ferma il server e cancella la cartella `data`.

## Accesso

Si entra con la propria email e un codice di 6 cifre, senza password. La prima volta l'account nasce da solo.

- **In sviluppo** non parte nessuna email: il codice compare nel terminale dove gira `npm run dev`, alla riga `>>> Codice per …`.
- **Per spedire davvero** copia `.env.example` in `.env`, scrivi i dati del tuo servizio di posta e riavvia il server.
- `npm start` senza `SMTP_URL` non parte, così non si pubblica per sbaglio un'app in cui nessuno può entrare. Per provarla in locale scrivi `SMTP_URL=console` in `.env`.

Il codice vale 10 minuti, una volta sola, con 5 tentativi. Ogni indirizzo può riceverne uno al minuto e 5 all'ora, senza contare quelli già usati. Su un telefono si resta dentro per 90 giorni, a meno di uscire.

L'email è privata. Il nome appartiene al gruppo: è unico lì dentro e può essere diverso negli altri gruppi.

## Profilo e account

- **Profilo** (dalla Home o da un gruppo, toccando il proprio personaggio): giorni di fila in corso, partite, vittorie, partite perfette, la stagione, le medaglie e, in fondo, record di ogni gioco, podi di fine mese e ultime 30 partite. Aperto da un gruppo ne prende il colore, il nome che si ha lì e la sua stagione. Con la matita si cambiano nome (uno per gruppo) e personaggio (lo stesso ovunque). Una giornata conta come vinta solo a sfida chiusa e con almeno un amico in gara.
- **Profilo di un amico** (nella scheda Amici, toccando un nome): le stesse voci, ma solo dai gruppi che avete in comune. Nomi e risultati di altri gruppi non arrivano mai a chi guarda.
- **Benvenuto**: al primo accesso quattro schermate spiegano bancone, sfida del giorno, gettoni e stagione. Si vedono una volta sola (il server lo ricorda, quindi vale su ogni telefono); chi arriva da un invito prima entra nel gruppo. Si rivedono da Impostazioni → Come si gioca → «Rivedi come funziona».
- **Medaglie** (nel profilo, anche in quello degli amici): undici traguardi personali, da "Prima partita" a "Re del mese", con quanto manca a quelli non ancora presi. Le soglie stanno in `shared/achievements.ts`.
- **Traguardi del bancone** (nella scheda Amici): obiettivi di squadra (giocare in due, giornate in cui giocano tutti, partite perfette, 30 giornate insieme, prima stagione, 300 partite). Ognuno sblocca una decorazione per la testata e il tendone del gruppo: bandierine, lucine, stelle, palloncini, coriandoli, insegna d'oro. La sceglie chi gestisce il bancone, in Amici → «Il bancone», e la vedono tutti. Medaglie e traguardi non si salvano: si ricavano ogni volta dai dati, quindi non si perdono.
- **Calendario** (in Stagione, dal pulsante in alto): toccando un giorno giocato si rivedono i risultati di quella sfida; oggi, se non hai ancora giocato, porta alla sfida.
- **Gestione membri** (in Amici, solo per chi gestisce il bancone): toccando una persona si può passarle il bancone, toglierla o toglierla e bloccarla; in fondo ci sono i bloccati, da sbloccare.
- **Classifica di oggi** in Oggi, sempre aperta: podio per i primi tre, gli altri in fila, in fondo chi deve ancora giocare.
- **Musica, effetti e «Riduci movimento»** (in Impostazioni): valgono solo per quel telefono. «Riduci movimento» parte dalla scelta del telefono e ferma le animazioni di contorno, anche nei giochi (`src/lib/calm.ts`; nei CSS `html[data-calm]`).
- **Come si gioca** (in Impostazioni): le domande più comuni e, se in `.env` c'è `SUPPORT_EMAIL`, il pulsante «Scrivici».
- **Eliminare l'account** (in Impostazioni → Account e uscita): si conferma riscrivendo la propria email. Spariscono email, accessi, notifiche e reazioni. Le partite restano nelle classifiche degli amici come «Ex giocatore», così il passato non cambia. Ogni bancone gestito passa a chi è nel gruppo da più tempo; se non c'è nessun altro, il gruppo si elimina. Con la stessa email si può poi ricominciare da zero.

## Notifiche

Si attivano da Impostazioni → «Avvisi di sfida», una volta per ogni telefono o browser. Ogni gruppo manda:

- **Apertura**: quando si apre la sfida del giorno, o appena finiscono gli orari silenziosi;
- **Promemoria**: tre ore prima della chiusura, solo a chi non ha ancora giocato.

Nessuna delle due arriva a chi ha già giocato o se la sfida è chiusa, e ognuna arriva una volta sola. Di base gli orari silenziosi vanno dalle 22 alle 8, nel fuso del telefono; si cambiano o si tolgono dalle impostazioni, dove si sceglie anche quali notifiche ricevere per ogni gruppo. Il server controlla una volta al minuto se c'è qualcosa da mandare.

- Funzionano solo su HTTPS oppure su `localhost`: dal telefono con l'indirizzo di rete (`http://192.168…`) non si possono attivare.
- Su iPhone e iPad arrivano solo se l'app è aggiunta alla schermata Home e aperta da lì (iOS 16.4 o successivo).
- Le chiavi che firmano le notifiche (VAPID) nascono da sole in `data/vapid.json`. In produzione mettile in `.env` (vedi `.env.example`) e non cambiarle: con chiavi nuove ogni telefono deve riattivare le notifiche.
- Il server manda richieste solo ai servizi push dei browser (Google, Mozilla, Apple, Microsoft), mai a indirizzi scelti da chi usa l'app.

## Struttura

```
shared/            Codice comune ad app e server: schemi, tipi, regole dei giochi
server/
  routes/          Rotte HTTP: leggono la richiesta, la validano, chiamano un servizio
  context.ts       Quello che serve ai servizi: database, giochi pronti e orologio (nei test si scelgono)
  services/        Regole dell'app: permessi, inviti, partite, classifica
  games/           Un modulo per minigioco (dati, mossa, controllo, precisione) e registry.ts
  dao/             Unico punto che parla con il database
  models/          Oggetti del dominio
  db/              Connessione e migrazioni SQL numerate
  lib/             Token, cookie, email, notifiche push, errori, date
src/
  api/             Chiamate al server e hook di React Query
  audio/           Musica e suoni, tutti generati: canzoni (songs.ts), effetti (effects.ts), motore e scelte
  components/      Componenti riutilizzabili
  features/        Una cartella per area: auth, settings, groups, leaderboard, play
                   (play/games/registry.ts: la parte del gioco che vede l'app)
  lib/             Notifiche push sul telefono, formati, condivisione
  styles/          Colori e stile globale
public/sw.js       Service worker: mostra le notifiche e apre la pagina giusta
test/              Test: setup.ts (server in memoria, gioco e data a scelta), testGame.ts (il gioco di prova),
                   games.test.ts (il contratto, controllato su ogni gioco pronto), un file per area
```

## API

| Metodo | Indirizzo (`/api`) | Chi può |
|---|---|---|
| POST | `/session/code` | tutti: manda il codice via email |
| POST, DELETE | `/session` | tutti: entra con il codice, esce |
| GET, PATCH, DELETE | `/me` | chi ha fatto l'accesso (DELETE elimina l'account, con l'email per conferma) |
| PUT | `/me/onboarding` | chi ha fatto l'accesso: segna il benvenuto come visto |
| GET | `/groups/:groupId/goals` | chi è nel gruppo: i numeri dei traguardi di squadra |
| PUT | `/groups/:groupId/decoration` | chi gestisce il bancone: sceglie una decorazione sbloccata (o `null`) |
| GET | `/me/profile` | chi ha fatto l'accesso: statistiche, record, podi e storico |
| GET | `/groups/:groupId/members/:userId/profile` | chi è nel gruppo: il profilo di un amico, solo dai gruppi in comune |
| GET | `/support` | tutti: l'indirizzo per l'assistenza |
| GET, POST | `/groups` | chi ha fatto l'accesso |
| GET | `/groups/:id`, `/groups/:id/today`, `/groups/:id/leaderboard` | membri |
| GET | `/groups/:id/challenges/:day` | membri: la mappa del giorno |
| POST | `/groups/:id/challenges/:day/results` | membri: consegna la mossa, una volta sola |
| POST | `/groups/:id/practice` | membri: segna che la prova di oggi è stata usata, una volta sola |
| GET | `/groups/:id/challenges/:day/results` | membri: punteggi sempre, le mosse degli altri solo dopo aver giocato |
| PATCH | `/groups/:id/me` | membri: cambia il proprio nome nel gruppo |
| PUT, DELETE | `/groups/:id/challenges/:day/reactions/:userId` | membri che vedono già i risultati: reazione a un amico |
| PATCH, DELETE | `/groups/:id` | chi gestisce il bancone: nome e colore, oppure elimina |
| POST | `/groups/:id/owner` | chi gestisce il bancone: lo passa a un altro membro |
| DELETE | `/groups/:id/members/:userId` | sé stessi, o chi gestisce il bancone (`?blocca=1` impedisce di rientrare) |
| DELETE | `/groups/:id/blocked/:userId` | chi gestisce il bancone: sblocca |
| POST | `/groups/:id/invite` | chi gestisce il bancone |
| GET, PATCH | `/notifications` | chi ha fatto l'accesso: preferenze e orari silenziosi |
| PATCH | `/notifications/groups/:id` | membri: quali notifiche ricevere da quel gruppo |
| PUT, DELETE | `/notifications/devices` | chi ha fatto l'accesso: iscrive o toglie questo telefono |
| GET | `/invites/:code` | chi ha il codice |
| POST | `/invites/:code/accept` | chi ha il codice |

## Come funziona una sfida

1. La prima persona che apre la sfida del giorno la fa generare: resta salvata, con un suo ID e la versione delle regole, ed è uguale per tutto il gruppo.
2. L'app invia solo la mossa: è il server a ricontrollarla con il modulo del gioco e a calcolare il punteggio.
3. In ogni gruppo si gioca fino a **due volte al giorno** (`MAX_ATTEMPTS` in `shared/api.ts`): la seconda è una partita nuova, uguale per tutti, e in classifica va il risultato migliore. Prima di ogni partita una schermata dice quanti tentativi restano. In più c'è **una sola prova** al giorno, senza gettoni: il server segna che è stata usata.
4. I punteggi di oggi li vedono tutti; le mosse degli altri (per esempio le rotte) solo chi ha già finito quella partita. Quando nessuno ha più tentativi la sfida si chiude; se poi entra qualcuno nel gruppo, la sfida di oggi si riapre e la gioca anche lui (le mosse degli altri tornano nascoste finché non gioca).
5. Ogni partita ha una precisione da 0 a 100 (100 = partita perfetta), con la regola scelta dal gioco: in proporzione al massimo (il Traghetto), al minimo per i giochi in cui meno è meglio, o una sua. Si salva con il risultato e conta solo per le partite perfette (profilo, medaglie e traguardi).
6. I **gettoni** della giornata, quelli che decidono la classifica, non guardano il punteggio ma gli amici battuti: `(10 + 10 × amici battuti) × moltiplicatore della settimana` (`pointsOf` in `shared/season.ts`), arrotondati. Chi abbandona prende zero e lo battono tutti quelli che hanno finito. Finché la giornata è aperta il conto può cambiare: sale se chi gioca dopo fa peggio, scende se qualcuno ti supera col secondo tentativo. Si toccano per vedere il conto riga per riga.
7. A parità di punteggio decide lo spareggio del gioco (nel Traghetto il tempo usato); pari in tutto, nessuno batte l'altro.

## Stagioni

- Una stagione è un mese, nel fuso del gruppo. I gettoni di ogni giornata si sommano.
- Più il mese avanza più valgono: ×1, ×1,25, ×1,5 nelle prime tre settimane, ×1,75 negli ultimi sette giorni.
- A fine mese la classifica si salva com'è (`season_standings`), insieme al riepilogo del bancone (`season_summaries`: sfide, partite, perfette, giocatori): chi esce o cambia nome dopo non cambia il podio.
- Il salvataggio non aspetta che qualcuno apra il gruppo: il server controlla tutti i gruppi all'avvio e poi ogni ora, e salva ogni stagione finita rimasta indietro, anche di mesi.
- La scheda Stagione ha la classifica, i grafici di gettoni e posizione (i conti stanno in `src/features/leaderboard/trend.ts`) e il calendario del mese.
- In Oggi un riquadro dice quanto valgono i gettoni e quando cambia; i propri gettoni del mese stanno in alto, accanto al profilo, e aprono la spiegazione di come sono stati guadagnati.
- Boss e pass non ci sono ancora: in Oggi una scheda dice «In arrivo».
- Chi esce dal gruppo resta nello storico; chi viene bloccato non può rientrare nemmeno con un vecchio invito.

## Aggiungere un minigioco

Prima di disegnare la schermata di gioco, consulta le [linee guida per gli spazi, i comandi e le animazioni](docs/Linee_guida_minigiochi.md).

1. `server/games/<gioco>.ts`: un `GameModule` (vedi `server/games/types.ts`), con la sua regola di precisione (`accuracyOf`, `accuracyOfLeast` in `shared/games.ts`, o una sua) e il massimo se il gioco ne ha uno; poi aggiungilo a `READY_GAMES` in `server/games/registry.ts`.
2. `src/features/play/<gioco>/`: un `ClientGame` (vedi `src/features/play/games/types.ts`) e la sua riga in `games/registry.ts`, con un `import()`: il codice di un gioco si scarica solo quando serve. Le parole che servono anche senza aprirlo (come si dicono punteggio e mosse) vanno in `games/words.ts`.
3. Il resto (regole, partita, prova, risultati, punti, classifica) è già comune. La prova usa solo il primo livello: gli altri si scoprono nella sfida vera. Punteggio e spareggio non possono essere negativi e più alto è meglio: se il gioco premia chi sbaglia meno, si parte da un massimo e si toglie l'errore.
4. La sfida del giorno è a caso fra i giochi di `READY_GAMES`, diversa da gruppo a gruppo; in ogni gruppo un gioco uscito riposa per tre quarti del catalogo (`pick` in `server/games/registry.ts`). Un gioco nuovo si prova subito dalla sala prove.
5. **Giochi a tempo**: aggiungi `rounds` al modulo (tempi dei turni, cosa si vede di ogni turno, la mossa di un turno) e `Timed` al posto di `Play` nell'app. Il server mostra un turno alla volta, conta il tempo e salva ogni turno appena finisce: ricaricare riprende la partita, non la rifà. Allo zero il telefono manda la mossa che ha (anche vuota); se non arriva niente entro 5 secondi, o la partita non finisce entro la giornata, il tentativo è perso: vale zero gettoni, a meno di fare meglio con l'altro. I dati della sfida restano nascosti finché non si gioca.
6. `npm test` controlla da solo il gioco nuovo (`test/games.test.ts`): mosse di esempio valide, sfida che sopravvive al JSON, precisione fra 0 e 100 (100 solo per il massimo), campi inventati rifiutati, una giornata intera dalle API. I test del gioco vero e proprio vanno in un file suo, come `test/ferry.test.ts` e `test/tower.test.ts`.

Nei test, `setup({ games, schedule, at })` sceglie i giochi, quale esce ogni giorno e l'ora di partenza; `clock.set()` e `clock.addDays()` spostano il tempo. Di base si usa il gioco di prova (un numero da 0 a 10), così i test comuni non dipendono da nessun gioco vero.

Le pagine aperte chiedono novità al server ogni 10 secondi.

Per modificare il database aggiungi un file `005_….sql` in `server/db/migrations`: non cambiare quelli già usati.
