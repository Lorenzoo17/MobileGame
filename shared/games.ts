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
  gravita: {
    id: 'gravita',
    name: 'La casa sottosopra',
    tagline: 'Corri sul pavimento e sul soffitto, più lontano che puoi.',
    duration: 'finché non sbatti',
    rules: [
      'Corri da solo: ogni **tocco** capovolge la gravità.',
      'Puoi toccare anche **in volo**, quante volte vuoi.',
      'Evita le **spine** e usa i **tappeti volanti** come appoggio.',
      'Un punto al metro, cinque a **gettone**. Primo urto: è finita.',
    ],
  },
  equilibrio: {
    id: 'equilibrio',
    name: 'Equilibrio precario',
    tagline: 'Una corda, un’asta e tanto vento: non finire nella rete!',
    duration: 'finché non cadi',
    rules: [
      'Cammini da solo: se pendi da un lato, **tocca dall’altro**.',
      'Il **vento** ti spinge, e chi si posa sull’**asta** la fa pendere.',
      'Ogni metro è un punto. Da **dritto** vale doppio, **di corsa** anche.',
      'Le **torri** ti raddrizzano, ma poi la corda balla di più.',
    ],
  },
  riflessi: {
    id: 'riflessi',
    name: 'Riflessi pronti',
    tagline: 'Quando il lampione si accende, tocca subito.',
    duration: '5 prove, meno di un minuto',
    rules: [
      'Aspetta che il lampione si **accenda di verde**, poi tocca subito.',
      'Se tocchi **troppo presto**, la prova vale un secondo intero.',
      'Sono **5 prove**: vince la media più bassa.',
    ],
  },
  conti: {
    id: 'conti',
    name: 'Conti al volo',
    tagline: 'Dieci conti a mente, contro il tempo.',
    duration: 'un minuto o meno',
    rules: [
      'Fai **10 conti**, dal più facile al più difficile.',
      'Tocca la **risposta giusta** fra le quattro.',
      'Ogni errore ti costa **4 secondi**.',
      'Vince chi finisce **prima**.',
    ],
  },
  centro: {
    id: 'centro',
    name: 'Dritto al centro',
    tagline: 'Trova a occhio il punto di mezzo di ogni figura.',
    duration: '5 figure, circa un minuto',
    rules: [
      '**Trascina** il mirino proprio al centro della figura.',
      'Quando ti convince, premi **Fatto**.',
      'Sono **5 figure**: vince la percentuale più alta.',
    ],
  },
  blocchi: {
    id: 'blocchi',
    name: 'Blocco su blocco',
    tagline: 'Ferma i blocchi al momento giusto e sali più in alto.',
    duration: 'finché resta un pezzo',
    rules: [
      '**Tocca** quando il blocco è sopra la torre.',
      'Quello che **sporge** si taglia, e il prossimo è più piccolo.',
      'Con **4 centri di fila** il blocco torna a crescere.',
      'Se lo **manchi** del tutto, è finita.',
    ],
  },
  coltelli: {
    id: 'coltelli',
    name: 'Lancio dei coltelli',
    tagline: 'Pianta i coltelli nel legno senza toccare gli altri.',
    duration: 'finché non ne colpisci uno',
    rules: [
      '**Tocca** per lanciare un coltello nel bersaglio che gira.',
      'Se colpisci un **altro coltello**, è finita.',
      'Un coltello vale 1 punto, la **stella** ne vale 3.',
      'Finiti i coltelli arriva un bersaglio **più difficile**.',
    ],
  },
  frecce: {
    id: 'frecce',
    name: 'Segui la freccia',
    tagline: 'Striscia il dito dove dice la freccia, più svelto che puoi.',
    duration: '30 secondi',
    rules: [
      '**Striscia** il dito nella direzione della freccia.',
      'Hai **30 secondi**, che partono dalla prima strisciata.',
      'Se **sbagli** resti fermo un attimo.',
      'Vince chi ne segue **di più**.',
    ],
  },
  serpente: {
    id: 'serpente',
    name: 'Il serpentone',
    tagline: 'Mangia le caramelle e non morderti la coda.',
    duration: 'finché non sbatti',
    rules: [
      '**Striscia** il dito per far girare il serpente.',
      'Ogni **caramella** lo allunga e lo fa andare più svelto.',
      'Se tocca il **bordo** o la sua **coda**, è finita.',
    ],
  },
  corda: {
    id: 'corda',
    name: 'Salta la corda',
    tagline: 'Un salto a ogni giro, sempre più svelti.',
    duration: 'finché non inciampi',
    rules: [
      '**Tocca** per saltare quando la corda arriva ai piedi.',
      'La corda **accelera**, e ogni tanto cambia ritmo.',
      'Conta i salti: al primo **inciampo** è finita.',
    ],
  },
  cronometro: {
    id: 'cronometro',
    name: 'Tempo scaduto',
    tagline: 'Ferma il cronometro al secondo giusto, senza guardarlo.',
    duration: '3 prove, mezzo minuto',
    rules: [
      'Ferma il **cronometro** esattamente al tempo scritto in alto.',
      'Dopo il primo secondo i numeri **spariscono**: conta tu.',
      'Sono **3 prove**, ognuna con un tempo diverso.',
      'Vince chi sbaglia di **meno**, sommando le tre prove.',
    ],
  },
  palloncini: {
    id: 'palloncini',
    name: 'Uno dopo l’altro',
    tagline: 'Venti palloncini da scoppiare in ordine, contro il tempo.',
    duration: 'mezzo minuto o meno',
    rules: [
      'Scoppia i **20 palloncini** in ordine, dall’1 al 20.',
      'In alto leggi sempre il **numero** da cercare.',
      'Ogni palloncino sbagliato ti costa **2 secondi**.',
      'Vince chi finisce **prima**.',
    ],
  },
  colori: {
    id: 'colori',
    name: 'Il colore bugiardo',
    tagline: 'C’è scritto rosso, ma è verde: non farti ingannare.',
    duration: '30 secondi',
    rules: [
      'Tocca il colore dell’**inchiostro**, non quello che leggi.',
      'Se il cartello dice **LEGGI**, tocca invece il colore scritto.',
      'Dopo **5 giuste di fila** ognuna vale 2, dopo 10 vale 3.',
      'Hai **30 secondi**, che partono dalla prima risposta.',
    ],
  },
  rana: {
    id: 'rana',
    name: 'Salto al millimetro',
    tagline: 'Carica il salto e atterra nel mezzo della ninfea.',
    duration: 'finché non cadi in acqua',
    rules: [
      '**Tieni premuto** per caricare il salto, poi lascia.',
      'Più carichi, più la ranocchia salta **lontano**.',
      'Il **centro** della ninfea vale 3 punti, il bordo 1.',
      'Se cade in **acqua**, è finita.',
    ],
  },
  intruso: {
    id: 'intruso',
    name: 'Trova l’intruso',
    tagline: 'Sembrano tutti uguali, ma uno ti sta ingannando.',
    duration: '45 secondi',
    rules: [
      'Uno è un po’ **diverso** dagli altri: toccalo.',
      'Può cambiare un **occhio**, il sorriso, un sopracciglio o la sagoma.',
      'A ogni intruso trovato diventa **più difficile**.',
      'Hai **45 secondi**: ogni errore te ne toglie 3.',
    ],
  },
  misura: {
    id: 'misura',
    name: 'Quanto è lungo?',
    tagline: 'Guarda bene la misura, poi rifalla a memoria.',
    duration: '5 prove, circa un minuto',
    rules: [
      'Guarda la figura: dopo **2 secondi** sparisce.',
      '**Trascina** il dito per rifarla grande uguale.',
      'Quando ti convince, premi **Fatto**.',
      'Sono **5 figure**: vince chi sbaglia di meno.',
    ],
  },
  ghiaccio: {
    id: 'ghiaccio',
    name: 'Non farlo cadere',
    tagline: 'Un cubetto di ghiaccio, un vassoio che balla e il tuo dito.',
    duration: 'finché non cade',
    rules: [
      'Il vassoio dondola: **trascina** il dito per raddrizzarlo.',
      'Il ghiaccio si scioglie, e scivola sempre **di più**.',
      'Fai 10 punti al secondo, **il doppio** nella zona al centro.',
      'Se il cubetto **cade**, è finita.',
    ],
  },
  mosca: {
    id: 'mosca',
    name: 'Acchiappa la mosca',
    tagline: 'È svelta, dispettosa e circondata da farfalle.',
    duration: '30 secondi',
    rules: [
      '**Tocca la mosca**: vale 10 punti, e la prossima è più svelta.',
      'Lascia stare le **farfalle**: te ne tolgono 10.',
      'Anche un tocco **a vuoto** costa: 5 punti in meno.',
      'Hai **30 secondi**.',
    ],
  },
  quanti: {
    id: 'quanti',
    name: 'Quanti erano?',
    tagline: 'Un’occhiata sola, poi dì quante cose c’erano.',
    duration: '6 prove, meno di un minuto',
    rules: [
      'Un mucchio di cose appare per **meno di un secondo**.',
      '**Trascina** per scegliere quante erano, poi premi Fatto.',
      'Più ci vai **vicino**, più punti fai.',
      'Se indovini il numero **esatto**, 50 punti in più.',
    ],
  },
  gonfia: {
    id: 'gonfia',
    name: 'Gonfia e scoppia',
    tagline: 'Destra, sinistra, destra, sinistra: finché non fa bum.',
    duration: '15 secondi o poco più',
    rules: [
      'Premi le due pompe **una volta per una**, più svelto che puoi.',
      'Se premi due volte **la stessa**, il palloncino perde aria.',
      'Fai scoppiare **3 palloncini**, uno più grande dell’altro.',
      'Vince chi finisce **prima**.',
    ],
  },
  polarita: {
    id: 'polarita',
    name: 'Positivo o negativo?',
    tagline: 'Scintille rosse, scintille blu e un magnete che cambia idea.',
    duration: 'finché non sbagli',
    rules: [
      'Ogni **tocco** cambia colore al magnete: rosso, blu, rosso, blu.',
      'Il magnete **attira** il suo colore e **respinge** l’altro.',
      'Attira le scintille **buone**, respingi quelle con le **spine**.',
      'Vanno sempre più svelte: al primo **sbaglio** è finita.',
    ],
  },
  pollaio: {
    id: 'pollaio',
    name: 'Il pollaio',
    tagline: 'Chi entra, chi esce, chi ci ripensa: tu tieni il conto.',
    duration: 'finché non perdi il conto',
    rules: [
      'Le galline entrano ed escono dalle **due porte** della casetta.',
      'Attento: qualcuna arriva sulla porta e poi **ci ripensa**.',
      'Alla fine tocca il numero di quelle rimaste **dentro**.',
      'A ogni giro sono più svelte: al primo **sbaglio** è finita.',
    ],
  },
  cerchio: {
    id: 'cerchio',
    name: 'Il cerchio perfetto',
    tagline: 'Un tratto solo, a mano libera: quanto ti viene tondo?',
    duration: '3 prove, meno di un minuto',
    rules: [
      'Disegna un cerchio con **un tratto solo**, senza alzare il dito.',
      'Conta quanto è **tondo**, regolare e ben **chiuso**.',
      'Fallo **grande**: se è troppo piccolo non vale, e lo rifai.',
      'Hai **3 prove**: vale la migliore.',
    ],
  },
  lampadine: {
    id: 'lampadine',
    name: 'Spegni tutto',
    tagline: 'Il luna park chiude, ma le lampadine non vogliono dormire.',
    duration: 'finché non si accendono tutte',
    rules: [
      'Tocca le lampadine **accese** per spegnerle.',
      'Le **rosa** vogliono due tocchi, le **azzurre** tienile premute.',
      'Se ne tocchi una **spenta**, si riaccende.',
      'Quando sono accese **tutte insieme**, è finita.',
    ],
  },
  uova: {
    id: 'uova',
    name: 'Uova al volo',
    tagline: 'Un cestino, cinque galline e uova che cadono dappertutto.',
    duration: 'finché hai vite',
    rules: [
      '**Trascina** il cestino: l’uovo bianco vale 1, il **dorato** 3.',
      'Quello **a molla** rimbalza a terra e cambia strada: vale 2.',
      'Le uova verdi sono **marce**: lasciale cadere.',
      'Hai **3 vite**: ne perdi una a ogni uovo rotto o marcio preso.',
    ],
  },
}
