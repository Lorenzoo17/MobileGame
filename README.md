# Tocca a te

Minigiochi asincroni tra amici: gruppi privati, una sfida al giorno, classifica settimanale.
("Tocca a te" è un nome provvisorio.)

## Comandi

Su PowerShell usa `npm.cmd` al posto di `npm`.

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia app (porta 5173) e API (porta 3001) insieme |
| `npm test` | Esegue i test del server |
| `npm run build` | Controlla i tipi e compila l'app in `dist` |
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

## Struttura

```
shared/            Codice comune ad app e server: schemi, tipi, regole dei giochi
server/
  routes/          Rotte HTTP: leggono la richiesta, la validano, chiamano un servizio
  services/        Regole dell'app: permessi, inviti, partite, classifica
  games/           Generatori delle sfide, uno per minigioco
  dao/             Unico punto che parla con il database
  models/          Oggetti del dominio
  db/              Connessione e migrazioni SQL numerate
  lib/             Token, cookie, email, errori, date
src/
  api/             Chiamate al server e hook di React Query
  components/      Componenti riutilizzabili
  features/        Una cartella per area: auth, settings, groups, leaderboard, play
  styles/          Colori e stile globale
test/              Test di API, classifica e minigiochi
```

## API

| Metodo | Indirizzo (`/api`) | Chi può |
|---|---|---|
| POST | `/session/code` | tutti: manda il codice via email |
| POST, DELETE | `/session` | tutti: entra con il codice, esce |
| GET, PATCH | `/me` | chi ha fatto l'accesso |
| GET, POST | `/groups` | chi ha fatto l'accesso |
| GET | `/groups/:id`, `/groups/:id/today`, `/groups/:id/leaderboard` | membri |
| GET | `/groups/:id/challenges/:day` | membri: la mappa del giorno |
| POST | `/groups/:id/challenges/:day/results` | membri: consegna la mossa, una volta sola |
| GET | `/groups/:id/challenges/:day/results` | membri: oggi solo dopo aver giocato |
| PATCH | `/groups/:id/me` | membri: cambia il proprio nome nel gruppo |
| DELETE | `/groups/:id` | chi ha creato il gruppo |
| DELETE | `/groups/:id/members/:userId` | sé stessi, o chi ha creato il gruppo |
| POST | `/groups/:id/invite` | chi ha creato il gruppo |
| GET | `/invites/:code` | chi ha il codice |
| POST | `/invites/:code/accept` | chi ha il codice |

## Come funziona una sfida

1. La prima persona che apre la sfida del giorno fa generare la mappa, che resta salvata e uguale per tutto il gruppo.
2. L'app invia solo la rotta: è il server a ricontrollarla e a calcolare il punteggio.
3. I risultati di oggi li vede solo chi ha già giocato.
4. I punti entrano subito in classifica e non cambiano più; la classifica è provvisoria finché qualcuno deve ancora giocare.
5. Nei piazzamenti del giorno, a parità di passeggeri sta davanti chi ha avanzato più carburante; i punti però sono uguali.
6. Punti = 100 × passeggeri / massimo possibile su quella mappa. Contano quanto si è giocato bene, non quanti hanno giocato.

Le pagine aperte chiedono novità al server ogni 10 secondi.

Per modificare il database aggiungi un file `005_….sql` in `server/db/migrations`: non cambiare quelli già usati.
