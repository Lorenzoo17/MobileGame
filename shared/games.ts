/** Catalogo dei giochi: quello che l'app mostra. Le regole che il server applica stanno in server/games. */

export const GAME_IDS = ['traghetto', 'fetta', 'luci', 'torre', 'cilindri', 'valigia', 'rullo', 'trenino'] as const
export type GameId = (typeof GAME_IDS)[number]

export type GameInfo = {
  /** Un gioco del catalogo, o uno che questa versione dell'app non conosce ancora. */
  id: GameId | (string & {})
  name: string
  tagline: string
  duration: string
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
    tagline: 'Disegna la rotta più ricca.',
    duration: '45–90 secondi',
    rules: [
      'Tocca le isole per disegnare la rotta dal Porto alla Boa.',
      'Fai salire più passeggeri che puoi.',
      'Ogni tratto consuma carburante: deve bastare fino alla Boa.',
      'Più passeggeri porti, più amici batti: ogni amico battuto vale punti in classifica.',
    ],
  },
  fetta: {
    id: 'fetta',
    name: 'La fetta perfetta',
    tagline: 'Dividi il dolce come vogliono gli invitati.',
    duration: '30–50 secondi',
    rules: [
      'Un amico chiede una fetta: taglia il dolce con un colpo dritto.',
      'Correggi con le maniglie, poi conferma.',
      'Tre dolci, sempre più difficili e con meno tempo.',
      'Vince chi sbaglia di meno. Se esci a metà, la sfida è persa.',
    ],
  },
  luci: {
    id: 'luci',
    name: 'Luci nella notte',
    tagline: 'Riaccendi le facce del tendone nel giusto ordine.',
    duration: 'finché non sbagli',
    rules: [
      'Le facce del tendone si accendono una alla volta: guarda bene.',
      'Poi toccale nello stesso ordine. La stessa faccia può accendersi due volte.',
      'Senza fine: a ogni livello due lampi in più, sempre più veloci. Al primo tocco sbagliato la partita è finita.',
      'Vince chi riaccende più luci di fila. Se esci a metà, la sfida è persa.',
    ],
  },
  torre: {
    id: 'torre',
    name: 'Torre di peluche',
    tagline: 'Impila i premi senza farli cadere.',
    duration: 'finché non cade un premio',
    rules: [
      'Il premio oscilla sopra la pila: tocca per lasciarlo cadere dritto.',
      'Il punto giallo sotto il premio deve finire sul ripiano di quello di sotto. Se finisce nel vuoto il premio cade e la partita è finita.',
      'Senza fine: una torre dopo l’altra, sempre più veloci. Dagli ultimi 3 premi della seconda torre la pedana comincia a scorrere; dalla terza scorre da subito, e accelera.',
      'Vince chi impila più premi in tutto. Se esci a metà, la sfida è persa.',
    ],
  },
  cilindri: {
    id: 'cilindri',
    name: 'Sotto il cilindro',
    tagline: 'Segui la stella mentre i cilindri si scambiano.',
    duration: 'finché non sbagli',
    rules: [
      'I cilindri si alzano: guarda dove sono i premi. Poi si scambiano.',
      'Quando si fermano, tocca il cilindro della stella. Dal secondo giro, poi, quello del cuore.',
      'Senza fine: a ogni giro due scambi in più, sempre più veloci. Al primo premio sbagliato la partita è finita.',
      'Ogni premio trovato vale un punto. Se esci a metà, la sfida è persa.',
    ],
  },
  valigia: {
    id: 'valigia',
    name: 'La valigia dei premi',
    tagline: 'Porta a casa i premi più preziosi. Lo spazio è poco.',
    duration: '2–3 minuti',
    rules: [
      'Tre valigie, una dopo l’altra: ognuna più grande, con più pezzi e più tempo (40, 55 e 70 secondi).',
      'Il numero su ogni pezzo è quanto vale. Non entrano tutti. Trascina i pezzi nella valigia; un tocco li ruota.',
      'Chiudi la valigia appena sei soddisfatto: ogni punto di valore vale 10, ogni secondo rimasto 1 (se dentro c’è almeno un pezzo). Allo zero vale com’è.',
      'Vince chi fa più punti nelle tre valigie; a parità, chi ha chiuso prima. Se esci a metà, la sfida è persa.',
    ],
  },
  rullo: {
    id: 'rullo',
    name: 'Rullo di colore',
    tagline: 'Fai rotolare il tuo avatar e colora tutta la pedana.',
    duration: '60 secondi',
    rules: [
      'Il blocco parte in piedi. Scorri o tocca una freccia per farlo rotolare.',
      'In piedi colora una casella, disteso due. Il colore resta.',
      'Colorata tutta la pedana, arriva la prossima, con forme a L e buchi. Se cadi nel vuoto ricominci la pedana.',
      'In 60 secondi vince chi finisce più pedane; a parità, più caselle colorate, poi meno mosse. Se esci a metà, la sfida è persa.',
    ],
  },
  trenino: {
    id: 'trenino',
    name: 'Trenino a gettoni',
    tagline: 'Poche mosse per arrivare alla bandiera. Scegli bene la strada.',
    duration: 'finché non resti a secco',
    rules: [
      'Scorri o usa le frecce: ogni casella costa una mossa. Guarda la mappa prima di partire, non si torna indietro.',
      'Un gettone dà 3 mosse ma aggancia un vagone, e il trenino non può passare su sé stesso.',
      'Senza fine: mappe sempre più complesse, con casse, assi che cadono dopo il passaggio e cancelli da aprire con il pulsante rosso. Se finisci le mosse o il tempo, la partita è finita.',
      'Ogni bandiera vale 10 punti, più 1 per ogni mossa avanzata; a parità, chi ha fatto prima. Se esci a metà, la sfida è persa.',
    ],
  },
}
