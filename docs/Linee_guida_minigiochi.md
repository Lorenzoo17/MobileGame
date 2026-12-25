# Tocca a te · Linee guida per le schermate di gioco

Durante la partita, **la scena occupa tutto lo spazio sotto il timer fino al bordo inferiore**. Il giocatore deve capire a colpo d’occhio cosa osservare, quando agire e dove toccare. Il resto della fiera può fare da sfondo.

## 1. Comporre la schermata dal gesto principale

Prima di disegnare il fondale, posiziona l’oggetto che il giocatore deve toccare e verifica fin dove si muove. Poi riserva lo spazio per le istruzioni. Usa quello che rimane per dare profondità alla scena.

| Zona | Cosa contiene | Come usare lo spazio |
|---|---|---|
| In alto | Indietro, titolo, turno e tempo se previsti | Mantieni l’ordine e le posizioni fra i turni. Usa il colore del gruppo per il turno attivo. |
| Sotto il timer | Inizio dell’attrazione e istruzione corrente | Fai partire subito lo sfondo. Nei giochi da banco, appendi il cartello al tendone. |
| Al centro | Spazio per osservare e seguire l’azione | Riserva prima le traiettorie, i salti o la crescita della torre. Lascia poco contrasto dietro gli oggetti in movimento. |
| Nella metà inferiore | Bersagli e comandi frequenti | Porta il gesto ripetuto a portata di pollice. Lascia spazio per vedere ciò che il dito potrebbe coprire. |
| Sul fondo | Base del banco, terreno o prosecuzione dello scenario | Estendi la grafica fino al bordo. Tieni i controlli sopra la zona riservata ai gesti di sistema. |

**La scena riempie lo schermo, gli oggetti conservano le proporzioni.** Una pulsantiera può avere una cornice arrotondata perché è un oggetto della fiera. Lo sfondo prosegue dietro e sotto di essa, senza margini bianchi. Usa le card per regole, riepiloghi e confronti fra amici.

## 2. Adattarsi al telefono

Queste misure sono riferimenti di progetto in pixel CSS. Adattale al contenuto e allo spazio visibile.

- Su uno schermo da **390 × 844**, se l’interfaccia superiore termina a 174 px, la scena ha 670 px a disposizione. Con 34 px di area sicura inferiore, lo sfondo conserva tutti i 670 px e i comandi restano nei primi 636 px della scena.
- Punta a bersagli di almeno **48 × 48 px** e lascia circa **8–14 px** fra controlli vicini. L’area sensibile segue l’oggetto anche dopo un ridimensionamento. Due bersagli non devono condividere la stessa zona di tocco.
- **Telefono basso.** Riduci prima il cielo decorativo, poi gli ornamenti e gli spazi fra le sezioni. Compatta il cartello e ridimensiona il gioco in proporzione. Verifica che il messaggio più lungo e l’oggetto nella posizione più alta siano visibili insieme.
- **Telefono alto.** Avvicina i controlli ai pollici, poi amplia lo spazio utile alle animazioni. Se rimane spazio, estendi il fondale. Evita una fascia vuota uniforme fra il messaggio e il gioco.
- **Schermo largo.** Mantieni una larghezza comoda per i comandi e centra l’area giocabile. Lascia proseguire il paesaggio ai lati. Mantieni identiche distanze di gioco, regole e tempi.

## 3. Dare a ogni attrazione lo spazio giusto

| Attrazione | Scelta di composizione | Prova decisiva |
|---|---|---|
| **Luci nella notte** | Insegna 2D nella metà inferiore. Sei tasti quadrati in una griglia 3 × 2. Sul cartello, istruzione e pallini dei tocchi. | Passando da “Guarda” a “Tocca a te!”, i tasti restano fermi. Due lampi consecutivi sullo stesso tasto si distinguono. |
| **Sotto il cilindro** | Tavolo in basso, con spazio sopra per alzare i cilindri e profondità per gli incroci. Stella e cuore restano ben visibili quando scoperti. | Ferma lo scambio fra i due estremi a metà percorso. Si devono distinguere tutti e tre i cilindri. |
| **Torre di peluche** | Piedistallo stabile in basso. Riserva la parte alta alla pila e al prossimo premio. | All’ultimo lancio si vedono insieme il premio in arrivo e il punto di appoggio. |
| **L’ultimo traghetto e Rullo di colore** | Centra la mappa o la pedana nello spazio disponibile. Usa il bordo inferiore per eventuali comandi. | Gli estremi del percorso restano visibili e selezionabili. Il cartello non copre la destinazione. |
| **La valigia dei premi** | Tieni l’oggetto da manipolare al centro. Lascia margine ai gesti e colloca pezzi o conferma più in basso. | Il dito può trascinare fino ai bordi senza nascondere la destinazione o attivare la conferma. |

## 4. Guidare l’attenzione

- **Un messaggio alla volta.** Usa verbi brevi come “Guarda”, “Segui la stella!” o “Tocca a te!”. Mostra l’avanzamento vicino al messaggio, senza ripeterlo sotto il banco. Riserva spazio per due righe senza spostare i bersagli.
- **Durante l’osservazione**, ferma le animazioni decorative che possono confondersi con un segnale. In Luci nella notte lampeggia solo il tasto da ricordare. Durante gli scambi dei cilindri, la ruota panoramica resta ferma.
- **Durante la risposta**, conferma subito ogni tocco con una pressione visiva o un contorno. In un gioco di memoria, il tocco conferma l’input. Mostra la correttezza solo al momento previsto dalle regole.
- **A fine turno**, riattiva le decorazioni, mostra il risultato e dai spazio al pulsante per proseguire. Con movimento ridotto, conserva le informazioni tramite contorni, testo e cambi di stato.
- **Stessa identità in 2D e 3D.** Mantieni Gabarito, sagome ed espressioni degli avatar, colori del gruppo e contrasto fra scena e comandi. Usa il 2D per simboli e sequenze, il 3D quando il volume aiuta a capire il gesto. Colore e suono devono avere un equivalente visivo leggibile.
- **Leggero sul telefono.** Anima solo `transform` e `opacity`, mai larghezze o posizioni. Quello che si muove sta in uno strato suo, fuori dai disegni sfocati (vedi `NightFair.tsx`). I livelli di prova si creano uno alla volta con `onDemand`. I modelli 3D si esportano con `tools/models`, che toglie da solo i triangoli superflui.

## 5. Riusare i componenti del progetto

- Parti da [Page](../src/components/Page.module.css) con `fill` e dall’altezza visibile `100dvh`. Controlla il minimo di 600 px sui dispositivi più bassi. Evita di assegnare una seconda altezza di `100dvh` alla scena sotto la testata.
- Per i turni riusa [RoundFlow](../src/features/play/rounds/RoundFlow.tsx) e, se serve il tempo, [RoundClock](../src/features/play/RoundClock.tsx). Lascia che la scena occupi lo spazio residuo con layout flessibile e `min-height: 0`.
- Per le attrazioni da banco riusa [NightFair](../src/features/play/fair/NightFair.tsx). Passa l’istruzione in `sign` e il gioco come contenuto. `reach` indica quanto il gioco si estende sopra il banco e aiuta a posizionare lo sfondo. `groundInset` regola dove il terreno scompare dietro il banco. Entrambi usano unità pari a un centesimo della larghezza della scena.
- Verifica separatamente le collisioni con il cartello. I parametri dello sfondo da soli non garantiscono lo spazio necessario. Come esempi, consulta [Luci nella notte](../src/features/play/lights/LightsGame.tsx) e [Sotto il cilindro](../src/features/play/cups/cupsClient.tsx).

## 6. Verifica prima di approvare una schermata

Prova almeno **320 × 568**, **360 × 640**, **390 × 844** e **430 × 932**. Controlla sia la prova libera sia la partita ufficiale, anche con le barre del browser visibili.

- [ ] Durante il turno si gioca senza scorrere. Nessuna fascia vuota separa il timer dalla scena o il banco dal bordo inferiore.
- [ ] Istruzioni, tempo e bersagli restano leggibili con testo ingrandito e con il messaggio più lungo.
- [ ] L’animazione più ampia non copre il cartello e non esce dallo schermo.
- [ ] I comandi rispondono dove appaiono e restano raggiungibili sopra l’area sicura.
- [ ] Con audio spento e movimento ridotto si distinguono attesa, osservazione, risposta ed esito.
- [ ] Un errore di rete o il passaggio al turno successivo non nasconde il comando necessario per continuare.
