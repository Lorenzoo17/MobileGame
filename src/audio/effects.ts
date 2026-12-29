import { breath, DRUMS, INSTRUMENTS, tone, type Out } from './synth.ts'
import type { Instrument } from './songs.ts'

/*
 * I suoni brevi: i pulsanti dell'app, i segnali comuni a tutte le partite, e quelli di ogni gioco.
 * Ogni ricetta riceve quando suonare e un numero "n" facoltativo, che di solito la fa salire di tono.
 */

type Recipe = (out: Out, at: number, n: number) => void

/** Una scala che suona bene in qualunque ordine: serve quando le note le decide chi gioca. */
const LADDER = [0, 2, 4, 7, 9]
const rung = (n: number, base = 72) => {
  const i = Math.max(0, Math.min(14, Math.floor(n)))
  return base + 12 * Math.floor(i / LADDER.length) + LADDER[i % LADDER.length]!
}

/** Qualche nota in fila. */
function run(out: Out, at: number, instrument: Instrument, midis: number[], gap: number, level: number, seconds = gap) {
  midis.forEach((midi, i) => INSTRUMENTS[instrument](out, { midi, at: at + i * gap, seconds, level }))
}

/** Un tonfo di legno: più n è alto, più è secco. */
const knock = (out: Out, at: number, freq: number, level: number) => {
  tone(out, { wave: 'triangle', freq, slide: freq * 0.6, glide: 0.08, at, level, attack: 0.001, decay: 0.11 })
  breath(out, { filter: 'bandpass', freq: freq * 5, q: 0.8, at, level: level * 0.2, attack: 0.001, decay: 0.04 })
}
/** Uno schizzo d'acqua. */
const splash = (out: Out, at: number, level: number, high = 1) => {
  breath(out, { filter: 'bandpass', freq: 700 * high, slide: 2100 * high, q: 0.9, at, level, attack: 0.02, decay: 0.24 })
  tone(out, { freq: 420 * high, slide: 860 * high, glide: 0.09, at: at + 0.05, level: level * 0.3, attack: 0.005, decay: 0.09 })
}
/** Una botta con i pezzi che saltano. */
const smash = (out: Out, at: number, level: number) => {
  breath(out, { filter: 'lowpass', freq: 2400, slide: 260, at, level, attack: 0.001, decay: 0.4 })
  tone(out, { freq: 170, slide: 55, glide: 0.2, at, level: level * 0.9, attack: 0.001, decay: 0.32 })
  for (const [i, freq] of [620, 480, 540].entries()) knock(out, at + 0.12 + i * 0.09, freq, level * (0.3 - i * 0.07))
}

/** I chicchi che scoppiano: tanti schiocchi vicini, mai alla stessa distanza. */
const pops = (out: Out, at: number, count: number, level: number) => {
  for (let i = 0; i < count; i++) {
    const when = at + i * 0.045 + ((i * 7) % 5) * 0.009
    const freq = 620 + ((i * 5) % 7) * 90
    tone(out, { freq, slide: freq * 2.1, glide: 0.025, at: when, level, attack: 0.001, decay: 0.045 })
    breath(out, { filter: 'bandpass', freq: 2600, q: 1, at: when, level: level * 0.5, attack: 0.001, decay: 0.025 })
  }
}

const RECIPES = {
  // ---------------------------------------------------------------- I pulsanti dell'app
  'ui.primary': (out, at) => run(out, at, 'marimba', [72, 79], 0.055, 0.34),
  'ui.tap': (out, at) => run(out, at, 'marimba', [74], 0.05, 0.28),
  'ui.back': (out, at) => run(out, at, 'marimba', [72, 67], 0.055, 0.26),
  'ui.tab': (out, at) => run(out, at, 'marimba', [79], 0.05, 0.24),
  'ui.on': (out, at) => run(out, at, 'carillon', [76, 83], 0.06, 0.16),
  'ui.off': (out, at) => run(out, at, 'carillon', [83, 76], 0.06, 0.14),
  'ui.error': (out, at) => run(out, at, 'clarinetto', [62, 58], 0.11, 0.26),

  // ---------------------------------------------------------------- Uguali in ogni partita
  'game.start': (out, at) => run(out, at, 'carillon', [67, 72, 76, 79], 0.075, 0.2),
  /** Un livello superato. */
  'game.win': (out, at) => {
    run(out, at, 'trombetta', [72, 76, 79], 0.085, 0.2)
    INSTRUMENTS.trombetta(out, { midi: 84, at: at + 0.255, seconds: 0.35, level: 0.22 })
    run(out, at + 0.255, 'carillon', [88, 91, 96], 0.06, 0.12)
  },
  /** La partita finisce qui: dispiaciuto, ma non cattivo. */
  'game.over': (out, at) => run(out, at, 'clarinetto', [67, 64, 60], 0.17, 0.3, 0.2),
  /** Gli ultimi secondi. */
  'game.tick': (out, at) => DRUMS.legnetto(out, at, 0.5),

  // ---------------------------------------------------------------- Traghetto
  /** Si attracca a un'isola: acqua, e una nota più alta per ogni fermata. */
  'ferry.sail': (out, at, n) => {
    splash(out, at, 0.3, 0.9)
    INSTRUMENTS.carillon(out, { midi: rung(n), at: at + 0.09, seconds: 0.2, level: 0.18 })
  },
  'ferry.undo': (out, at) => {
    splash(out, at, 0.22, 0.6)
    run(out, at, 'marimba', [67, 62], 0.07, 0.2)
  },
  /** Di là non si va. */
  'ferry.no': (out, at) => knock(out, at, 190, 0.3),
  /** Tempo finito prima di arrivare alla Boa. */
  'ferry.miss': (out, at) => run(out, at, 'clarinetto', [62, 57], 0.16, 0.3, 0.18),
  /** Si apre la mappa di un altro viaggio. */
  'ferry.next': (out, at) => {
    splash(out, at, 0.2, 0.7)
    run(out, at + 0.05, 'marimba', [67, 74], 0.08, 0.2)
  },
  /** La sirena del traghetto. */
  'ferry.horn': (out, at) => {
    for (const freq of [233, 294, 349]) {
      tone(out, {
        wave: 'sawtooth',
        freq: freq * 0.98,
        slide: freq,
        glide: 0.08,
        at,
        level: 0.13,
        attack: 0.05,
        hold: 0.5,
        decay: 0.25,
        soft: 1100,
      })
    }
  },

  // ---------------------------------------------------------------- Ripeti la sequenza
  /** Ogni faccia ha la sua nota, sempre la stessa: ci si può aiutare con l'orecchio. */
  'lights.face': (out, at, n) => {
    const midi = [72, 74, 76, 79, 81, 84][n % 6]!
    INSTRUMENTS.carillon(out, { midi, at, seconds: 0.3, level: 0.3 })
    INSTRUMENTS.organetto(out, { midi, at, seconds: 0.2, level: 0.1 })
  },
  'lights.wrong': (out, at) => {
    for (const freq of [147, 156]) tone(out, { wave: 'square', freq, at, level: 0.14, attack: 0.005, hold: 0.16, decay: 0.12, soft: 900 })
  },

  // ---------------------------------------------------------------- La torre dei premi
  /** La gru porta un premio: un cigolio di catena. */
  'tower.crane': (out, at) => {
    for (let i = 0; i < 3; i++)
      tone(out, { wave: 'triangle', freq: 900 + i * 120, slide: 760, at: at + i * 0.06, level: 0.16, attack: 0.002, decay: 0.05 })
  },
  'tower.drop': (out, at) => tone(out, { freq: 1250, slide: 380, glide: 0.42, at, level: 0.13, attack: 0.01, hold: 0.3, decay: 0.12 }),
  /** Appoggiato: più la torre è alta, più la nota sale. */
  'tower.land': (out, at, n) => {
    knock(out, at, 210, 0.6)
    INSTRUMENTS.marimba(out, { midi: rung(n), at: at + 0.02, seconds: 0.2, level: 0.28 })
  },
  'tower.fall': (out, at) => {
    tone(out, { freq: 520, slide: 130, glide: 0.45, at, level: 0.18, attack: 0.01, hold: 0.3, decay: 0.15, vibrato: [9, 60] })
    smash(out, at + 0.5, 0.5)
  },

  // ---------------------------------------------------------------- Le tre tazze
  'cups.lift': (out, at) => run(out, at, 'marimba', [67, 71, 74], 0.05, 0.2),
  'cups.lower': (out, at) => {
    knock(out, at, 240, 0.4)
    knock(out, at + 0.04, 270, 0.3)
  },
  /** Due cilindri che si scambiano strisciando sul tavolo. */
  'cups.swap': (out, at) => breath(out, { filter: 'bandpass', freq: 900, slide: 1900, q: 1.4, at, level: 0.26, attack: 0.05, decay: 0.16 }),
  'game.right': (out, at, n) => run(out, at, 'carillon', n ? [79, 83, 86, 91] : [76, 79, 84], 0.07, 0.24),
  'game.wrong': (out, at) => run(out, at, 'clarinetto', [58, 53], 0.14, 0.3, 0.16),

  // ---------------------------------------------------------------- La valigia
  'suitcase.grab': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 1300, slide: 2400, q: 1.2, at, level: 0.4, attack: 0.008, decay: 0.1 }),
  'suitcase.turn': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 1700, slide: 900, q: 1.3, at, level: 0.3, attack: 0.01, decay: 0.09 })
    DRUMS.legnetto(out, at + 0.07, 0.4)
  },
  /** Messo al suo posto fra i vestiti. */
  'suitcase.place': (out, at, n) => {
    breath(out, { filter: 'lowpass', freq: 700, at, level: 0.45, attack: 0.003, decay: 0.12 })
    INSTRUMENTS.marimba(out, { midi: rung(n, 67), at: at + 0.02, seconds: 0.2, level: 0.24 })
  },
  'suitcase.back': (out, at) => run(out, at, 'marimba', [64, 60], 0.06, 0.18),
  /** La cerniera e poi gli scatti delle chiusure. */
  'suitcase.close': (out, at) => {
    for (let i = 0; i < 12; i++)
      breath(out, { filter: 'bandpass', freq: 2100 + i * 160, q: 3, at: at + i * 0.024, level: 0.16, attack: 0.001, decay: 0.02 })
    knock(out, at + 0.36, 320, 0.5)
    knock(out, at + 0.46, 380, 0.5)
  },

  // ---------------------------------------------------------------- Rullo di colore
  /** Il blocco che si ribalta. */
  'roller.roll': (out, at) => knock(out, at, 165, 0.42),
  /** Caselle nuove colorate. */
  'roller.paint': (out, at, n) => {
    knock(out, at, 165, 0.36)
    INSTRUMENTS.gettone(out, { midi: rung(n, 69), at: at + 0.01, seconds: 0.12, level: 0.24 })
  },
  'roller.fall': (out, at) =>
    tone(out, { wave: 'triangle', freq: 640, slide: 90, glide: 0.5, at, level: 0.26, attack: 0.005, hold: 0.36, decay: 0.16 }),

  // ---------------------------------------------------------------- Trenino a gettoni
  /** Ciuf. */
  'train.move': (out, at, n) => {
    breath(out, { filter: 'bandpass', freq: n % 2 ? 950 : 1250, q: 0.8, at, level: 0.32, attack: 0.012, decay: 0.12 })
    DRUMS.legnetto(out, at + 0.1, 0.25)
  },
  /** Un gettone, e il vagone nuovo che si aggancia. */
  'train.token': (out, at) => {
    run(out, at, 'gettone', [83, 88], 0.07, 0.24, 0.2)
    knock(out, at + 0.16, 420, 0.3)
  },
  'train.bump': (out, at) => knock(out, at, 150, 0.4),
  'train.whistle': (out, at) => {
    for (const [start, hold] of [
      [0, 0.1],
      [0.22, 0.38],
    ] as const)
      for (const freq of [622, 740, 932])
        tone(out, {
          wave: 'triangle',
          freq: freq * 0.97,
          slide: freq,
          glide: 0.06,
          at: at + start,
          level: 0.12,
          attack: 0.03,
          hold,
          decay: 0.1,
        })
  },

  // ---------------------------------------------------------------- Tennis in fiera
  /** La propria racchetta: un colpo pieno, sempre più acuto. */
  'tennis.hit': (out, at, n) => {
    tone(out, { freq: 480 + Math.min(20, n) * 12, slide: 260, glide: 0.07, at, level: 0.42, attack: 0.001, decay: 0.12 })
    breath(out, { filter: 'bandpass', freq: 1700, q: 1, at, level: 0.26, attack: 0.001, decay: 0.05 })
  },
  'tennis.rival': (out, at) => {
    tone(out, { freq: 360, slide: 210, glide: 0.07, at, level: 0.22, attack: 0.001, decay: 0.1 })
    breath(out, { filter: 'bandpass', freq: 1200, q: 1, at, level: 0.12, attack: 0.001, decay: 0.05 })
  },
  'tennis.bounce': (out, at) => tone(out, { freq: 210, slide: 130, glide: 0.06, at, level: 0.26, attack: 0.001, decay: 0.09 }),

  // ---------------------------------------------------------------- Canoa fra le rapide
  /** La pagaia entra in acqua. */
  'canoe.stroke': (out, at, n) => splash(out, at, 0.34, n % 2 ? 1 : 0.85),
  'canoe.crash': (out, at) => {
    smash(out, at, 0.55)
    splash(out, at + 0.12, 0.45, 0.7)
  },

  // ---------------------------------------------------------------- Corsa al tramonto
  'runner.jump': (out, at) =>
    tone(out, { wave: 'triangle', freq: 330, slide: 760, glide: 0.13, at, level: 0.24, attack: 0.005, hold: 0.05, decay: 0.12 }),
  'runner.land': (out, at) => {
    knock(out, at, 130, 0.24)
    breath(out, { filter: 'bandpass', freq: 800, q: 0.7, at, level: 0.1, attack: 0.004, decay: 0.08 })
  },
  /** Ogni cento metri, sul fiume e nella corsa. */
  'game.mark': (out, at, n) => run(out, at, 'carillon', [rung(n, 76), rung(n + 2, 76)], 0.07, 0.16),
  'runner.crash': (out, at) => smash(out, at, 0.6),

  // ---------------------------------------------------------------- La pista delle biglie
  'marbles.launch': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 420, slide: 900, q: 1, at, level: 0.24, attack: 0.03, decay: 0.3 })
    tone(out, { freq: 700, slide: 520, at, level: 0.16, attack: 0.001, decay: 0.06 })
  },
  /** Vetro contro vetro. */
  'marbles.clack': (out, at) => {
    tone(out, { freq: 2350, at, level: 0.24, attack: 0.001, decay: 0.07 })
    tone(out, { freq: 3700, at, level: 0.12, attack: 0.001, decay: 0.05 })
  },
  /** Vetro contro legno. */
  'marbles.wood': (out, at) => {
    knock(out, at, 380, 0.34)
    tone(out, { freq: 1500, at, level: 0.08, attack: 0.001, decay: 0.05 })
  },
  'marbles.gutter': (out, at) => {
    for (let i = 0; i < 4; i++) knock(out, at + i * 0.075, 300 - i * 34, 0.36 - i * 0.06)
  },
  /** Ferma: più è vicina, più le note salgono (n da 0 a 3). */
  'marbles.stop': (out, at, n) => run(out, at, 'carillon', [72, 76, 79, 84].slice(0, 1 + Math.max(0, Math.min(3, n))), 0.07, 0.2),

  // ---------------------------------------------------------------- Gelati al volo
  /** Una pallina sul cono: più il gelato è alto, più la nota sale. */
  'gelato.scoop': (out, at, n) => {
    tone(out, { freq: 260 + n * 40, slide: 520 + n * 60, glide: 0.06, at, level: 0.24, attack: 0.004, decay: 0.09 })
    INSTRUMENTS.marimba(out, { midi: rung(n), at: at + 0.03, seconds: 0.1, level: 0.24 })
  },
  /** Consegnato: din, la cassa. */
  'gelato.served': (out, at) => {
    run(out, at, 'carillon', [84, 88], 0.075, 0.22)
    breath(out, { filter: 'highpass', freq: 5200, at: at + 0.08, level: 0.06, attack: 0.002, decay: 0.14 })
  },
  'gelato.splat': (out, at) => {
    breath(out, { filter: 'lowpass', freq: 1300, slide: 260, at, level: 0.5, attack: 0.002, decay: 0.2 })
    tone(out, { freq: 330, slide: 95, glide: 0.2, at, level: 0.32, attack: 0.002, decay: 0.2 })
  },
  /** Un cliente se ne va senza gelato. */
  'gelato.lost': (out, at) => run(out, at, 'clarinetto', [63, 58], 0.13, 0.26, 0.15),
  /** Il campanello della porta. */
  'gelato.guest': (out, at) => run(out, at, 'carillon', [91], 0.05, 0.09),

  // ---------------------------------------------------------------- La banda stonata
  /** Una stecca: la tromba che stride, la fisarmonica su due tasti vicini, il tamburo di sbieco. n è il musicista. */
  'band.flat': (out, at, n) => {
    if (n === 0) {
      for (const freq of [415, 446])
        tone(out, { wave: 'sawtooth', freq, slide: freq * 0.8, glide: 0.2, at, level: 0.2, attack: 0.01, decay: 0.24, soft: 1900 })
    } else if (n === 1) {
      for (const freq of [294, 311, 330])
        tone(out, { wave: 'sawtooth', freq, slide: freq * 0.93, at, level: 0.15, attack: 0.015, decay: 0.25, soft: 1700 })
    } else {
      knock(out, at, 330, 0.3)
      knock(out, at + 0.05, 250, 0.22)
    }
  },
  /** Una fila lunga: i punti salgono, e il pubblico si scalda. Niente note, che stonerebbero con il brano. */
  'band.cheer': (out, at) => {
    DRUMS.triangolo(out, at, 1.3)
    DRUMS.triangolo(out, at + 0.09, 1.3)
    breath(out, { filter: 'bandpass', freq: 900, slide: 1700, q: 0.8, at, level: 0.13, attack: 0.12, hold: 0.1, decay: 0.45 })
  },
  /** Gli applausi, più o meno forti (n da 0 a 1). */
  'band.applause': (out, at, n) => {
    const claps = 14 + Math.round(n * 34)
    for (let i = 0; i < claps; i++) {
      // Sparsi ma sempre uguali: più fitti all'inizio.
      const t = 1.7 * ((i * 0.618) % 1) ** 1.4
      breath(out, { filter: 'bandpass', freq: 1100 + ((i * 397) % 900), q: 1.1, at: at + t, level: 0.16, attack: 0.001, decay: 0.05 })
    }
    breath(out, { filter: 'bandpass', freq: 1000, slide: 1400, q: 0.6, at, level: 0.03 + n * 0.06, attack: 0.25, hold: 0.7, decay: 0.8 })
  },

  // ---------------------------------------------------------------- Ingorgo alla fiera
  /** Una frenata corta. */
  'traffic.stop': (out, at) => {
    tone(out, { wave: 'triangle', freq: 980, slide: 720, glide: 0.12, at, level: 0.16, attack: 0.008, decay: 0.12, soft: 2600 })
    breath(out, { filter: 'bandpass', freq: 2300, slide: 1500, q: 2, at, level: 0.1, attack: 0.006, decay: 0.13 })
    knock(out, at + 0.07, 210, 0.2)
  },
  /** Via: un colpetto di gas e un «tu-tu». */
  'traffic.go': (out, at) => {
    tone(out, { wave: 'sawtooth', freq: 95, slide: 190, glide: 0.16, at, level: 0.16, attack: 0.02, decay: 0.16, soft: 900 })
    run(out, at + 0.03, 'gettone', [74, 79], 0.07, 0.22)
  },
  /** Uno è passato. */
  'traffic.pass': (out, at, n) => run(out, at, 'marimba', [rung(n, 76)], 0.05, 0.2),
  /** Qualcuno si spazientisce. */
  'traffic.horn': (out, at) => {
    for (const start of [0, 0.17])
      for (const freq of [349, 440])
        tone(out, { wave: 'sawtooth', freq, at: at + start, level: 0.12, attack: 0.01, hold: start ? 0.2 : 0.06, decay: 0.06, soft: 1800 })
  },
  /** Arriva il trenino: la campanella e il fischio. */
  'traffic.train': (out, at) => {
    run(out, at, 'carillon', [84, 84, 84], 0.13, 0.16)
    for (const freq of [523, 659])
      tone(out, { freq: freq * 0.96, slide: freq, glide: 0.06, at: at + 0.1, level: 0.09, attack: 0.03, hold: 0.22, decay: 0.12 })
  },
  'traffic.crash': (out, at) => {
    smash(out, at, 0.6)
    tone(out, { wave: 'square', freq: 640, slide: 300, glide: 0.2, at: at + 0.03, level: 0.07, attack: 0.002, decay: 0.24, soft: 2200 })
  },

  // ---------------------------------------------------------------- La pesca magnetica
  /** Il filo che si srotola. */
  'fishing.drop': (out, at) => {
    tone(out, { wave: 'triangle', freq: 880, slide: 330, glide: 0.42, at, level: 0.13, attack: 0.01, decay: 0.44, soft: 2400 })
    for (let i = 0; i < 6; i++) knock(out, at + i * 0.07, 700 - i * 50, 0.05)
  },
  /** Una corrente si ferma e riparte dall'altra parte. */
  'fishing.turn': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 500, slide: 1500, q: 1.2, at, level: 0.2, attack: 0.25, decay: 0.5 })
    run(out, at, 'marimba', [79, 74, 79], 0.14, 0.2)
  },
  'fishing.splash': (out, at) => splash(out, at, 0.32, 0.8),
  /** Attaccato: un «clac» di ferro e una nota più alta se vale di più. */
  'fishing.catch': (out, at, n) => {
    knock(out, at, 900, 0.22)
    run(out, at + 0.04, 'marimba', [rung(n + 2), rung(n + 4)], 0.08, 0.28)
  },
  /** Preso in pieno. */
  'fishing.centre': (out, at, n) => {
    knock(out, at, 900, 0.22)
    run(out, at + 0.04, 'carillon', [rung(n), rung(n + 2), rung(n + 4)], 0.07, 0.22)
  },
  /** Uno scarto: un barattolo che rimbomba. */
  'fishing.junk': (out, at) => {
    for (const [i, freq] of [310, 240].entries()) {
      knock(out, at + i * 0.13, freq, 0.26)
      tone(out, { wave: 'square', freq: freq * 2.7, at: at + i * 0.13, level: 0.05, attack: 0.002, decay: 0.16, soft: 1900 })
    }
  },

  // ---------------------------------------------------------------- Taglia il filo
  /** Le forbici: due colpetti di ferro. */
  'wires.snip': (out, at) => {
    for (const [i, freq] of [2600, 3500].entries()) {
      breath(out, { filter: 'bandpass', freq, q: 3, at: at + i * 0.055, level: 0.34, attack: 0.001, decay: 0.05 })
      tone(out, { wave: 'triangle', freq: freq * 0.6, at: at + i * 0.055, level: 0.08, attack: 0.001, decay: 0.07 })
    }
  },
  /** Il pezzo che si spegne: la corrente cala, e una nota più alta a ogni livello. */
  'wires.off': (out, at, n) => {
    tone(out, { wave: 'sawtooth', freq: 330, slide: 70, glide: 0.3, at: at + 0.08, level: 0.1, attack: 0.005, decay: 0.32, soft: 1300 })
    run(out, at + 0.1, 'carillon', [rung(n), rung(n + 2)], 0.08, 0.2)
  },
  /** Un interruttore si sposta. */
  'wires.flip': (out, at) => {
    knock(out, at, 620, 0.3)
    knock(out, at + 0.07, 380, 0.26)
  },
  /** La bomba di coriandoli: un botto allegro, un fischio che sale e i coriandoli che ricadono. */
  'wires.boom': (out, at) => {
    smash(out, at, 0.55)
    tone(out, { freq: 420, slide: 1500, glide: 0.35, at: at + 0.06, level: 0.12, attack: 0.01, decay: 0.38 })
    run(out, at + 0.22, 'carillon', [96, 91, 88, 93, 86, 84, 88, 79], 0.075, 0.1)
  },

  // ---------------------------------------------------------------- Sciroppo nei tubi
  /** Una casella che si scopre. */
  'pipes.reveal': (out, at) => run(out, at, 'marimba', [76, 81], 0.04, 0.2),
  /** Un tubo preso in mano, e due tubi che si scambiano: vetro e ferro. */
  'pipes.pick': (out, at) => knock(out, at, 760, 0.2),
  'pipes.swap': (out, at) => {
    knock(out, at, 520, 0.24)
    knock(out, at + 0.06, 780, 0.22)
  },
  /** Quello non si sposta. */
  'pipes.no': (out, at) => knock(out, at, 190, 0.3),
  /** Lo sciroppo entra in un tubo: una bollicina, un po' più acuta ogni volta. */
  'pipes.flow': (out, at, n) => {
    const freq = 300 + 28 * Math.min(n, 16)
    tone(out, { freq, slide: freq * 1.9, glide: 0.07, at, level: 0.16, attack: 0.004, decay: 0.09 })
    tone(out, { freq: freq * 1.3, slide: freq * 2.3, glide: 0.06, at: at + 0.08, level: 0.1, attack: 0.004, decay: 0.07 })
  },
  /** La strada è pronta. */
  'pipes.ready': (out, at) => run(out, at, 'carillon', [79, 84, 88], 0.06, 0.16),
  /** Il rubinetto tutto aperto. */
  'pipes.gush': (out, at) => {
    knock(out, at, 430, 0.24)
    breath(out, { filter: 'bandpass', freq: 600, slide: 2400, q: 0.9, at, level: 0.24, attack: 0.05, decay: 0.45 })
  },
  /** La granita è pronta: il bicchiere si riempie. */
  'pipes.full': (out, at, n) => {
    splash(out, at, 0.26, 0.9)
    run(out, at + 0.08, 'carillon', [rung(n), rung(n + 2), rung(n + 4)], 0.08, 0.2)
  },
  'pipes.spill': (out, at) => {
    splash(out, at, 0.42, 0.7)
    splash(out, at + 0.16, 0.26, 1.1)
  },
  /** Il peperoncino: uno sfrigolio e un «ahi» che sale. */
  'pipes.hot': (out, at) => {
    breath(out, { filter: 'highpass', freq: 3200, at, level: 0.24, attack: 0.02, decay: 0.55 })
    tone(out, { wave: 'triangle', freq: 340, slide: 980, glide: 0.25, at: at + 0.05, level: 0.18, attack: 0.01, decay: 0.32 })
  },

  // ---------------------------------------------------------------- Popcorn al volo
  /** L'ago si ferma e i chicchi scoppiano: più si è al centro, più scoppi e più in alto (n da 0 a 10). */
  'popcorn.pop': (out, at, n) => {
    knock(out, at, 520, 0.26)
    INSTRUMENTS.carillon(out, { midi: rung(n / 2 + 2), at: at + 0.03, seconds: 0.2, level: 0.2 })
    pops(out, at + 0.04, 3 + Math.round(n / 2), 0.2)
  },
  'popcorn.blue': (out, at, n) => {
    knock(out, at, 640, 0.26)
    run(out, at + 0.03, 'carillon', [rung(n / 2 + 3), rung(n / 2 + 5)], 0.07, 0.2)
    pops(out, at + 0.04, 6 + Math.round(n / 2), 0.2)
  },
  /** A vuoto: una scossetta. */
  'popcorn.miss': (out, at) => {
    for (const freq of [118, 125]) tone(out, { wave: 'square', freq, at, level: 0.12, attack: 0.003, hold: 0.09, decay: 0.09, soft: 1100 })
    breath(out, { filter: 'highpass', freq: 4200, at, level: 0.1, attack: 0.002, decay: 0.1 })
  },
  /** Il secchiello è pieno. */
  'popcorn.full': (out, at, n) => {
    run(out, at, 'trombetta', [rung(n), rung(n + 2)], 0.09, 0.15)
    run(out, at + 0.18, 'carillon', [rung(n + 3), rung(n + 5)], 0.08, 0.18)
  },
  /** Bruciati: sfrigolano, e la macchina si spegne con uno sbuffo. */
  'popcorn.burn': (out, at) => {
    breath(out, { filter: 'highpass', freq: 3000, at, level: 0.24, attack: 0.01, decay: 0.6 })
    tone(out, { wave: 'triangle', freq: 300, slide: 90, glide: 0.45, at, level: 0.26, attack: 0.005, decay: 0.5 })
    pops(out, at + 0.05, 5, 0.12)
  },

  // ---------------------------------------------------------------- Lo scrigno dei premi
  /** La forcina che striscia sui dentini della serratura. */
  'lock.tick': (out, at) => breath(out, { filter: 'bandpass', freq: 3800, q: 3, at, level: 0.16, attack: 0.001, decay: 0.022 }),
  /** Il cilindro comincia a girare. */
  'lock.turn': (out, at) => {
    knock(out, at, 340, 0.2)
    for (let i = 0; i < 4; i++) tone(out, { freq: 1500 + i * 130, at: at + 0.04 + i * 0.05, level: 0.05, attack: 0.001, decay: 0.03 })
  },
  /** Bloccata: scricchiola, più acuta quando sta per rompersi (n da 0 a 8). */
  'lock.jam': (out, at, n) => {
    const freq = 210 + 34 * Math.min(8, n)
    tone(out, { wave: 'sawtooth', freq, slide: freq * 1.22, glide: 0.07, at, level: 0.13, attack: 0.004, decay: 0.09, soft: 1500 })
    knock(out, at + 0.05, freq * 1.6, 0.14)
  },
  /** La prima mandata. */
  'lock.half': (out, at) => {
    knock(out, at, 700, 0.3)
    run(out, at + 0.04, 'carillon', [79, 83], 0.07, 0.18)
  },
  /** Si apre: lo scatto, e i gettoni che saltano fuori. */
  'lock.open': (out, at, n) => {
    knock(out, at, 460, 0.36)
    run(out, at + 0.07, 'carillon', [rung(n), rung(n + 2), rung(n + 4), rung(n + 5)], 0.065, 0.2)
    for (let i = 0; i < 6; i++)
      tone(out, { freq: 2100 + ((i * 5) % 7) * 210, at: at + 0.2 + i * 0.055, level: 0.06, attack: 0.001, decay: 0.12 })
  },
  /** La forcina si spezza. */
  'lock.break': (out, at) => {
    breath(out, { filter: 'highpass', freq: 2600, at, level: 0.36, attack: 0.001, decay: 0.07 })
    knock(out, at, 900, 0.34)
    tone(out, { freq: 1900, slide: 700, glide: 0.2, at: at + 0.05, level: 0.12, attack: 0.002, decay: 0.26 })
    knock(out, at + 0.3, 620, 0.14)
    knock(out, at + 0.4, 560, 0.09)
  },

  // ---------------------------------------------------------------- Il biglietto segreto
  /** I biglietti distribuiti sul banco. */
  'ticket.deal': (out, at) => {
    for (let i = 0; i < 5; i++)
      breath(out, { filter: 'bandpass', freq: 2400 + i * 260, q: 1.4, at: at + i * 0.045, level: 0.2, attack: 0.002, decay: 0.035 })
  },
  /** Il timbro sul biglietto sbagliato, e una nota per ogni figura al posto giusto (n). */
  'ticket.try': (out, at, n) => {
    knock(out, at, 240, 0.4)
    breath(out, { filter: 'lowpass', freq: 1200, at, level: 0.2, attack: 0.002, decay: 0.06 })
    if (n > 0) run(out, at + 0.1, 'marimba', [67, 71, 74, 79].slice(0, n), 0.09, 0.3)
    else tone(out, { freq: 196, slide: 147, glide: 0.16, at: at + 0.1, level: 0.2, attack: 0.006, decay: 0.22 })
  },
  /** Il biglietto vincente: lo strappo e lo scampanellio. */
  'ticket.win': (out, at, n) => {
    breath(out, { filter: 'highpass', freq: 2800, at, level: 0.2, attack: 0.01, decay: 0.12 })
    run(out, at + 0.08, 'carillon', [rung(n), rung(n + 1), rung(n + 3), rung(n + 5)], 0.08, 0.22)
  },
  /** Prove o tempo finiti. */
  'ticket.lose': (out, at) => {
    knock(out, at, 180, 0.4)
    run(out, at + 0.08, 'marimba', [67, 63, 58], 0.13, 0.28)
  },

  // ---------------------------------------------------------------- Il pannello dei premi
  /** Il pannello nuovo che si accende, una fila dopo l'altra. */
  'panel.deal': (out, at) => run(out, at, 'marimba', [62, 65, 69, 74], 0.05, 0.22),
  /** Una figura presa: il tasto, e una nota che sale a ogni mossa (n). */
  'panel.pick': (out, at, n) => {
    knock(out, at, 330, 0.3)
    run(out, at + 0.02, 'marimba', [rung(n, 62)], 0.05, 0.3)
  },
  /** Fuori dalla riga giusta: un colpetto sordo. */
  'panel.no': (out, at) => tone(out, { wave: 'triangle', freq: 150, slide: 110, glide: 0.08, at, level: 0.3, attack: 0.003, decay: 0.11 }),
  /** Un premio vinto: i gettoni che cadono, di più al secondo e al terzo (n). */
  'panel.prize': (out, at, n) => run(out, at, 'gettone', [81, 86, 88, 93].slice(0, 1 + n), 0.07, 0.16),
  /** Tutti i premi del pannello. */
  'panel.all': (out, at, n) => run(out, at + 0.08, 'carillon', [rung(n), rung(n + 2), rung(n + 4), rung(n + 5)], 0.08, 0.22),
  /** Nessun premio, o tempo finito: la macchina si spegne. */
  'panel.lose': (out, at) => {
    tone(out, { wave: 'triangle', freq: 260, slide: 70, glide: 0.45, at, level: 0.3, attack: 0.01, decay: 0.5 })
    run(out, at + 0.1, 'marimba', [65, 62, 57], 0.13, 0.26)
  },

  // ---------------------------------------------------------------- Il ladro di caramelle
  /** Si sceglie dove andare. */
  'thief.tap': (out, at) => run(out, at, 'marimba', [76], 0.05, 0.16),
  /** Un passo in punta di piedi: un piede e l'altro (n) suonano un po' diversi. */
  'thief.step': (out, at, n) =>
    breath(out, { filter: 'bandpass', freq: n ? 520 : 430, q: 1.6, at, level: 0.11, attack: 0.002, decay: 0.045 }),
  /** Una caramella nel sacco: la nota sale a ogni presa (n). */
  'thief.candy': (out, at, n) => run(out, at, 'carillon', [rung(n + 2, 69), rung(n + 4, 69)], 0.07, 0.24),
  /** Un guardiano si è accorto di qualcosa. */
  'thief.alert': (out, at) => run(out, at, 'corda', [71, 77], 0.07, 0.3),
  /** In salvo con il sacco. */
  'thief.escape': (out, at, n) => run(out, at, 'marimba', [rung(n, 69), rung(n + 2, 69), rung(n + 4, 69), rung(n + 5, 69)], 0.085, 0.32),
  /** Una fiera nuova: si entra piano. */
  'thief.enter': (out, at) => run(out, at, 'corda', [57, 60, 64], 0.11, 0.24),
  /** Preso: il fischietto del guardiano. */
  'thief.caught': (out, at) => {
    for (const after of [0, 0.2])
      tone(out, { freq: 2100, slide: 2350, glide: 0.12, at: at + after, level: 0.13, attack: 0.01, decay: 0.16 })
    knock(out, at, 150, 0.4)
  },

  // ---------------------------------------------------------------- Magneti impazziti
  /** Un magnete si accende: un ronzio corto che sale. */
  'magnet.on': (out, at) =>
    tone(out, { freq: 95, slide: 150, glide: 0.12, at, level: 0.13, attack: 0.01, hold: 0.06, decay: 0.12, vibrato: [30, 60] }),
  /** Un anello: la nota sale di anello in anello (n). */
  'magnet.ring': (out, at, n) => run(out, at, 'marimba', [rung(n, 69), rung(n + 2, 69)], 0.06, 0.2),
  /** Proprio in mezzo: la stessa salita, che brilla. */
  'magnet.centre': (out, at, n) => run(out, at, 'carillon', [rung(n, 74), rung(n + 2, 74), rung(n + 4, 74)], 0.05, 0.2),
  'magnet.miss': (out, at) => run(out, at, 'corda', [60, 55], 0.12, 0.24),
  /** Rimbalzo sulla gomma. */
  'magnet.bounce': (out, at) => tone(out, { freq: 210, slide: 520, glide: 0.1, at, level: 0.2, attack: 0.004, hold: 0.03, decay: 0.14 }),
  /** Ferro contro ferro. */
  'magnet.clank': (out, at) => run(out, at, 'carillon', [83, 78], 0.02, 0.1),
  'magnet.spike': (out, at) => {
    run(out, at, 'corda', [54, 48], 0.05, 0.26)
    breath(out, { filter: 'highpass', freq: 1800, slide: 900, q: 0.7, at, level: 0.16, attack: 0.002, decay: 0.12 })
  },
  /** Finiti i cuori: la pallina cade in fondo alla macchina. */
  'magnet.fall': (out, at) => tone(out, { freq: 640, slide: 110, glide: 0.7, at, level: 0.16, attack: 0.01, hold: 0.5, decay: 0.2 }),

  // ---------------------------------------------------------------- Strada libera
  /** Si cambia corsia: una sterzata corta. */
  'road.swerve': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 900, slide: 1900, q: 1.6, at, level: 0.13, attack: 0.015, decay: 0.13 }),
  /** Un ostacolo passa di fianco: un soffio che scende. */
  'road.pass': (out, at) => breath(out, { filter: 'bandpass', freq: 1500, slide: 420, q: 0.8, at, level: 0.08, attack: 0.03, decay: 0.2 }),
  /** Il taxi avvisa: due colpi di clacson. */
  'road.horn': (out, at) => {
    for (const gap of [0, 0.16]) {
      tone(out, { freq: 466, at: at + gap, level: 0.07, attack: 0.008, hold: 0.07, decay: 0.05 })
      tone(out, { freq: 587, at: at + gap, level: 0.06, attack: 0.008, hold: 0.07, decay: 0.05 })
    }
  },
  /** Lo schianto: un botto e qualcosa che rotola via. */
  'road.crash': (out, at) => {
    knock(out, at, 95, 0.46)
    breath(out, { filter: 'lowpass', freq: 2600, slide: 300, q: 0.7, at, level: 0.26, attack: 0.002, decay: 0.34 })
    run(out, at + 0.18, 'marimba', [64, 59, 62, 55], 0.09, 0.16)
  },

  // ---------------------------------------------------------------- Conquista la pista
  /** Si esce di casa e comincia la scia: un soffio che sale. */
  'conquest.out': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 600, slide: 1500, q: 1.2, at, level: 0.1, attack: 0.03, decay: 0.16 }),
  /** Il giro si chiude: più è grande, più la scala sale. */
  'conquest.claim': (out, at, n) => {
    knock(out, at, 210, 0.2)
    run(out, at, 'marimba', [rung(0, 67), rung(n / 2 + 1, 67), rung(n + 2, 67)], 0.06, 0.26)
  },
  'conquest.coin': (out, at, n) =>
    run(
      out,
      at,
      'carillon',
      Array.from({ length: Math.min(4, n) }, (_, i) => 84 + i * 2),
      0.07,
      0.15,
    ),
  /** Un nemico resta chiuso dentro. */
  'conquest.cage': (out, at) => {
    tone(out, { freq: 720, slide: 180, glide: 0.22, at, level: 0.14, attack: 0.005, hold: 0.12, decay: 0.12 })
    run(out, at + 0.16, 'carillon', [79, 86], 0.07, 0.16)
  },
  /** La scia si spezza: uno strappo e due note giù. */
  'conquest.cut': (out, at) => {
    breath(out, { filter: 'highpass', freq: 2600, slide: 700, q: 0.8, at, level: 0.24, attack: 0.002, decay: 0.2 })
    knock(out, at, 130, 0.34)
    run(out, at + 0.07, 'corda', [57, 50], 0.1, 0.26)
  },
  /** L'autoscontro prende la mira. */
  'conquest.aim': (out, at) => {
    for (const gap of [0, 0.13]) tone(out, { freq: 392, at: at + gap, level: 0.08, attack: 0.006, hold: 0.05, decay: 0.05 })
  },
  'conquest.arena': (out, at) => run(out, at, 'carillon', [72, 76, 79, 84, 88], 0.08, 0.2),

  // ---------------------------------------------------------------- Il grande volo
  /** La mano prende l'anello. */
  'swing.grab': (out, at) => {
    knock(out, at, 260, 0.22)
    run(out, at + 0.02, 'carillon', [76], 0.05, 0.1)
  },
  /** La molla che si tende. */
  'swing.spring': (out, at) => {
    tone(out, { freq: 180, slide: 640, glide: 0.22, at, level: 0.18, attack: 0.005, hold: 0.12, decay: 0.16 })
    tone(out, { freq: 270, slide: 900, glide: 0.24, at: at + 0.05, level: 0.08, attack: 0.005, hold: 0.1, decay: 0.14 })
  },
  /** Si lascia la presa: più si va in su, più il soffio sale. */
  'swing.leap': (out, at, n) =>
    breath(out, { filter: 'bandpass', freq: 520, slide: 1000 + n * 110, q: 1.1, at, level: 0.15, attack: 0.03, decay: 0.3 }),
  'swing.flip': (out, at, n) => run(out, at, 'carillon', [79, 83, 86, 91].slice(0, Math.min(4, n + 1)), 0.06, 0.17),
  /** Il fuoco soffia, e le campanelle salgono a ogni cerchio di fila. */
  'swing.hoop': (out, at, n) => {
    breath(out, { filter: 'lowpass', freq: 1500, slide: 420, q: 0.7, at, level: 0.2, attack: 0.02, decay: 0.32 })
    run(out, at, 'marimba', [rung(n, 72), rung(n + 2, 72), rung(n + 4, 72)], 0.055, 0.26)
  },
  'swing.bounce': (out, at) => {
    tone(out, { freq: 130, slide: 420, glide: 0.16, at, level: 0.32, attack: 0.004, hold: 0.06, decay: 0.2 })
    knock(out, at, 150, 0.24)
  },
  'swing.burst': (out, at) => {
    breath(out, { filter: 'highpass', freq: 1400, q: 0.7, at, level: 0.34, attack: 0.001, decay: 0.09 })
    tone(out, { freq: 480, slide: 120, glide: 0.08, at, level: 0.24, attack: 0.001, decay: 0.1 })
  },
  /** A terra, nella segatura. */
  'swing.fall': (out, at) => {
    knock(out, at, 85, 0.44)
    breath(out, { filter: 'lowpass', freq: 900, slide: 240, q: 0.6, at, level: 0.24, attack: 0.004, decay: 0.32 })
  },

  // ---------------------------------------------------------------- La casa sottosopra
  /** Ci si capovolge: la voce sale andando al soffitto, scende tornando giù. */
  'gravity.up': (out, at) => tone(out, { freq: 300, slide: 720, glide: 0.11, at, level: 0.24, attack: 0.003, decay: 0.12 }),
  'gravity.down': (out, at) => tone(out, { freq: 640, slide: 270, glide: 0.11, at, level: 0.24, attack: 0.003, decay: 0.12 }),
  'gravity.land': (out, at) => knock(out, at, 170, 0.16),
  'gravity.coin': (out, at, n) => run(out, at, 'carillon', [rung(n, 79), rung(n + 2, 79)], 0.05, 0.16),
  'gravity.fast': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 500, slide: 2800, q: 1, at, level: 0.26, attack: 0.02, decay: 0.32 })
    run(out, at, 'marimba', [67, 72, 76, 79], 0.045, 0.24)
  },
  'gravity.slow': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 1600, slide: 300, q: 1, at, level: 0.2, attack: 0.02, decay: 0.36 })
    run(out, at, 'marimba', [74, 69, 65], 0.08, 0.22)
  },
  'gravity.bubble': (out, at) => {
    for (const [i, freq] of [420, 560, 500, 690].entries())
      tone(out, { freq, slide: freq * 1.7, glide: 0.06, at: at + i * 0.07, level: 0.13, attack: 0.004, decay: 0.08 })
  },
  'gravity.crash': (out, at) => smash(out, at, 0.34),

  // ---------------------------------------------------------------- Equilibrio precario
  /** Un passo sulla corda: appena un tocco. */
  'balance.step': (out, at, n) => knock(out, at, n ? 330 : 300, 0.045),
  /** La spinta con l'asta, da una parte o dall'altra. */
  'balance.push': (out, at, n) =>
    breath(out, { filter: 'bandpass', freq: n === 1 ? 700 : 900, slide: 1500, q: 1.2, at, level: 0.14, attack: 0.008, decay: 0.1 }),
  'balance.run': (out, at) => run(out, at, 'marimba', [67, 72, 76], 0.05, 0.24),
  'balance.slow': (out, at) => run(out, at, 'marimba', [76, 72, 67], 0.06, 0.2),
  'balance.wind': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 380, slide: 1300, q: 2, at, level: 0.34, attack: 0.35, decay: 0.7 })
    breath(out, { filter: 'bandpass', freq: 900, slide: 500, q: 3, at: at + 0.4, level: 0.18, attack: 0.3, decay: 0.8 })
  },
  'balance.uccellino': (out, at) => {
    for (const [i, freq] of [2100, 2500, 2300].entries())
      tone(out, { freq, slide: freq * 1.25, glide: 0.05, at: at + i * 0.09, level: 0.11, attack: 0.004, decay: 0.07 })
  },
  'balance.gattino': (out, at) => {
    knock(out, at, 190, 0.16)
    tone(out, { freq: 620, slide: 880, glide: 0.12, at: at + 0.08, level: 0.13, attack: 0.03, decay: 0.16 })
    tone(out, { freq: 880, slide: 520, glide: 0.2, at: at + 0.22, level: 0.12, attack: 0.02, decay: 0.24 })
  },
  'balance.palloncini': (out, at) => tone(out, { freq: 420, slide: 980, glide: 0.25, at, level: 0.15, attack: 0.02, decay: 0.26 }),
  /** Se ne vanno, e l'asta torna leggera. */
  'balance.off': (out, at) => run(out, at, 'carillon', [79, 84], 0.06, 0.12),
  /** La corda che scricchiola: si sta per cadere. */
  'balance.creak': (out, at) => {
    tone(out, { freq: 150, slide: 210, glide: 0.16, at, level: 0.16, attack: 0.02, decay: 0.16 })
    tone(out, { freq: 226, slide: 160, glide: 0.14, at: at + 0.14, level: 0.12, attack: 0.02, decay: 0.14 })
  },
  'balance.fall': (out, at) => tone(out, { freq: 1200, slide: 260, glide: 0.58, at, level: 0.2, attack: 0.01, decay: 0.6 }),
  'balance.net': (out, at) => {
    knock(out, at, 120, 0.3)
    tone(out, { freq: 180, slide: 420, glide: 0.18, at, level: 0.24, attack: 0.005, decay: 0.3 })
    tone(out, { freq: 200, slide: 360, glide: 0.16, at: at + 0.42, level: 0.13, attack: 0.005, decay: 0.24 })
  },

  // ---------------------------------------------------------------- I giochi veloci
  /** Una pompata: sale mentre il palloncino si riempie. */
  'quick.pump': (out, at, n) =>
    tone(out, { freq: 260 + 26 * n, slide: 420 + 40 * n, glide: 0.05, at, level: 0.2, attack: 0.002, decay: 0.06 }),
  'quick.good': (out, at, n) => run(out, at, 'carillon', [rung(n, 76), rung(n + 2, 76)], 0.055, 0.2),
  'quick.bad': (out, at) => run(out, at, 'clarinetto', [57, 51], 0.1, 0.24, 0.12),
  /** Il lampione che si accende. */
  'quick.light': (out, at) => run(out, at, 'gettone', [84], 0.08, 0.2, 0.14),
  'quick.slice': (out, at) => {
    breath(out, { filter: 'highpass', freq: 2600, at, level: 0.14, attack: 0.002, decay: 0.09 })
    knock(out, at + 0.02, 240, 0.26)
  },
  /** Un centro perfetto: a ogni centro di fila una nota più su. */
  'quick.neat': (out, at, n) => {
    knock(out, at, 300, 0.2)
    run(out, at, 'carillon', [rung(n, 72), rung(n + 1, 76)], 0.05, 0.22)
  },
  'quick.throw': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 1500, slide: 3200, q: 1.4, at, level: 0.2, attack: 0.004, decay: 0.07 }),
  'quick.thunk': (out, at) => knock(out, at, 230, 0.36),
  'quick.clang': (out, at) => {
    for (const freq of [1840, 2470, 3150]) tone(out, { wave: 'triangle', freq, at, level: 0.13, attack: 0.001, decay: 0.38 })
    knock(out, at, 420, 0.2)
  },
  'quick.star': (out, at) => run(out, at, 'carillon', [79, 84, 88], 0.06, 0.2),
  /** Ogni direzione ha la sua nota. */
  'quick.swipe': (out, at, n) => run(out, at, 'marimba', [[84, 79, 72, 76][n] ?? 76], 0.05, 0.32),
  'quick.turn': (out, at) => knock(out, at, 380, 0.09),
  'quick.eat': (out, at, n) => {
    tone(out, { freq: 380, slide: 760, glide: 0.06, at, level: 0.2, attack: 0.002, decay: 0.08 })
    run(out, at + 0.05, 'marimba', [rung(n % 10, 72)], 0.05, 0.28)
  },
  'quick.bump': (out, at) => knock(out, at, 130, 0.4),
  'quick.jump': (out, at) => tone(out, { freq: 300, slide: 560, glide: 0.12, at, level: 0.17, attack: 0.004, decay: 0.12 }),
  /** La corda che frusta l'aria e tocca terra. */
  'quick.whip': (out, at) => {
    breath(out, { filter: 'bandpass', freq: 700, slide: 1900, q: 1.3, at, level: 0.2, attack: 0.05, decay: 0.09 })
    knock(out, at + 0.115, 210, 0.13)
  },
  'quick.trip': (out, at) => {
    knock(out, at, 150, 0.34)
    tone(out, { freq: 420, slide: 170, glide: 0.24, at: at + 0.05, level: 0.18, attack: 0.005, decay: 0.24 })
  },
  /** Il bottone del cronometro. */
  'quick.start': (out, at) => {
    knock(out, at, 520, 0.2)
    run(out, at + 0.03, 'gettone', [79], 0.05, 0.14)
  },
  /** Una cosa appare: attenti. */
  'quick.show': (out, at) => run(out, at, 'marimba', [72, 79], 0.05, 0.24),
  'quick.pop': (out, at, n) => {
    knock(out, at, 460 + 18 * n, 0.3)
    breath(out, { filter: 'highpass', freq: 1800, at, level: 0.2, attack: 0.001, decay: 0.07 })
    run(out, at + 0.04, 'carillon', [rung(n % 10, 72)], 0.05, 0.14)
  },
  /** La ranocchia si schiaccia per prendere lo slancio. */
  'quick.charge': (out, at) => tone(out, { freq: 180, slide: 330, glide: 0.5, at, level: 0.09, attack: 0.03, decay: 0.5 }),
  'quick.land': (out, at) => {
    knock(out, at, 260, 0.26)
    tone(out, { freq: 240, slide: 170, glide: 0.08, at, level: 0.12, attack: 0.003, decay: 0.09 })
  },
  'quick.splash': (out, at) => {
    breath(out, { filter: 'lowpass', freq: 2400, slide: 500, q: 0.7, at, level: 0.36, attack: 0.004, decay: 0.42 })
    for (const [i, freq] of [340, 460, 400].entries())
      tone(out, { freq, slide: freq * 1.8, glide: 0.07, at: at + 0.16 + i * 0.08, level: 0.13, attack: 0.004, decay: 0.09 })
  },
  /** Il ghiaccio arriva vicino al bordo. */
  'quick.slide': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 2600, slide: 3600, q: 3, at, level: 0.13, attack: 0.03, decay: 0.16 }),
  'quick.crack': (out, at) => {
    for (const [i, freq] of [3100, 2500, 3500, 2800, 2200].entries())
      tone(out, { wave: 'triangle', freq, at: at + 0.42 + i * 0.045, level: 0.15 - i * 0.02, attack: 0.001, decay: 0.12 })
    knock(out, at + 0.42, 300, 0.26)
  },
  'quick.swat': (out, at, n) => {
    knock(out, at, 340, 0.36)
    breath(out, { filter: 'highpass', freq: 2200, at, level: 0.16, attack: 0.001, decay: 0.06 })
    run(out, at + 0.05, 'marimba', [rung(n, 72)], 0.05, 0.26)
  },
  'quick.whiff': (out, at) =>
    breath(out, { filter: 'bandpass', freq: 900, slide: 380, q: 1.2, at, level: 0.24, attack: 0.008, decay: 0.12 }),
  'quick.burst': (out, at) => {
    knock(out, at, 190, 0.42)
    breath(out, { filter: 'highpass', freq: 1200, at, level: 0.32, attack: 0.001, decay: 0.16 })
    run(out, at + 0.1, 'carillon', [76, 81, 84], 0.05, 0.18)
  },
  /** L'aria che scappa. */
  'quick.leak': (out, at) => breath(out, { filter: 'bandpass', freq: 1900, slide: 800, q: 1.6, at, level: 0.24, attack: 0.01, decay: 0.2 }),
  /** Il magnete cambia colore: in su per il rosso, in giù per il blu. */
  'quick.flip': (out, at, n) => {
    knock(out, at, 420, 0.18)
    tone(out, { freq: n ? 520 : 330, slide: n ? 330 : 520, glide: 0.07, at, level: 0.16, attack: 0.002, decay: 0.09 })
  },
  /** Una scintilla che si attacca. */
  'quick.zap': (out, at, n) => {
    breath(out, { filter: 'bandpass', freq: 3400, slide: 1500, q: 2, at, level: 0.14, attack: 0.002, decay: 0.07 })
    run(out, at + 0.02, 'gettone', [rung(n % 10, 72)], 0.05, 0.13)
  },
  /** Una respinta: rimbalza via. */
  'quick.repel': (out, at) =>
    tone(out, { wave: 'triangle', freq: 260, slide: 900, glide: 0.14, at, level: 0.24, attack: 0.003, decay: 0.15 }),
  /** Un coccodè, ogni volta un po' diverso. */
  'quick.cluck': (out, at, n) => {
    const freq = 520 + 45 * (n % 4)
    tone(out, { wave: 'sawtooth', freq, slide: freq * 0.7, glide: 0.05, at, level: 0.09, attack: 0.004, decay: 0.05, soft: 1800 })
    tone(out, {
      wave: 'sawtooth',
      freq: freq * 1.15,
      slide: freq * 1.5,
      glide: 0.09,
      at: at + 0.1,
      level: 0.1,
      attack: 0.006,
      decay: 0.12,
      soft: 2000,
    })
  },
  /** Le porte del pollaio che si chiudono. */
  'quick.door': (out, at) => {
    knock(out, at, 200, 0.4)
    knock(out, at + 0.07, 170, 0.3)
  },
  /** Una lampadina che si accende, e una che si spegne. */
  'quick.bulb': (out, at) => run(out, at, 'carillon', [91], 0.04, 0.06),
  'quick.off': (out, at, n) => {
    knock(out, at, 480, 0.24)
    run(out, at + 0.02, 'marimba', [rung(n % 10, 67)], 0.05, 0.26)
  },
  /** Si tiene premuto: la luce scende piano. */
  'quick.dim': (out, at) => tone(out, { freq: 620, slide: 300, glide: 0.45, at, level: 0.1, attack: 0.02, hold: 0.3, decay: 0.14 }),
  'quick.boing': (out, at) => {
    tone(out, { freq: 200, slide: 620, glide: 0.14, at, level: 0.24, attack: 0.003, hold: 0.04, decay: 0.16 })
    tone(out, { freq: 300, slide: 820, glide: 0.16, at: at + 0.04, level: 0.09, attack: 0.003, decay: 0.16 })
  },
  /** Un uovo che si rompe. */
  'quick.splat': (out, at) => {
    breath(out, { filter: 'highpass', freq: 2400, at, level: 0.2, attack: 0.001, decay: 0.05 })
    breath(out, { filter: 'lowpass', freq: 900, slide: 260, at: at + 0.03, level: 0.34, attack: 0.004, decay: 0.18 })
    knock(out, at, 260, 0.2)
  },
} satisfies Record<string, Recipe>

export type EffectName = keyof typeof RECIPES
export const EFFECTS: Record<EffectName, Recipe> = RECIPES
