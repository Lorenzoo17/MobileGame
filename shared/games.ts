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
  /** Poche righe corte; fra **asterischi** le parole chiave, che la pagina delle regole mette in risalto. */
  rules: string[]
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
      '**Tocca** le isole, dal Porto alla Boa.',
      'Ogni **passeggero** vale 10 gettoni: caricane tanti.',
      'Il **carburante** è contato, e se avanza vale 7 gettoni l’uno.',
      'Hai 5 viaggi a **tempo**: se non arrivi alla Boa prendi zero.',
    ],
  },
  luci: {
    id: 'luci',
    name: 'Luci nella notte',
    tagline: 'Riaccendi le facce del tendone nel giusto ordine.',
    duration: 'finché non sbagli',
    rules: ['**Guarda** le facce che si accendono.', '**Toccale** nello stesso ordine.', '**Primo errore**: è finita.'],
  },
  torre: {
    id: 'torre',
    name: 'Torre di peluche',
    tagline: 'Impila i premi senza farli cadere.',
    duration: 'finché non cade un premio',
    rules: ['**Tocca** per lasciare il premio.', '**Punto giallo** sul ripiano: regge.', '**Se cade**, è finita.'],
  },
  cilindri: {
    id: 'cilindri',
    name: 'Sotto il cilindro',
    tagline: 'Segui la stella mentre i cilindri si scambiano.',
    duration: 'finché non sbagli',
    rules: [
      '**Guarda** dove sono i premi.',
      '**Seguili** negli scambi.',
      'Tocca la **stella**, poi il **cuore**.',
      '**Primo errore**: è finita.',
    ],
  },
  valigia: {
    id: 'valigia',
    name: 'La valigia dei premi',
    tagline: 'Porta a casa i premi più preziosi. Lo spazio è poco.',
    duration: '2–3 minuti',
    rules: [
      '**Trascina** dentro, **tocca** per girare.',
      'Scegli i pezzi più **preziosi**.',
      '**Chiudi in fretta**: il tempo dà punti.',
      '**3 valigie**, sempre più grandi.',
    ],
  },
  rullo: {
    id: 'rullo',
    name: 'Rullo di colore',
    tagline: 'Fai rotolare il tuo avatar e colora tutta la pedana.',
    duration: 'finché non scade il tempo',
    rules: [
      '**Trascina** o **tocca** per rotolare.',
      '**Colora** tutte le caselle.',
      'Nel **vuoto** ricominci la pedana.',
      '**Tempo finito**: è finita.',
    ],
  },
  trenino: {
    id: 'trenino',
    name: 'Trenino a gettoni',
    tagline: 'Poche mosse per arrivare alla bandiera. Scegli bene la strada.',
    duration: 'finché non resti a secco',
    rules: [
      '**Trascina** o **tocca** per muoverti.',
      '**Bandiera** prima di finire le mosse.',
      '**Gettone**: +3 mosse, +1 vagone.',
      'Il **pulsante** apre i cancelli, le **assi** cadono.',
    ],
  },
  tennis: {
    id: 'tennis',
    name: 'Tennis in fiera',
    tagline: 'Corri sulla pallina e rimandala di là.',
    duration: 'finché non perdi una pallina',
    rules: [
      '**Trascina** per correre.',
      '**Vicino** alla pallina: la rimandi.',
      '**Un rimbalzo** solo: segui l’ombra.',
      '**Pallina persa**: è finita.',
    ],
  },
  canoa: {
    id: 'canoa',
    name: 'Giù per il fiume',
    tagline: 'Pagaia fra sassi e tronchi, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca** a sinistra o a destra per girare.',
      '**Evita** sponde, sassi, tronchi e papere.',
      '**Ogni metro** è un punto.',
      '**Primo urto**: è finita.',
    ],
  },
  corsa: {
    id: 'corsa',
    name: 'Corsa al tramonto',
    tagline: 'Corri e salta fra spine e animali, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca** e salti, **tieni** e vai più su.',
      '**Salta** spine e animali, sali sulle assi.',
      '**Ogni metro** è un punto.',
      '**Primo urto**: è finita.',
    ],
  },
  biglie: {
    id: 'biglie',
    name: 'La pista delle biglie',
    tagline: 'Ferma le biglie in mezzo al bersaglio.',
    duration: 'circa un minuto',
    rules: [
      '**Trascina indietro** e lascia la biglia.',
      '**5 biglie**: usa sponde e urti.',
      'Conta la **distanza** dal centro.',
      'Vince chi ha **meno centimetri**.',
    ],
  },
  gelati: {
    id: 'gelati',
    name: 'Gelati al volo',
    tagline: 'Prepara i gelati per i tuoi amici, prima che si stufino.',
    duration: 'finché non perdi 3 clienti',
    rules: [
      '**Tocca i gusti** dal basso in alto.',
      '**Gusto sbagliato**: il cono cade.',
      '**Servi in fretta** e fai più punti.',
      '**3 clienti persi** ed è finita.',
    ],
  },
  banda: {
    id: 'banda',
    name: 'La banda stonata',
    tagline: 'Tocca i musicisti a tempo e non far stonare la banda.',
    duration: 'circa un minuto',
    rules: [
      '**Tocca** il musicista a tempo.',
      '**Nota lunga**: tieni premuto.',
      '**Note di fila**: punti fino al triplo.',
      '**Nota stonata**: la fila riparte da zero.',
    ],
  },
  ingorgo: {
    id: 'ingorgo',
    name: 'Ingorgo alla fiera',
    tagline: 'Dirigi il traffico ed evita gli scontri.',
    duration: 'finché non c’è uno scontro',
    rules: [
      '**Tocca** un veicolo: si ferma o va.',
      '**Ogni veicolo passato** è un punto.',
      '**Primo scontro**: è finita.',
      '**3 in coda** a una tenda: è finita.',
    ],
  },
  pesca: {
    id: 'pesca',
    name: 'La pesca magnetica',
    tagline: 'Cala il magnete al momento giusto e svuota la vasca.',
    duration: 'circa un minuto',
    rules: [
      '**Trascina** il magnete e **rilascia**.',
      '**Preso al centro**: vale doppio.',
      '**Stivali e lattine**: −15 punti.',
      '**Sott’acqua** non si prende.',
    ],
  },
  filo: {
    id: 'filo',
    name: 'Taglia il filo',
    tagline: 'Trova il filo giusto prima che la miccia finisca.',
    duration: 'finché non sbagli',
    rules: [
      '**Segui il filo** del pezzo giallo.',
      '**Taglialo** con le forbici.',
      '**Interruttori**: scambiano i fili.',
      '**Errore o tempo finito**: bum!',
    ],
  },
  tubi: {
    id: 'tubi',
    name: 'Sciroppo nei tubi',
    tagline: 'Collega i tubi e riempi il bicchiere.',
    duration: 'finché non sbagli',
    rules: [
      '**Scopri** le caselle toccandole.',
      '**Scambia** due tubi, anche trascinando.',
      '**Porta lo sciroppo** al bicchiere.',
      '**Perdita o peperoncino**: è finita.',
    ],
  },
  popcorn: {
    id: 'popcorn',
    name: 'Popcorn al volo',
    tagline: 'Ferma l’ago e fai scoppiare i popcorn.',
    duration: 'finché non sbagli',
    rules: [
      '**Tocca** per fermare l’ago.',
      '**Verde** è buono, **azzurro** doppio.',
      '**Fascia chiara**: perdi tempo.',
      '**Rosso o tempo finito**: bruciati!',
    ],
  },
  scrigno: {
    id: 'scrigno',
    name: 'Lo scrigno dei premi',
    tagline: 'Trova il punto giusto e apri la serratura.',
    duration: 'finché non sbagli',
    rules: [
      '**Trascina** intorno alla serratura.',
      '**Tieni premuto** per aprire.',
      '**Più gira**, più sei vicino.',
      '**Se si blocca** lascia, o si rompe!',
    ],
  },
  biglietto: {
    id: 'biglietto',
    name: 'Il biglietto segreto',
    tagline: 'Scarta i biglietti sbagliati e trova il vincente.',
    duration: 'finché non sbagli',
    rules: [
      '**Uno solo** vince: tocca e prova.',
      '**Il numero**: figure allo stesso posto del vincente.',
      '**Non dice quali**: lo devi capire tu.',
      '**4 prove**, 1 indizio e poco tempo!',
    ],
  },
  pannello: {
    id: 'pannello',
    name: 'Il pannello dei premi',
    tagline: 'Una riga, una colonna: componi più premi che puoi.',
    duration: 'finché non sbagli',
    rules: [
      'Comincia dalla **riga in alto**.',
      'Continua nella sua **colonna**, poi nella nuova **riga**, e così via.',
      'Se prendi di fila le figure di un **premio**, lo vinci.',
      'Vinci **almeno un premio** prima che scada il tempo.',
    ],
  },
  ladro: {
    id: 'ladro',
    name: 'Il ladro di caramelle',
    tagline: 'Riempi il sacco senza farti vedere dai guardiani.',
    duration: 'finché non ti prendono',
    rules: [
      'Tocca **dove vuoi andare**.',
      'Resta fuori dalla **luce delle torce**: se ti prendono, è finita.',
      '**Casse e banchi** ti nascondono.',
      'Presa una caramella puoi **scappare**, o **rischiare** per altre.',
    ],
  },
  magneti: {
    id: 'magneti',
    name: 'Magneti impazziti',
    tagline: 'Guida la pallina di ferro nel centro degli anelli.',
    duration: 'finché hai cuori',
    rules: [
      '**Tieni premuto** un lato per accendere il suo **magnete**.',
      'Il magnete attira la pallina: più è vicina, più **tira forte**.',
      'Passa negli **anelli**: più sei al **centro**, più punti prendi.',
      'Un anello mancato o un **riccio** toccato ti costa uno dei 3 **cuori**.',
    ],
  },
  strada: {
    id: 'strada',
    name: 'Strada libera',
    tagline: 'Schiva tutto e arriva più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      '**Tocca una corsia**, o trascina il dito: la macchina ci va subito.',
      '**Schiva** gli ostacoli: una corsia **libera** c’è sempre.',
      'Se un taxi accende la **freccia**, sta per cambiare corsia.',
      'Ogni metro è un **punto**, ma al primo **urto** è finita.',
    ],
  },
  conquista: {
    id: 'conquista',
    name: 'Conquista la pista',
    tagline: 'Esci, gira attorno e torna a casa: quello che chiudi è tuo.',
    duration: 'finché hai cuori',
    rules: [
      '**Trascina** il dito: il tuo amico va da quella parte.',
      'Esci, fai un giro e **torna a casa**: quello che chiudi è tuo.',
      'Se un nemico tocca la **scia** o te, perdi uno dei 3 **cuori**.',
      'Chiudi **gettoni**, **stelle** e nemici per fare più punti.',
    ],
  },
  volo: {
    id: 'volo',
    name: 'Il grande volo',
    tagline: 'Dondola, lascia e vola: quanta strada fai in un minuto?',
    duration: '60 secondi, se non cadi',
    rules: [
      '**Tieni premuto** per agganciarti e dondolare, **lascia** per volare.',
      'Hai **60 secondi** per andare lontano, ma se cadi è finita.',
      'I **trampolini** ti salvano, i **palloncini** scoppiano presto.',
      'Metri, **cerchi di fuoco** e **capriole** in aria fanno punti.',
    ],
  },
}
