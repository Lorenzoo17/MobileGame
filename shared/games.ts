/** Catalogo dei giochi: quello che l'app mostra. Le regole che il server applica stanno in server/games. */

export const GAME_IDS = [
  'traghetto',
  'luci',
  'torre',
  'cilindri',
  'valigia',
  'rullo',
  'trenino',
  'tennis',
  'canoa',
  'corsa',
  'biglie',
  'gelati',
  'banda',
  'ingorgo',
  'pesca',
  'filo',
  'tubi',
  'popcorn',
  'scrigno',
  'biglietto',
  'pannello',
  'ladro',
  'magneti',
  'strada',
  'conquista',
  'volo',
  'gravita',
  'equilibrio',
  'riflessi',
  'conti',
  'centro',
  'blocchi',
  'coltelli',
  'frecce',
  'serpente',
  'corda',
  'cronometro',
  'palloncini',
  'colori',
  'rana',
  'intruso',
  'misura',
  'ghiaccio',
  'mosca',
  'quanti',
  'gonfia',
  'polarita',
  'pollaio',
  'cerchio',
  'lampadine',
  'uova',
] as const
export type GameId = (typeof GAME_IDS)[number]

/** I giochi tolti dal catalogo: non escono più, ma chi li ha giocati li ritrova nello storico con il loro nome. */
export const RETIRED_GAMES: Record<string, string> = { fetta: 'La fetta perfetta' }

export type GameInfo = {
  /** Un gioco del catalogo, o uno che questa versione dell'app non conosce ancora. */
  id: GameId | (string & {})
  name: string
  tagline: string
  duration: string
  /** Due paragrafi: cosa fare, poi a cosa stare attenti e quando finisce. Fra **asterischi** le parole chiave, messe in risalto. */
  rules: string[]
  /** Come si fanno i punti, o cosa fa vincere: una riga a parte, con la coppa. */
  points: string
}

/*
 * Precisione di una partita, da 0 a 100: 100 vuol dire partita perfetta.
 * Ogni gioco sceglie la sua regola (in server/games): queste sono le più comuni, pronte da usare.
 * 100 esce solo per il risultato perfetto davvero, mai per un arrotondamento (99,6 resta 99).
 */

/** Più è meglio, in proporzione al massimo possibile: 12 passeggeri su 16 = 75. */
export function accuracyOf(score: number, best: number): number {
  if (best <= 0) return 0
  return score >= best ? 100 : clampAccuracy(Math.min(99, Math.round((100 * score) / best)))
}

/** Meno è meglio (tempo, mosse, errori), in proporzione al minimo possibile: 8 mosse se ne bastavano 6 = 75. */
export function accuracyOfLeast(value: number, least: number): number {
  if (value <= least) return 100
  return least > 0 ? clampAccuracy(Math.min(99, Math.round((100 * least) / value))) : 0
}

/** Un numero intero fra 0 e 100, qualunque cosa calcoli il gioco. */
export const clampAccuracy = (value: number) => (Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0)

export const GAMES: Record<GameId, GameInfo> = {
  traghetto: {
    id: 'traghetto',
    name: 'L’ultimo traghetto',
    tagline: 'Cinque viaggi: tanta gente, poco carburante.',
    duration: 'circa 2 minuti',
    rules: [
      '**Tocca le isole** per tracciare la rotta dal **Porto** alla **Boa**, caricando più passeggeri che puoi.',
      'Il carburante è contato e i viaggi sono **5**. Se a tempo scaduto la rotta non arriva alla Boa, prendi **zero**.',
    ],
    points: 'Ogni **passeggero** vale 10 monete, ogni **carburante** avanzato 7.',
  },
  luci: {
    id: 'luci',
    name: 'Luci nella notte',
    tagline: 'Riaccendi le facce del tendone nel giusto ordine.',
    duration: 'finché non sbagli',
    rules: [
      '**Guarda** le facce che si accendono, poi toccale nello **stesso ordine**.',
      'A ogni giro ci sono **2 luci in più**, sempre più svelte. Al primo errore, o a tempo scaduto, è finita.',
    ],
    points: 'Ogni **luce giusta** vale 1 punto.',
  },
  torre: {
    id: 'torre',
    name: 'Torre di peluche',
    tagline: 'Impila i premi senza farli cadere.',
    duration: 'finché non cade un premio',
    rules: [
      '**Tocca** per lasciare il peluche: il suo **punto giallo** deve atterrare sul premio che sta sotto.',
      'Dalla seconda torre si muove anche la base. Se un peluche **cade**, è finita.',
    ],
    points: 'Ogni **peluche in piedi** vale 1 punto.',
  },
  cilindri: {
    id: 'cilindri',
    name: 'Sotto il cilindro',
    tagline: 'Segui la stella mentre i cilindri si scambiano.',
    duration: 'finché non sbagli',
    rules: [
      'Segui la **stella** mentre i cilindri si scambiano, poi **tocca** quello che la nasconde.',
      'Dal secondo giro trova la stella e **poi il cuore**. Al primo errore, o a tempo scaduto, è finita.',
    ],
    points: 'Ogni **premio trovato** vale 1 punto.',
  },
  valigia: {
    id: 'valigia',
    name: 'La valigia dei premi',
    tagline: 'Porta a casa i premi più preziosi. Lo spazio è poco.',
    duration: '2–3 minuti',
    rules: [
      '**Trascina** i pezzi nella valigia e **toccali** per girarli. Non ci stanno tutti: scegli i più preziosi.',
      'Le valigie sono **3**, sempre più grandi. Quando ti va bene, **chiudila**.',
    ],
    points: 'Conta il **valore** dei pezzi per 10, più 1 punto per ogni **secondo** rimasto.',
  },
  rullo: {
    id: 'rullo',
    name: 'Rullo di colore',
    tagline: 'Fai rotolare il tuo avatar e colora tutta la pedana.',
    duration: 'finché non scade il tempo',
    rules: [
      '**Trascina** o **tocca** una freccia per far rotolare il blocco e **colorare tutte le caselle**.',
      'Se cadi nel vuoto riparti dall’inizio, ma il colore resta. Se scade il **tempo**, è finita.',
    ],
    points: 'Vince chi completa **più pedane**.',
  },
  trenino: {
    id: 'trenino',
    name: 'Trenino a gettoni',
    tagline: 'Poche mosse per arrivare alla bandiera. Scegli bene la strada.',
    duration: 'finché non resti a secco',
    rules: [
      '**Trascina** o **tocca** per portare il treno alla **bandiera**. Ogni **gettone** dà 3 mosse in più, ma aggiunge un vagone.',
      'I **pulsanti** aprono i cancelli, le **assi** crollano. Se finisci le mosse o il tempo, ti fermi.',
    ],
    points: 'Ogni **mappa** vale 10 punti, più 1 per ogni **mossa avanzata**.',
  },
  tennis: {
    id: 'tennis',
    name: 'Tennis in fiera',
    tagline: 'Corri sulla pallina e rimandala di là.',
    duration: 'finché non perdi una pallina',
    rules: [
      '**Trascina** il giocatore vicino alla pallina: la **rimanda da solo**. L’**ombra** ti dice dove cade.',
      'Può rimbalzare **una volta sola**. Alla prima pallina persa è finita.',
    ],
    points: 'Ogni **pallina rimandata** vale 1 punto.',
  },
  canoa: {
    id: 'canoa',
    name: 'Giù per il fiume',
    tagline: 'Pagaia fra sassi e tronchi, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca a sinistra o a destra** per girare la canoa fra sassi, tronchi e papere.',
      'Attento anche alle **sponde**: al **primo urto** è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto.',
  },
  corsa: {
    id: 'corsa',
    name: 'Corsa al tramonto',
    tagline: 'Corri e salta fra spine e animali, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca** per saltare, **tieni premuto** per salire più in alto. Puoi correre anche sulle **assi**.',
      'Evita **spine** e **animali**: al primo urto è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto.',
  },
  biglie: {
    id: 'biglie',
    name: 'La pista delle biglie',
    tagline: 'Ferma le biglie in mezzo al bersaglio.',
    duration: 'circa un minuto',
    rules: [
      '**Trascina indietro** e lascia per lanciare la biglia verso il bersaglio. Puoi usare le **sponde**.',
      'Hai **5 biglie** e puoi spostare quelle già ferme. Se una torna oltre la linea di lancio, è persa.',
    ],
    points: 'Si sommano le **distanze dal centro**: vince la più bassa.',
  },
  gelati: {
    id: 'gelati',
    name: 'Gelati al volo',
    tagline: 'Prepara i gelati per i tuoi amici, prima che si stufino.',
    duration: 'finché non perdi 3 clienti',
    rules: [
      '**Tocca gli ingredienti** dell’ordine, **dal basso verso l’alto**. Il cono pronto va da solo al cliente.',
      'Se sbagli gusto lo rifai da capo. Quando **3 clienti** se ne vanno senza gelato, è finita.',
    ],
    points: 'Un **cono** vale 20 punti, più 5 per ingrediente e fino a 20 se sei **veloce**.',
  },
  banda: {
    id: 'banda',
    name: 'La banda stonata',
    tagline: 'Tocca i musicisti a tempo e non far stonare la banda.',
    duration: 'circa un minuto',
    rules: [
      '**Tocca il musicista** quando arriva la sua nota. Se è **lunga**, tieni premuto fino alla fine.',
      'Se salti una nota o tocchi a vuoto, la **serie** riparte da zero.',
    ],
    points: 'Con **10 note di fila** i punti raddoppiano, con **30** triplicano.',
  },
  ingorgo: {
    id: 'ingorgo',
    name: 'Ingorgo alla fiera',
    tagline: 'Dirigi il traffico ed evita gli scontri.',
    duration: 'finché non c’è uno scontro',
    rules: [
      '**Tocca** un veicolo per fermarlo, **toccalo ancora** per farlo ripartire.',
      'I **pedoni** non si fermano mai. È finita al **primo scontro** o con **3 veicoli in coda** dalla stessa parte.',
    ],
    points: 'Ogni **veicolo passato** vale 1 punto.',
  },
  pesca: {
    id: 'pesca',
    name: 'La pesca magnetica',
    tagline: 'Cala il magnete al momento giusto e svuota la vasca.',
    duration: 'circa un minuto',
    rules: [
      '**Trascina** il magnete sopra un premio e **lascia** per prenderlo. **Sott’acqua** non si prende niente.',
      'Hai **10 lanci** e **60 secondi**. Stivali e lattine tolgono 15 punti.',
    ],
    points: '**Papera** 10, **pesce** 20, **stella** 30, **corona** 50. Al centro vale **doppio**.',
  },
  filo: {
    id: 'filo',
    name: 'Taglia il filo',
    tagline: 'Trova il filo giusto prima che la miccia finisca.',
    duration: 'finché non sbagli',
    rules: [
      'Segui il filo del pezzo **giallo che lampeggia** e taglialo in fondo con le **forbici**.',
      'Gli **interruttori** scambiano i fili. Se sbagli, o la **miccia** finisce, la bomba scoppia.',
    ],
    points: 'Ogni **bomba disinnescata** vale 1 punto.',
  },
  tubi: {
    id: 'tubi',
    name: 'Sciroppo nei tubi',
    tagline: 'Collega i tubi e riempi il bicchiere.',
    duration: 'finché non sbagli',
    rules: [
      '**Tocca** le caselle per scoprire i tubi, poi **scambiali** per portare lo sciroppo al **bicchiere**.',
      'Dove è già passato non si tocca più. Una **perdita** o un **peperoncino** ed è finita.',
    ],
    points: 'Ogni **bicchiere riempito** vale 1 punto.',
  },
  popcorn: {
    id: 'popcorn',
    name: 'Popcorn al volo',
    tagline: 'Ferma l’ago e fai scoppiare i popcorn.',
    duration: 'finché non sbagli',
    rules: [
      '**Tocca** per fermare l’ago sul **verde** o sull’**azzurro**, più al centro che puoi.',
      'La fascia chiara fa perdere tempo. Sul **rosso**, o a tempo scaduto, è finita.',
    ],
    points: 'Il **verde** dà da 10 a 20 popcorn, l’**azzurro** il doppio.',
  },
  scrigno: {
    id: 'scrigno',
    name: 'Lo scrigno dei premi',
    tagline: 'Trova il punto giusto e apri la serratura.',
    duration: 'finché non sbagli',
    rules: [
      '**Trascina** intorno alla serratura e **tieni premuto**. Più gira, più sei **vicino** al punto giusto.',
      'Se si blocca **lascia subito** e cambia punto: se la forcina si **spezza**, è finita.',
    ],
    points: 'Ogni **scrigno** vale 40 punti, più un premio per la **forcina** e la **velocità**.',
  },
  biglietto: {
    id: 'biglietto',
    name: 'Il biglietto segreto',
    tagline: 'Scarta i biglietti sbagliati e trova il vincente.',
    duration: 'finché non sbagli',
    rules: [
      'Trova il biglietto **vincente**. Il **numero** dice quante figure sono al posto giusto, ma non quali.',
      'Parti da un **indizio** e hai **4 prove**. Se non lo trovi, o scade il tempo, è finita.',
    ],
    points: 'Ogni **biglietto** vale 40 punti, più un premio per **prove** e **tempo** risparmiati.',
  },
  pannello: {
    id: 'pannello',
    name: 'Il pannello dei premi',
    tagline: 'Una riga, una colonna: componi più premi che puoi.',
    duration: 'finché non sbagli',
    rules: [
      'Scegli una figura in **alto**, poi una nella sua **colonna**, poi una nella nuova **riga**, e così via.',
      'Se prendi **di fila** le figure di un premio, lo vinci. Vincine almeno uno prima di finire mosse o **tempo**.',
    ],
    points: 'Ogni **premio** vale da 100 a 200 punti. Conta anche la **velocità**.',
  },
  ladro: {
    id: 'ladro',
    name: 'Il ladro di caramelle',
    tagline: 'Riempi il sacco senza farti vedere dai guardiani.',
    duration: 'finché non ti prendono',
    rules: [
      '**Tocca** dove vuoi andare. Evita la **luce delle torce** e nasconditi dietro casse e banchi.',
      'Presa una caramella puoi **uscire** o cercarne altre. Se ti scoprono, o scade il tempo, è finita.',
    ],
    points: 'Ogni **fuga** vale le caramelle prese più 20 punti, e di più se sei **veloce**.',
  },
  magneti: {
    id: 'magneti',
    name: 'Magneti impazziti',
    tagline: 'Guida la pallina di ferro nel centro degli anelli.',
    duration: 'finché hai cuori',
    rules: [
      '**Tieni premuto** un lato per accendere il suo **magnete** e guidare la pallina negli **anelli**.',
      'Hai **3 cuori**: ne perdi uno se manchi un anello o tocchi un **riccio**.',
    ],
    points: 'Ogni **anello** vale da 50 a 100 punti: più sei al **centro**, meglio è.',
  },
  strada: {
    id: 'strada',
    name: 'Strada libera',
    tagline: 'Schiva tutto e arriva più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca una corsia**, o trascina, per spostare l’auto. Una corsia **libera** c’è sempre.',
      'Un taxi con la **freccia** sta per cambiare corsia. Al **primo urto** è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto.',
  },
  conquista: {
    id: 'conquista',
    name: 'Conquista la pista',
    tagline: 'Esci, gira attorno e torna a casa: quello che chiudi è tuo.',
    duration: 'finché hai cuori',
    rules: [
      '**Trascina** per uscire, fai un giro e **torna a casa**: quello che chiudi diventa tuo.',
      'Hai **3 cuori**: ne perdi uno se un nemico tocca te o la tua **scia** mentre sei fuori.',
    ],
    points: 'Più **zona** chiudi, più punti fai. Una **moneta** vale 30, un **nemico** 100.',
  },
  volo: {
    id: 'volo',
    name: 'Il grande volo',
    tagline: 'Dondola, lascia e vola: quanta strada fai in un minuto?',
    duration: '60 secondi, se non cadi',
    rules: [
      '**Tieni premuto** per agganciarti e dondolare, **lascia** per volare.',
      'Hai **60 secondi**. I **trampolini** ti rilanciano, ma se cadi a terra è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto, un **cerchio di fuoco** 25, una **capriola** almeno 10.',
  },
  gravita: {
    id: 'gravita',
    name: 'La casa sottosopra',
    tagline: 'Corri sul pavimento e sul soffitto, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca** per passare dal **pavimento al soffitto** e viceversa, anche in volo.',
      'I **tappeti volanti** fanno da appoggio. Se tocchi le **spine**, è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto, ogni **gettone** 5.',
  },
  equilibrio: {
    id: 'equilibrio',
    name: 'Equilibrio precario',
    tagline: 'Una corda, un’asta e tanto vento: non finire nella rete!',
    duration: 'finché non cadi',
    rules: [
      'Cammini da solo: se pendi da un lato, **premi dall’altro**. Puoi anche **correre**.',
      'Il vento e chi si posa sull’**asta** ti sbilanciano. Se cadi, è finita.',
    ],
    points: 'Ogni **metro** vale 1 punto: il doppio se stai **dritto**, e ancora il doppio se **corri**.',
  },
  riflessi: {
    id: 'riflessi',
    name: 'Riflessi pronti',
    tagline: 'Quando il lampione si accende, tocca subito.',
    duration: '5 prove, meno di un minuto',
    rules: [
      'Aspetta che il lampione diventi **verde**, poi **tocca subito**.',
      'Le prove sono **5**. Se tocchi **troppo presto**, la prova vale un secondo intero.',
    ],
    points: 'Vince il **tempo medio** più basso.',
  },
  conti: {
    id: 'conti',
    name: 'Conti al volo',
    tagline: 'Dieci conti a mente, contro il tempo.',
    duration: 'un minuto o meno',
    rules: [
      'Risolvi **10 conti**, sempre più difficili: **tocca la risposta giusta** fra le quattro.',
      'Ogni errore ti costa **4 secondi**. Hai al massimo 90 secondi.',
    ],
    points: 'Vince il **tempo più basso**.',
  },
  centro: {
    id: 'centro',
    name: 'Dritto al centro',
    tagline: 'Trova a occhio il punto di mezzo di ogni figura.',
    duration: '5 figure, circa un minuto',
    rules: ['**Trascina** il mirino al **centro** della figura, poi premi **Fatto**.', 'Le figure sono **5**, tutte diverse.'],
    points: 'Vince la **percentuale media** più alta.',
  },
  blocchi: {
    id: 'blocchi',
    name: 'Blocco su blocco',
    tagline: 'Ferma i blocchi al momento giusto e sali più in alto.',
    duration: 'finché resta un pezzo',
    rules: [
      '**Tocca** quando il blocco è sopra la torre. La parte che **sporge** viene tagliata.',
      'Dopo **4 centri di fila** il blocco torna a crescere. Se manchi la torre, è finita.',
    ],
    points: 'Ogni **blocco** vale 1 punto.',
  },
  coltelli: {
    id: 'coltelli',
    name: 'Lancio dei coltelli',
    tagline: 'Pianta i coltelli nel legno senza toccare gli altri.',
    duration: 'finché non ne colpisci uno',
    rules: [
      '**Tocca** per lanciare un coltello nel bersaglio che gira. Cerca uno **spazio libero**.',
      'Finiti i coltelli, il bersaglio cambia. Se colpisci un **altro coltello**, è finita.',
    ],
    points: 'Ogni **coltello** vale 1 punto, 4 se prende la **stella**.',
  },
  frecce: {
    id: 'frecce',
    name: 'Segui la freccia',
    tagline: 'Striscia il dito dove dice la freccia, più svelto che puoi.',
    duration: '30 secondi',
    rules: [
      '**Scorri il dito** nella direzione della freccia, più svelto che puoi.',
      'Hai **30 secondi** dal primo gesto. Se sbagli resti **fermo un attimo**.',
    ],
    points: 'Ogni **freccia giusta** vale 1 punto.',
  },
  serpente: {
    id: 'serpente',
    name: 'Il serpentone',
    tagline: 'Mangia le caramelle e non morderti la coda.',
    duration: 'finché non sbatti',
    rules: [
      '**Scorri il dito** per girare e raggiungere le **caramelle**.',
      'Ogni caramella ti **allunga** e ti fa andare più svelto. Se tocchi il **bordo** o la **coda**, è finita.',
    ],
    points: 'Ogni **caramella** vale 1 punto.',
  },
  corda: {
    id: 'corda',
    name: 'Salta la corda',
    tagline: 'Un salto a ogni giro, sempre più svelti.',
    duration: 'finché non inciampi',
    rules: [
      '**Tocca** per saltare quando la corda ti passa sotto i piedi.',
      'La corda **accelera** e cambia ritmo. Se **inciampi**, è finita.',
    ],
    points: 'Ogni **salto riuscito** vale 1 punto.',
  },
  cronometro: {
    id: 'cronometro',
    name: 'Tempo scaduto',
    tagline: 'Ferma il cronometro al secondo giusto, senza guardarlo.',
    duration: '3 prove, mezzo minuto',
    rules: [
      '**Ferma il cronometro** al tempo scritto in alto. Dopo un secondo i numeri **spariscono**: conta tu.',
      'Le prove sono **3**, ognuna con un tempo diverso.',
    ],
    points: 'Si sommano gli **errori**: vince il totale più basso.',
  },
  palloncini: {
    id: 'palloncini',
    name: 'Uno dopo l’altro',
    tagline: 'Venti palloncini da scoppiare in ordine, contro il tempo.',
    duration: 'mezzo minuto o meno',
    rules: ['Tocca i **20 palloncini in ordine**, dall’1 al 20.', 'Ogni errore ti costa **2 secondi**. Hai al massimo 90 secondi.'],
    points: 'Vince il **tempo più basso**.',
  },
  colori: {
    id: 'colori',
    name: 'Il colore bugiardo',
    tagline: 'C’è scritto rosso, ma è verde: non farti ingannare.',
    duration: '30 secondi',
    rules: [
      'Tocca il colore dell’**inchiostro**, non la parola. Se invece c’è scritto **LEGGI**, tocca il colore scritto.',
      'Hai **30 secondi** dalla prima risposta. Se sbagli, la serie riparte da zero.',
    ],
    points: 'Ogni **risposta giusta** vale 1 punto, 2 dalla **quinta di fila**, 3 dalla **decima**.',
  },
  rana: {
    id: 'rana',
    name: 'Salto al millimetro',
    tagline: 'Carica il salto e atterra nel mezzo della ninfea.',
    duration: 'finché non cadi in acqua',
    rules: [
      '**Tieni premuto** per caricare il salto e **lascia** per saltare. Più carichi, più vai lontano.',
      'Le ninfee rimpiccioliscono e si muovono. Se cadi in **acqua**, o dopo **100 secondi**, è finita.',
    ],
    points: 'Il **centro** vale 3 punti, l’anello in mezzo 2, il **bordo** 1.',
  },
  intruso: {
    id: 'intruso',
    name: 'Trova l’intruso',
    tagline: 'Sembrano tutti uguali, ma uno ti sta ingannando.',
    duration: '45 secondi',
    rules: [
      '**Tocca** l’unico personaggio **diverso**. Guarda sagoma, occhi, sopracciglia e sorriso.',
      'Hai **45 secondi** dal primo tocco. Ogni errore te ne toglie **3**.',
    ],
    points: 'Ogni **intruso trovato** vale 1 punto.',
  },
  misura: {
    id: 'misura',
    name: 'Quanto è lungo?',
    tagline: 'Guarda bene la misura, poi rifalla a memoria.',
    duration: '5 prove, circa un minuto',
    rules: [
      'La figura sparisce dopo **2 secondi**. **Trascina** per rifarla **grande uguale**, poi premi **Fatto**.',
      'Le figure sono **5**. Del rettangolo ricorda **larghezza** e **altezza**.',
    ],
    points: 'Vince chi, in media, **sbaglia di meno**.',
  },
  ghiaccio: {
    id: 'ghiaccio',
    name: 'Non farlo cadere',
    tagline: 'Un cubetto di ghiaccio, un vassoio che balla e il tuo dito.',
    duration: 'finché non cade',
    rules: [
      '**Trascina il dito** per tenere dritto il vassoio e il cubetto **al centro**.',
      'Il ghiaccio scivola sempre di più. È finita se **cade**, o dopo **90 secondi**.',
    ],
    points: 'Ogni **secondo** vale 10 punti, 20 se sei **al centro**.',
  },
  mosca: {
    id: 'mosca',
    name: 'Acchiappa la mosca',
    tagline: 'È svelta, dispettosa e circondata da farfalle.',
    duration: '30 secondi',
    rules: [
      '**Tocca la mosca** prima che si sposti. La prossima sarà **più svelta**.',
      'Hai **30 secondi**. Lascia stare le **farfalle** e non toccare a caso.',
    ],
    points: '**Mosca** +10 punti, **farfalla** −10, tocco **a vuoto** −5.',
  },
  quanti: {
    id: 'quanti',
    name: 'Quanti erano?',
    tagline: 'Un’occhiata sola, poi dì quante cose c’erano.',
    duration: '6 prove, meno di un minuto',
    rules: [
      'Un mucchio di cose appare per **un attimo**. **Trascina** per scegliere quante erano e premi **Fatto**.',
      'I mucchi sono **6**, sempre più grandi: vai **a occhio**.',
    ],
    points: 'Più sei **vicino**, più punti fai. Il numero **esatto** ne vale 150.',
  },
  gonfia: {
    id: 'gonfia',
    name: 'Gonfia e scoppia',
    tagline: 'Destra, sinistra, destra, sinistra: finché non fa bum.',
    duration: '15 secondi o poco più',
    rules: [
      'Premi le due pompe **una volta per una**, più svelto che puoi, e fai scoppiare **3 palloncini**.',
      'Se premi due volte **la stessa**, il palloncino perde aria. Hai al massimo **60 secondi**.',
    ],
    points: 'Vince il **tempo più basso**.',
  },
  polarita: {
    id: 'polarita',
    name: 'Positivo o negativo?',
    tagline: 'Scintille rosse, scintille blu e un magnete che cambia idea.',
    duration: 'finché non sbagli',
    rules: [
      '**Tocca** per cambiare colore al magnete. Attira solo le scintille del **suo colore**, respinge le **altre**.',
      'Attira le **buone**, respingi quelle con le **spine**. Al primo errore, o dopo 100 secondi, è finita.',
    ],
    points: 'Ogni **scintilla** presa o respinta bene vale 1 punto.',
  },
  pollaio: {
    id: 'pollaio',
    name: 'Il pollaio',
    tagline: 'Chi entra, chi esce, chi ci ripensa: tu tieni il conto.',
    duration: 'finché non perdi il conto',
    rules: [
      'Conta le galline che **entrano** ed **escono** dalle due porte, poi tocca quante ne restano **dentro**.',
      'Qualcuna arriva sulla porta e **ci ripensa**. Al primo errore, o dopo **14 giri**, è finita.',
    ],
    points: 'Ogni **conto giusto** vale 1 punto.',
  },
  cerchio: {
    id: 'cerchio',
    name: 'Il cerchio perfetto',
    tagline: 'Un tratto solo, a mano libera: quanto ti viene tondo?',
    duration: '3 prove, meno di un minuto',
    rules: [
      'Disegna un cerchio **grande** con **un tratto solo** e chiudilo dove hai cominciato.',
      'Hai **3 disegni**, e vale il **migliore**. Se è troppo piccolo lo rifai.',
    ],
    points: 'Conta quanto è **regolare**, **rotondo** e ben **chiuso**.',
  },
  lampadine: {
    id: 'lampadine',
    name: 'Spegni tutto',
    tagline: 'Il luna park chiude, ma le lampadine non vogliono dormire.',
    duration: 'finché non si accendono tutte',
    rules: [
      '**Spegni** le lampadine: un tocco per le **gialle**, due per le **rosa**, tieni premute le **azzurre**.',
      'Se ne tocchi una spenta si riaccende. È finita quando sono **tutte accese**, o dopo **100 secondi**.',
    ],
    points: 'Ogni **lampadina spenta** vale 1 punto.',
  },
  uova: {
    id: 'uova',
    name: 'Uova al volo',
    tagline: 'Un cestino, cinque galline e uova che cadono dappertutto.',
    duration: 'finché hai vite',
    rules: [
      '**Trascina il cestino** sotto le uova. Quelle **a molla** rimbalzano, quelle **verdi** lasciale cadere.',
      'Hai **3 vite** e **100 secondi**. Perdi una vita se rompi un uovo buono o ne prendi uno verde.',
    ],
    points: 'Uovo **bianco** 1 punto, **a molla** 2, **dorato** 3.',
  },
}
