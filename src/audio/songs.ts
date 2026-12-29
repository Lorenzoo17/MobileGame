import type { GameId } from '../../shared/games.ts'

/*
 * Le canzoni, scritte come spartiti: tutte originali, una per l'app e una per ogni gioco.
 * Qui non c'è niente che suona: il motore (engine.ts) legge gli spartiti e li passa agli strumenti (synth.ts).
 *
 * Una melodia ha un segno per ogni passo: una nota (C5, F#4, Bb4), "-" la tiene, "." è silenzio; "|" separa le battute.
 */

export type Instrument =
  'carillon' | 'corda' | 'marimba' | 'fischio' | 'organetto' | 'fisarmonica' | 'clarinetto' | 'trombetta' | 'gettone' | 'basso' | 'velo'
export type Drum = 'cassa' | 'rullante' | 'spazzola' | 'piatto' | 'legnetto' | 'triangolo'

type Voice = { with: Instrument; level: number }
type Part = { chords: string; tune?: string }

export type Song = {
  /** Battiti al minuto. */
  bpm: number
  beats: number
  /** Passi per ogni battito. */
  steps: number
  /** Quanto si ritarda il passo in levare, da 0 (dritto) a 0.5 (molto saltellante). */
  swing?: number
  lead?: Voice
  /** Gli accordi: un segno per passo. "x" l'accordo intero, 0-3 una sua nota, "." silenzio. */
  comp?: Voice & { play: string }
  /** Il basso: "1" la nota dell'accordo, "3" la terza, "5" la quinta, "8" l'ottava. */
  bass?: Voice & { play: string }
  /** Un tappeto tenuto per tutta la battuta. */
  pad?: number
  /** "x" un colpo, "o" un colpo piano. */
  drums?: Partial<Record<Drum, string>>
  parts: Record<string, Part>
  /** L'ordine delle parti: maiuscola con la melodia, minuscola la stessa parte solo accompagnata. */
  form: string
}

export const THEME: Song = {
  bpm: 126,
  beats: 3,
  steps: 2,
  lead: { with: 'carillon', level: 0.3 },
  comp: { with: 'marimba', level: 0.1, play: '..x.x.' },
  bass: { with: 'basso', level: 0.2, play: '1.....' },
  pad: 0.07,
  form: 'ABaCB',
  parts: {
    A: {
      chords: 'C Am F G C Em F G',
      tune: `E5 - - - G5 - | E5 - - - C5 - | A4 - C5 - F5 - | D5 - - - - . |
             E5 - - - G5 - | B5 - - - G5 - | A5 - G5 - F5 - | D5 - - - - .`,
    },
    B: {
      chords: 'C Am F G C F G7 C',
      tune: `E5 - - - G5 - | C6 - - - A5 - | F5 - A5 - C6 - | B5 - - - G5 - |
             E5 - G5 - E5 - | F5 - - - A4 - | B4 - D5 - F5 - | E5 - - - - .`,
    },
    C: {
      chords: 'F C Dm Am F C Dm G',
      tune: `A5 - - - C6 - | G5 - - - E5 - | F5 - - - A5 - | E5 - - - - . |
             F5 - E5 - F5 - | G5 - - - C5 - | D5 - F5 - A5 - | G5 - - - - .`,
    },
  },
}

export const SONGS: Record<GameId, Song> = {
  /** Mare: un valzerino di porto, con la fisarmonica e la risacca. */
  traghetto: {
    bpm: 76,
    beats: 2,
    steps: 3,
    lead: { with: 'fisarmonica', level: 0.2 },
    comp: { with: 'corda', level: 0.09, play: '..x..x' },
    bass: { with: 'basso', level: 0.22, play: '1..5..' },
    drums: { spazzola: 'o..o.o' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'G C G D G C D G',
        tune: `G4 - B4 D5 - B4 | E5 - D5 C5 - E5 | D5 - B4 G4 - B4 | A4 - - - - . |
               G4 - B4 D5 - B4 | E5 - D5 C5 - E5 | D5 - C5 A4 - F#4 | G4 - - - - .`,
      },
      B: {
        chords: 'Em C G D Em C D G',
        tune: `E5 - F#5 G5 - E5 | E5 - D5 C5 - . | D5 - E5 D5 - B4 | A4 - - - - . |
               B4 - C5 B4 - G4 | C5 - D5 E5 - C5 | D5 - E5 F#5 - D5 | G5 - - - - .`,
      },
    },
  },
  /** Notte in fiera: solo un tappeto e un arpeggio basso, perché le note da ricordare le fanno le facce. */
  luci: {
    bpm: 88,
    beats: 4,
    steps: 2,
    comp: { with: 'marimba', level: 0.1, play: '0.1.2.1.' },
    bass: { with: 'basso', level: 0.18, play: '1.....5.' },
    pad: 0.09,
    drums: { spazzola: '..o...o.' },
    form: 'AB',
    parts: { A: { chords: 'Am F C G Am F C G' }, B: { chords: 'Dm Am F C Dm Am F G' } },
  },
  /** In punta di piedi: un clarinetto che trattiene il fiato. */
  torre: {
    bpm: 104,
    beats: 4,
    steps: 2,
    lead: { with: 'clarinetto', level: 0.24 },
    comp: { with: 'marimba', level: 0.09, play: '..x...x.' },
    bass: { with: 'basso', level: 0.24, play: '1...5...' },
    drums: { legnetto: 'o...o...', spazzola: '..o...o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'Em Em B7 B7 Am Em B7 Em',
        tune: `E4 . G4 . B4 . G4 . | E4 . G4 . B4 - - . | D#4 . F#4 . A4 . F#4 . | D#4 . F#4 . B4 - - . |
               C5 . B4 . A4 . C5 . | B4 . A4 . G4 . E4 . | F#4 . A4 . B4 . D#5 . | E5 - - . . . . .`,
      },
      B: {
        chords: 'C G Am B7 C G B7 Em',
        tune: `G4 - E4 . C5 - . . | B4 - G4 . D5 - . . | C5 - A4 . E5 - . . | D#5 - B4 . F#4 - . . |
               E5 . C5 . G4 . C5 . | D5 . B4 . G4 . B4 . | A4 . B4 . D#5 . F#5 . | E5 - - . E4 . . .`,
      },
    },
  },
  /** Il prestigiatore: chitarre che pompano e una melodia furba. */
  cilindri: {
    bpm: 118,
    beats: 4,
    steps: 2,
    swing: 0.2,
    lead: { with: 'clarinetto', level: 0.24 },
    comp: { with: 'corda', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.24, play: '1...5...' },
    drums: { spazzola: '..x...x.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'Am Dm E7 Am F Dm E7 Am',
        tune: `A4 - C5 B4 A4 - E5 . | F5 - E5 D5 . F5 . . | E5 - D5 B4 G#4 - B4 . | A4 - C5 . E5 - . . |
               F5 - E5 F5 A5 - F5 . | D5 - C#5 D5 F5 - D5 . | E5 . G#4 . B4 . D5 . | C5 - A4 . . . . .`,
      },
      B: {
        chords: 'G C F E7 Dm Am E7 Am',
        tune: `B4 - D5 . G5 - F5 . | E5 - D5 . C5 - . . | A4 - C5 . F5 - E5 . | D5 - B4 . G#4 - . . |
               A4 . D5 . F5 - A5 . | E5 - C5 . A4 - . . | B4 - C5 . D5 - G#4 . | A4 - - . . . . .`,
      },
    },
  },
  /** Si parte per le vacanze: qualcuno fischietta mentre fa i bagagli. */
  valigia: {
    bpm: 122,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.15 },
    comp: { with: 'corda', level: 0.1, play: 'x..x..x.' },
    bass: { with: 'basso', level: 0.22, play: '1..51..5' },
    drums: { piatto: 'o.o.o.o.', legnetto: '..o..o..' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'D Bm Em A7 D Bm Em A7',
        tune: `F#5 - - A5 - - F#5 . | D5 - - F#5 - - . . | G5 - - F#5 - - E5 . | C#5 - - E5 - - . . |
               F#5 - - A5 - - B5 . | F#5 - - D5 - - . . | E5 - - G5 - - B4 . | C#5 - - - - . . .`,
      },
      B: {
        chords: 'G A7 F#m Bm Em A7 D D',
        tune: `B5 - - A5 - - G5 . | A5 - - G5 - - E5 . | A5 - - F#5 - - C#5 . | D5 - - - - . . . |
               G5 - F#5 - E5 - . . | E5 - F#5 - G5 - . . | F#5 - - D5 - - A4 . | D5 - - - - . . .`,
      },
    },
  },
  /** Un gioco da tavolo elettronico: gettoni che rimbalzano. */
  rullo: {
    bpm: 108,
    beats: 4,
    steps: 2,
    lead: { with: 'gettone', level: 0.18 },
    comp: { with: 'marimba', level: 0.1, play: '0.2.1.2.' },
    bass: { with: 'basso', level: 0.24, play: '1.1.5.5.' },
    drums: { cassa: 'o...o...', piatto: '..o...o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'F C Dm Bb F C Bb C',
        tune: `C5 . F5 . A5 - F5 . | G5 . E5 . C5 - . . | A4 . D5 . F5 - D5 . | D5 . F5 . Bb4 - . . |
               C5 . F5 . A5 - C6 . | G5 . E5 . G5 - . . | F5 . D5 . F5 . Bb5 . | G5 - - . E5 - . .`,
      },
      B: {
        chords: 'Dm Am Bb F Gm Dm Bb C',
        tune: `F5 - D5 . A5 - . . | E5 - C5 . A5 - . . | D5 - F5 . Bb5 - . . | A5 - F5 . C5 - . . |
               Bb4 . D5 . G5 - . . | A4 . D5 . F5 - . . | D5 . F5 . Bb5 . F5 . | E5 - G5 - C5 . . .`,
      },
    },
  },
  /** Il treno a vapore della fiera: spazzole che fanno ciuf ciuf. */
  trenino: {
    bpm: 132,
    beats: 4,
    steps: 2,
    lead: { with: 'organetto', level: 0.2 },
    comp: { with: 'corda', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.24, play: '1...5...' },
    drums: { spazzola: 'x.ooxxoo', cassa: 'o...o...' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'G G C D G Em D G',
        tune: `D5 . B4 D5 G5 - D5 . | B4 . D5 B4 G4 - . . | E5 . C5 E5 G5 - E5 . | D5 - - F#5 A5 - . . |
               G5 . D5 G5 B5 - G5 . | E5 . G5 E5 B4 - . . | A4 . D5 . F#5 . A5 . | G5 - - . D5 . . .`,
      },
      B: {
        chords: 'C G D G C G D D',
        tune: `G5 - E5 . C5 - E5 . | D5 - B4 . G4 - . . | F#5 - D5 . A4 - D5 . | B4 - D5 . G5 - . . |
               E5 - G5 . C6 - G5 . | B5 - G5 . D5 - . . | A5 . F#5 . D5 . F#5 . | A5 - - - - . . .`,
      },
    },
  },
  /** Una partita di sera: leggera e rimbalzante. */
  tennis: {
    bpm: 128,
    beats: 4,
    steps: 2,
    lead: { with: 'trombetta', level: 0.15 },
    comp: { with: 'marimba', level: 0.11, play: '..x..x..' },
    bass: { with: 'basso', level: 0.24, play: '1..15..5' },
    drums: { cassa: 'x...x...', rullante: '..o...o.', piatto: 'o.o.o.o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'A E F#m D A E D E',
        tune: `E5 . C#5 . A4 . C#5 . | B4 . E5 . G#5 - . . | A5 . F#5 . C#5 . F#5 . | D5 . F#5 . A5 - . . |
               E5 . C#5 . E5 . A5 . | G#5 . E5 . B4 - . . | F#5 . D5 . A4 . D5 . | E5 - . E5 G#5 - . .`,
      },
      B: {
        chords: 'D E C#m F#m D E A A',
        tune: `F#5 - A5 . D5 - . . | G#5 - B5 . E5 - . . | E5 - G#5 . C#5 - . . | A5 - F#5 . C#5 - . . |
               D5 . F#5 . A5 . F#5 . | E5 . G#5 . B5 . G#5 . | A5 - - . E5 - . . | C#5 . E5 . A4 - . .`,
      },
    },
  },
  /** Il fiume che scorre: arpeggi di legno e un fischio lontano. */
  canoa: {
    bpm: 104,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.12 },
    comp: { with: 'marimba', level: 0.14, play: '01213121' },
    bass: { with: 'basso', level: 0.22, play: '1..5....' },
    pad: 0.05,
    drums: { legnetto: 'o..o..o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'D G D A Bm G A D',
        tune: `A4 - - D5 - - F#5 - | G5 - - D5 - - B4 . | A4 - - D5 - - F#5 - | E5 - - - - - . . |
               F#5 - - D5 - - B4 - | D5 - - B4 - - G4 . | A4 - C#5 - E5 - C#5 - | D5 - - - - . . .`,
      },
      B: {
        chords: 'G D Em Bm G D A A',
        tune: `B4 - D5 - G5 - - . | A5 - F#5 - D5 - - . | G5 - E5 - B4 - - . | D5 - - - F#5 - . . |
               B4 - D5 - G5 - B5 . | A5 - - F#5 - - D5 . | E5 - - C#5 - - A4 . | E5 - - - - . . .`,
      },
    },
  },
  /** Al galoppo nel tramonto. */
  corsa: {
    bpm: 144,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.13 },
    comp: { with: 'corda', level: 0.11, play: '..x...x.' },
    bass: { with: 'basso', level: 0.24, play: '1...5...' },
    drums: { legnetto: 'x.oox.oo', cassa: 'o...o...' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'Am Am F G Am F G Am',
        tune: `E5 - - D5 C5 - A4 . | C5 - D5 - E5 - . . | F5 - - E5 C5 - A4 . | B4 - D5 - G5 - . . |
               A5 - - G5 E5 - C5 . | A4 - C5 - F5 - . . | D5 - - E5 D5 - B4 . | A4 - - - - . . .`,
      },
      B: {
        chords: 'C G Dm Am F C E7 E7',
        tune: `G5 - E5 - C5 - . . | D5 - B4 - G4 - . . | F5 - D5 - A4 - . . | C5 - E5 - A5 - . . |
               A5 - F5 - C5 - . . | G5 - E5 - G5 - . . | G#5 - E5 - B4 - D5 - | E5 - - - - . . .`,
      },
    },
  },
  /** Un pomeriggio in cortile: calmo, per prendere la mira. */
  biglie: {
    bpm: 112,
    beats: 3,
    steps: 2,
    lead: { with: 'marimba', level: 0.3 },
    comp: { with: 'corda', level: 0.08, play: '..x.x.' },
    bass: { with: 'basso', level: 0.2, play: '1.....' },
    pad: 0.05,
    form: 'AaBA',
    parts: {
      A: {
        chords: 'D A Bm G D G A D',
        tune: `F#5 - A5 - F#5 - | E5 - C#5 - - . | D5 - F#5 - D5 - | B4 - - - - . |
               A4 - D5 - F#5 - | G5 - B5 - G5 - | E5 - A5 - C#5 - | D5 - - - - .`,
      },
      B: {
        chords: 'G D Em A G D A D',
        tune: `B5 - - - G5 - | A5 - - - F#5 - | G5 - - - E5 - | C#5 - - - - . |
               B4 - D5 - G5 - | F#5 - D5 - A4 - | C#5 - E5 - A5 - | D5 - - - - .`,
      },
    },
  },
  /** Il furgone dei gelati, ma con più voglia di ballare. */
  gelati: {
    bpm: 124,
    beats: 4,
    steps: 2,
    lead: { with: 'carillon', level: 0.27 },
    comp: { with: 'organetto', level: 0.07, play: '..x..xx.' },
    bass: { with: 'basso', level: 0.24, play: '1..5..8.' },
    drums: { cassa: 'o...o...', piatto: '..o...o.', legnetto: 'o..o..o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'C F G C C Am Dm G',
        tune: `G5 . E5 . C5 . E5 . | F5 . A5 . F5 - . . | G5 . D5 . B4 . D5 . | E5 . G5 . C5 - . . |
               E5 . G5 . C6 . G5 . | A5 . E5 . C5 - . . | D5 . F5 . A5 . F5 . | G5 - . G5 B4 - . .`,
      },
      B: {
        chords: 'F G Em Am Dm G C C',
        tune: `A5 - F5 . C5 - F5 . | B5 - G5 . D5 - G5 . | B5 - G5 . E5 - . . | C6 - A5 . E5 - . . |
               F5 . D5 . A4 . D5 . | B4 . D5 . G5 . F5 . | E5 - . G5 C6 - . . | C6 . . . . . . .`,
      },
    },
  },
  /** La banda che prova dietro il palco: in partita la musica la fa chi gioca. */
  banda: {
    bpm: 116,
    beats: 4,
    steps: 2,
    lead: { with: 'trombetta', level: 0.19 },
    comp: { with: 'fisarmonica', level: 0.07, play: '..x...x.' },
    bass: { with: 'basso', level: 0.25, play: '1...5...' },
    drums: { cassa: 'x...o...', rullante: '..o...oo', piatto: 'o.o.o.o.' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'F Bb F C F Bb C F',
        tune: `F4 . A4 . C5 . A4 . | D5 - . Bb4 D5 - F5 . | C5 - A4 . F4 . A4 . | G4 - - . C5 . . . |
               A4 . C5 . F5 . C5 . | F5 - D5 . Bb4 . D5 . | E5 . D5 . C5 . Bb4 . | A4 - F4 . F4 - . .`,
      },
      B: {
        chords: 'Dm Gm C F Dm Gm C C',
        tune: `D5 . . F5 A5 - F5 . | G5 - D5 . Bb4 - . . | E5 . . G5 C6 - G5 . | A5 - F5 . C5 - . . |
               F5 . . D5 A4 - D5 . | Bb4 . D5 . G5 - D5 . | C5 . E5 . G5 . E5 . | C5 . Bb4 . G4 . C4 .`,
      },
    },
  },
  /** Ora di punta: il basso cammina svelto e la melodia salta da una corsia all'altra. */
  ingorgo: {
    bpm: 134,
    beats: 4,
    steps: 2,
    swing: 0.18,
    lead: { with: 'clarinetto', level: 0.2 },
    comp: { with: 'corda', level: 0.09, play: '..x...x.' },
    bass: { with: 'basso', level: 0.26, play: '1.3.5.3.' },
    drums: { cassa: 'x...x...', rullante: '..o...o.', piatto: 'oooooooo' },
    form: 'AaBA',
    parts: {
      A: {
        chords: 'G G C C D D G D',
        tune: `G4 . B4 D5 . B4 G4 . | D5 - - . B4 . . . | E5 . C5 G4 . C5 E5 . | G5 - - . E5 . . . |
               F#5 . D5 A4 . D5 F#5 . | A5 - F#5 . D5 . . . | B4 . D5 G5 . F#5 G5 . | A5 - F#5 . D5 . . .`,
      },
      B: {
        chords: 'Em Em Am Am D D G D',
        tune: `G5 - E5 . B4 . E5 . | G5 . F#5 . E5 - . . | E5 - C5 . A4 . C5 . | E5 . D5 . C5 - . . |
               A4 . D5 . F#5 . A5 . | F#5 . D5 . A4 - . . | B4 D5 G5 . B4 D5 G5 . | A5 . F#5 . D5 - . .`,
      },
    },
  },
  /** Un valzerino d'acqua: gira in tondo come i premi nella vasca. */
  pesca: {
    bpm: 168,
    beats: 3,
    steps: 2,
    lead: { with: 'organetto', level: 0.17 },
    comp: { with: 'carillon', level: 0.07, play: '..x.x.' },
    bass: { with: 'basso', level: 0.22, play: '1.....' },
    drums: { spazzola: '..o.o.', triangolo: 'o.....' },
    form: 'ABaCAB',
    parts: {
      A: {
        chords: 'Bb Gm Eb F Bb Gm Cm F',
        tune: `Bb4 - D5 - F5 - | G5 - F5 - D5 - | Eb5 - G5 - Bb5 - | A5 - - - F5 . |
               D5 - F5 - Bb5 - | G5 - D5 - Bb4 - | C5 - Eb5 - G5 - | F5 - - - - .`,
      },
      B: {
        chords: 'Eb F Dm Gm Eb F Bb Bb',
        tune: `G5 - Bb5 - G5 - | A5 - F5 - C5 - | F5 - A5 - F5 - | D5 - - - Bb4 . |
               Eb5 - G5 - Eb5 - | C5 - F5 - A5 - | Bb5 - F5 - D5 - | Bb4 - - - - .`,
      },
      C: {
        chords: 'Gm Dm Eb Bb Cm Gm F F',
        tune: `D5 - - - G5 - | F5 - D5 - A4 - | Bb4 - - - Eb5 - | D5 - - - - . |
               Eb5 - C5 - G4 - | Bb4 - D5 - G5 - | F5 - C5 - A4 - | C5 - - - - .`,
      },
    },
  },
  /** In punta di piedi: note corte, un ticchettio di orologio e il basso che cammina. */
  filo: {
    bpm: 128,
    beats: 4,
    steps: 2,
    swing: 0.14,
    lead: { with: 'marimba', level: 0.24 },
    comp: { with: 'corda', level: 0.08, play: '..x...x.' },
    bass: { with: 'basso', level: 0.22, play: '1..5.1..' },
    drums: { legnetto: 'x.o.x.o.', spazzola: '..o...o.' },
    form: 'ABaC',
    parts: {
      A: {
        chords: 'Dm Dm Gm A7 Dm Bb Gm A7',
        tune: `D5 . F5 . A5 - . . | D5 . F5 . D5 . A4 . | Bb4 . D5 . G5 - . . | E5 . C#5 . A4 - . . |
               D5 . F5 . A5 . F5 . | Bb5 - A5 . F5 . D5 . | G5 . F5 . E5 . D5 . | C#5 - - . A4 . . .`,
      },
      B: {
        chords: 'Gm Dm A7 Dm Gm Dm A7 A7',
        tune: `Bb5 - . G5 . . D5 . | A5 - . F5 . . D5 . | G5 . E5 . C#5 . E5 . | F5 - . . D5 . . . |
               G5 . Bb5 . G5 . D5 . | F5 . A5 . F5 . D5 . | E5 . F5 . E5 . C#5 . | A4 - - - . . . .`,
      },
      C: {
        chords: 'Bb F Gm A7 Bb F A7 Dm',
        tune: `F5 . . Bb5 . . F5 . | C5 . . F5 . . A5 . | D5 . . G5 . . Bb5 . | A5 - . E5 . . C#5 . |
               D5 . F5 . Bb5 . A5 . | A5 . F5 . C5 . F5 . | E5 . G5 . A5 . C#5 . | D5 - - - . . . .`,
      },
    },
  },
  /** Bollicine: note tonde che saltano su e giù come lo sciroppo nella macchina. */
  tubi: {
    bpm: 138,
    beats: 4,
    steps: 2,
    swing: 0.1,
    lead: { with: 'gettone', level: 0.13 },
    comp: { with: 'marimba', level: 0.1, play: '..x..x.x' },
    bass: { with: 'basso', level: 0.22, play: '1..15...' },
    drums: { cassa: 'o...o...', spazzola: '..o...o.' },
    form: 'ABaC',
    parts: {
      A: {
        chords: 'F Dm Bb C F Am Bb C',
        tune: `F5 - . A5 . C6 . A5 | D5 - . F5 . A5 . F5 | Bb4 . D5 . F5 . D5 . | E5 - - . G5 - . . |
               F5 . A5 . C6 . F5 . | E5 . A5 . C6 . A5 . | Bb5 . A5 . G5 . F5 . | G5 - - - . . . .`,
      },
      B: {
        chords: 'Bb F C Dm Bb F G7 C',
        tune: `D5 . F5 . Bb5 - . . | C5 . F5 . A5 - . . | E5 . G5 . C6 . G5 . | A5 - . F5 . . D5 . |
               Bb5 . F5 . D5 . F5 . | A5 . C6 . A5 . F5 . | B4 . D5 . G5 . F5 . | E5 - - - . . . .`,
      },
      C: {
        chords: 'Dm Am Bb F Gm Dm Bb C',
        tune: `A5 . . F5 . . D5 . | C5 . . E5 . . A5 . | D5 . . F5 . . Bb5 . | A5 - - - . . . . |
               G5 . Bb5 . G5 . D5 . | F5 . A5 . F5 . D5 . | D5 . F5 . Bb5 . D6 . | C6 - - . G5 . . .`,
      },
    },
  },
  /** Un ragtime che scoppietta: note staccate che rimbalzano, con la trombetta che risponde. */
  popcorn: {
    bpm: 152,
    beats: 4,
    steps: 2,
    swing: 0.18,
    lead: { with: 'marimba', level: 0.23 },
    comp: { with: 'corda', level: 0.09, play: '..x...x.' },
    bass: { with: 'basso', level: 0.22, play: '1...5...' },
    drums: { cassa: 'o...o...', spazzola: '..o...o.', legnetto: '.....o.o' },
    form: 'ABaCB',
    parts: {
      A: {
        chords: 'G E7 A7 D7 G E7 A7 D7',
        tune: `B4 . D5 G5 . D5 B4 . | G#4 . B4 E5 . . D5 . | C#5 . E5 A5 . E5 C#5 . | F#5 - . D5 . . C5 . |
               B4 . D5 G5 . B5 G5 . | E5 . G#5 B5 . . G#5 . | A5 . G5 E5 . C#5 . E5 | D5 - - . A4 . . .`,
      },
      B: {
        chords: 'C G D7 G C G A7 D7',
        tune: `E5 . G5 . C6 . G5 . | D5 . G5 . B5 - . . | A5 . F#5 . D5 . F#5 . | G5 - . D5 . . B4 . |
               C5 . E5 . G5 . E5 . | B4 . D5 . G5 . D5 . | C#5 . E5 . G5 . A5 . | F#5 - - - . . . .`,
      },
      C: {
        chords: 'Em Bm C G Em A7 D7 D7',
        tune: `G5 . . E5 . . B4 . | F#5 . . D5 . . B4 . | E5 . G5 . C6 . B5 . | D5 - - . B4 . . . |
               E5 . G5 . B5 . G5 . | A5 . G5 . E5 . C#5 . | D5 . F#5 . A5 . C6 . | A5 - - . F#5 . . .`,
      },
    },
  },
  /** Uno scassinatore gentile: il clarinetto cammina piano, le corde pizzicate gli tengono il passo. */
  scrigno: {
    bpm: 112,
    beats: 4,
    steps: 2,
    swing: 0.22,
    lead: { with: 'clarinetto', level: 0.15 },
    comp: { with: 'corda', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.23, play: '1.3.5.3.' },
    drums: { spazzola: 'o.o.o.oo', legnetto: '...o....' },
    form: 'ABaCB',
    parts: {
      A: {
        chords: 'Am Am E7 Am Dm Am B7 E7',
        tune: `A4 . C5 . E5 - . C5 | A4 . . E5 D5 . C5 . | B4 . D5 . G#4 - . B4 | A4 - - . . . . . |
               D5 . F5 . A5 - . F5 | E5 . . C5 A4 . . . | F#5 . D#5 . B4 . D#5 . | E5 - - - . . . .`,
      },
      B: {
        chords: 'F C Dm Am F C E7 Am',
        tune: `A5 - . F5 . . C5 . | G5 - . E5 . . C5 . | F5 . E5 . D5 . A4 . | C5 - - . A4 . . . |
               A5 - . F5 . . C5 . | G5 . E5 . C5 . E5 . | G#5 . E5 . B4 . D5 . | A4 - - - . . . .`,
      },
      C: {
        chords: 'Dm G C Am Dm E7 Am E7',
        tune: `F5 . . D5 . . A4 . | G5 . . D5 . . B4 . | E5 . G5 . E5 . C5 . | A4 - - . . . . . |
               D5 . F5 . D5 . A4 . | G#4 . B4 . E5 . D5 . | C5 . A4 . E5 . C5 . | B4 - - - . . . .`,
      },
    },
  },
  /** Un indovinello: il carillon fa la domanda, il legnetto conta il tempo come un orologio. */
  biglietto: {
    bpm: 114,
    beats: 4,
    steps: 2,
    lead: { with: 'carillon', level: 0.24 },
    comp: { with: 'corda', level: 0.1, play: '0.2.1.2.' },
    bass: { with: 'basso', level: 0.22, play: '1...5...' },
    pad: 0.04,
    drums: { legnetto: 'x.o.x.o.', spazzola: '..o...o.' },
    form: 'ABaCB',
    parts: {
      A: {
        chords: 'Em C Am B7 Em G Am B7',
        tune: `E5 . G5 . B5 - . . | C6 . B5 . G5 - . . | A5 . C6 . E5 - . . | F#5 - . . D#5 - . . |
               E5 . G5 . B5 - . . | D6 . B5 . G5 - . . | A5 . G5 . F#5 . E5 . | D#5 - - - . . . .`,
      },
      B: {
        chords: 'G D Em C G D B7 Em',
        tune: `B5 - . G5 . . D5 . | A5 - . F#5 . . D5 . | G5 - . E5 . . B4 . | E5 - - . G5 - . . |
               B5 - . G5 . . D5 . | A5 . B5 . C6 . A5 . | B5 . A5 . F#5 . D#5 . | E5 - - - . . . .`,
      },
      C: {
        chords: 'Am Em Am Em C G D B7',
        tune: `C6 . . A5 . . E5 . | B5 . . G5 . . E5 . | C6 . B5 . A5 . E5 . | G5 - - . . . . . |
               E5 . G5 . C6 . G5 . | D5 . G5 . B5 . G5 . | A5 . F#5 . D5 . F#5 . | D#5 - . F#5 B5 - . .`,
      },
    },
  },

  /** Una macchina a gettoni che va avanti da sola: marimba a scatti, e la melodia sale e scende come le mosse. */
  pannello: {
    bpm: 126,
    beats: 4,
    steps: 2,
    lead: { with: 'gettone', level: 0.13 },
    comp: { with: 'marimba', level: 0.13, play: '0.1.2.1.' },
    bass: { with: 'basso', level: 0.22, play: '1..1..5.' },
    pad: 0.03,
    drums: { cassa: 'x...x...', spazzola: '..x...x.', legnetto: 'o..o..o.' },
    form: 'ABaCB',
    parts: {
      A: {
        chords: 'Dm Bb F C Dm Bb C Dm',
        tune: `D5 . D5 F5 . F5 A5 . | D6 - . Bb5 . . F5 . | C5 . C5 F5 . F5 A5 . | G5 - - . E5 - . . |
               D5 . D5 F5 . F5 A5 . | D6 - . C6 . . Bb5 . | G5 . A5 . G5 . E5 . | D5 - - - . . . .`,
      },
      B: {
        chords: 'F C Dm Bb F C Bb C',
        tune: `A5 - . F5 . . C5 . | E5 - . G5 . . C6 . | A5 . F5 . D5 . F5 . | Bb5 - - . F5 - . . |
               A5 - . F5 . . C6 . | G5 - . E5 . . C5 . | D5 . F5 . Bb5 . D6 . | C6 - - - . . . .`,
      },
      C: {
        chords: 'Bb F Gm Dm Bb F C C',
        tune: `F5 . . D5 . . F5 . | A5 . . F5 . . C5 . | Bb5 . A5 . G5 . D5 . | F5 - - . . . . . |
               D5 . F5 . Bb5 . F5 . | C5 . F5 . A5 . F5 . | G5 . E5 . G5 . C6 . | E5 - . G5 C6 - . .`,
      },
    },
  },

  /** In punta di piedi: il basso cammina, la corda pizzica, e il clarinetto si guarda intorno. */
  ladro: {
    bpm: 116,
    beats: 4,
    steps: 2,
    swing: 0.28,
    lead: { with: 'clarinetto', level: 0.15 },
    comp: { with: 'corda', level: 0.11, play: '..x...x.' },
    bass: { with: 'basso', level: 0.26, play: '1.5.3.5.' },
    drums: { spazzola: '..o...o.', legnetto: 'x..x....' },
    form: 'ABaCB',
    parts: {
      A: {
        chords: 'Am Am Dm E7 Am Am E7 Am',
        tune: `A4 . C5 . E5 . . . | E5 . D#5 . E5 . C5 . | D5 . F5 . A5 . . . | G#5 - . E5 . . . . |
               A4 . C5 . E5 . . . | E5 . D#5 . E5 . A5 . | G#5 . B5 . E5 . D5 . | C5 . A4 . . . . .`,
      },
      B: {
        chords: 'F C Dm Am F C E7 E7',
        tune: `A5 - . F5 . . C5 . | G5 - . E5 . . C5 . | F5 . E5 . D5 . A4 . | C5 - - . . . . . |
               A5 - . F5 . . C5 . | G5 . A5 . G5 . E5 . | G#5 . . E5 . . B4 . | E5 - - . . . . .`,
      },
      C: {
        chords: 'Dm Am E7 Am Dm Am E7 Am',
        tune: `D5 . . F5 . . A5 . | C5 . . E5 . . A5 . | B5 . G#5 . E5 . D5 . | C5 - . . E5 - . . |
               F5 . . D5 . . A4 . | E5 . . C5 . . A4 . | B4 . D5 . G#4 . B4 . | A4 - - - . . . .`,
      },
    },
  },
  /** Nella macchina dei magneti: saltellante e un po' storta, come una pallina che cambia idea. */
  magneti: {
    bpm: 126,
    beats: 4,
    steps: 2,
    lead: { with: 'marimba', level: 0.2 },
    comp: { with: 'corda', level: 0.09, play: '.0.1.0.2' },
    bass: { with: 'basso', level: 0.22, play: '1.5.1.5.' },
    pad: 0.04,
    drums: { legnetto: 'o..x..o.', cassa: 'o...o...' },
    form: 'AABA',
    parts: {
      A: {
        chords: 'Dm Dm Gm A Dm Bb A Dm',
        tune: `D5 . F5 D5 . A4 . . | D5 . F5 A5 . F5 . . | G5 . Bb5 G5 . D5 . . | E5 . C#5 A4 . . . . |
               D5 . F5 D5 . A4 . . | Bb4 . D5 F5 . D5 . . | E5 . A5 G5 . E5 . . | D5 - . D5 . . . .`,
      },
      B: {
        chords: 'F C Dm A F C Gm A',
        tune: `C5 . A5 . F5 . C5 . | G5 . E5 . C5 . G4 . | F5 . D5 . A5 . F5 . | E5 - C#5 - A4 . . . |
               A5 . F5 . C5 . F5 . | G5 . C5 . E5 . G5 . | Bb5 . G5 . D5 . G5 . | A5 - - E5 C#5 . . .`,
      },
    },
  },

  /** In macchina sul lungomare: finestrini giù, di corsa, con il ritornello che si apre. */
  strada: {
    bpm: 158,
    beats: 4,
    steps: 2,
    lead: { with: 'clarinetto', level: 0.15 },
    comp: { with: 'marimba', level: 0.11, play: '0.12.012' },
    bass: { with: 'basso', level: 0.24, play: '1.1.5.5.' },
    pad: 0.04,
    drums: { cassa: 'x..xx...', spazzola: '..x...x.', legnetto: 'oooooooo' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'D D G A D Bm G A',
        tune: `F#5 . A5 . F#5 . D5 . | A4 . D5 . F#5 - - . | G5 . F#5 . D5 . B4 . | C#5 . E5 . A4 - - . |
               F#5 . A5 . D6 . A5 . | B5 . A5 . F#5 . D5 . | G5 . B5 . A5 . G5 . | E5 - - . A5 . . .`,
      },
      B: {
        chords: 'G D Em A G D A D',
        tune: `B5 - G5 . D5 . G5 . | A5 - F#5 . D5 . . . | G5 . E5 . B4 . E5 . | C#5 . E5 . A5 - - . |
               B5 . A5 . G5 . D5 . | F#5 . A5 . D5 . F#5 . | E5 . C#5 . A4 . C#5 . | D5 - - - . . . .`,
      },
    },
  },
  /** Alla conquista: una marcetta furba, in punta di piedi, che poi parte di corsa. */
  conquista: {
    bpm: 138,
    beats: 4,
    steps: 2,
    lead: { with: 'marimba', level: 0.2 },
    comp: { with: 'corda', level: 0.1, play: '..0...12' },
    bass: { with: 'basso', level: 0.24, play: '1..15.5.' },
    pad: 0.04,
    drums: { cassa: 'x...x...', legnetto: '..x..x.o', spazzola: 'o.o.o.o.' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Gm Gm Cm D Gm Eb D Gm',
        tune: `G4 . Bb4 . D5 . Bb4 . | G4 . Bb4 D5 G5 - . . | Eb5 . C5 . G4 . C5 . | D5 . F#5 . A4 - - . |
               G4 . Bb4 . D5 . G5 . | Bb5 . G5 . Eb5 . Bb4 . | A4 . D5 . F#5 . A5 . | G5 - - . D5 . . .`,
      },
      B: {
        chords: 'Bb F Gm D Eb Bb Cm D',
        tune: `D5 . F5 . Bb5 - F5 . | C5 . F5 . A5 - F5 . | Bb4 . D5 . G5 . D5 . | F#5 - A5 - D5 . . . |
               G5 . Eb5 . Bb4 . Eb5 . | F5 . D5 . Bb4 . D5 . | Eb5 . G5 . C5 . Eb5 . | D5 - - A4 F#4 . . .`,
      },
    },
  },
  /** Nel tendone: un valzer da trapezisti, che dondola e poi prende il volo. */
  volo: {
    bpm: 168,
    beats: 3,
    steps: 2,
    lead: { with: 'clarinetto', level: 0.15 },
    comp: { with: 'corda', level: 0.11, play: '..0.1.' },
    bass: { with: 'basso', level: 0.25, play: '1.....' },
    pad: 0.05,
    drums: { cassa: 'x.....', spazzola: '..x.x.' },
    form: 'AABA',
    parts: {
      A: {
        chords: 'F F C7 C7 Gm C7 F F Bb F D7 Gm C7 C7 F F',
        tune: `C5 . A5 - - . | F5 . C5 . A4 . | Bb4 . G5 - - . | E5 . C5 . Bb4 . |
               D5 . Bb5 - - . | G5 . A5 . E5 . | F5 - - . A5 . | C5 - - . . . |
               D5 . F5 . Bb5 . | A5 - - . F5 . | F#5 . A5 . D5 . | G5 - - . Bb5 . |
               G5 . F5 . E5 . | Bb5 . G5 . E5 . | F5 - - - - . | A4 . C5 . . .`,
      },
      B: {
        chords: 'Dm Dm A A Bb F Gm C7',
        tune: `D5 . F5 . A5 . | F5 . D5 . A4 . | C#5 . E5 . A5 . | E5 - - . C#5 . |
               D5 . Bb4 . F5 . | C5 . F5 . A5 . | Bb5 . G5 . D5 . | E5 - - . G5 .`,
      },
    },
  },
  /** La casa sottosopra: un tema furtivo in Re minore, con le frasi che salgono e poi tornano a testa in giù. */
  gravita: {
    bpm: 152,
    beats: 4,
    steps: 2,
    lead: { with: 'clarinetto', level: 0.14 },
    comp: { with: 'corda', level: 0.1, play: '.0...1..' },
    bass: { with: 'basso', level: 0.27, play: '1.1.5.1.' },
    pad: 0.03,
    drums: { cassa: 'x..xx...', rullante: '..x...x.' },
    form: 'AABA',
    parts: {
      A: {
        chords: 'Dm Dm Gm A Dm Bb A Dm',
        tune: `D4 . F4 A4 . D5 . . | A4 . F4 D4 . . . . | G4 . Bb4 D5 . G5 . . | E5 . C#5 A4 . . . . |
               D5 D5 . F5 . A5 . F5 | Bb5 . F5 D5 . Bb4 . . | A4 . C#5 E5 . G5 . E5 | D5 - . . A4 . D4 . `,
      },
      B: {
        chords: 'F C Gm Dm Bb F E A',
        tune: `F5 . C5 A4 . C5 F5 . | E5 . C5 G4 . C5 E5 . | D5 . Bb4 G4 . Bb4 D5 . | A4 . D5 F5 - . D5 . |
               Bb4 . D5 F5 . Bb5 . . | A5 . F5 C5 . A4 . . | G#4 . B4 E5 . G#5 . . | A5 - . G5 . E5 C#5 . `,
      },
    },
  },
  /** Equilibrio precario: un valzer in punta di piedi, che sale piano e resta spesso sospeso. */
  equilibrio: {
    bpm: 138,
    beats: 3,
    steps: 2,
    lead: { with: 'fischio', level: 0.15 },
    comp: { with: 'corda', level: 0.1, play: '..x.x.' },
    bass: { with: 'basso', level: 0.24, play: '1.....' },
    pad: 0.04,
    drums: { legnetto: '..o.o.', triangolo: 'o.....' },
    form: 'AABAC',
    parts: {
      A: {
        chords: 'G G Am D Em C D G',
        tune: `G4 . B4 . D5 . | G5 - - . F#5 . | E5 . C5 . A4 . | D5 - - - . . |
               E5 . G5 . B5 . | C6 - - . B5 . | A5 . F#5 . D5 . | G5 - - - . .`,
      },
      B: {
        chords: 'C G C G Am Em A7 D',
        tune: `E5 . E5 . G5 . | D5 - - . B4 . | C5 . E5 . G5 . | B5 - - - . . |
               A5 . E5 . C5 . | B4 - - . E5 . | C#5 . E5 . G5 . | F#5 - - - A5 .`,
      },
      C: {
        chords: 'Em B7 Em A Am D7 G G',
        tune: `B5 - . . G5 . | F#5 - . . D#5 . | E5 . G5 . B5 . | A5 - . . C#5 . |
               C5 . E5 . A5 . | C6 . A5 . F#5 . | G5 - - . D5 . | B4 . D5 . G5 .`,
      },
    },
  },
  /** Riflessi pronti: passi in punta di piedi, e ogni tanto un colpo di scena. */
  riflessi: {
    bpm: 126,
    beats: 4,
    steps: 2,
    swing: 0.2,
    lead: { with: 'marimba', level: 0.24 },
    comp: { with: 'corda', level: 0.08, play: '....x...' },
    bass: { with: 'basso', level: 0.26, play: '1..5..1.' },
    pad: 0.04,
    drums: { legnetto: 'x..o..o.', triangolo: '......o.' },
    form: 'ABAB',
    parts: {
      A: {
        chords: 'Am Am Dm E Am F E Am',
        tune: `A4 . . C5 . . A4 . | E5 . . F5 . E5 . . | D5 . . F5 . . D5 . | B4 . B4 . B4 . . . |
               A4 . . C5 . . A4 . | F5 . . G5 . F5 . . | E5 . . G#5 . . E5 . | A4 . A4 . A4 . . .`,
      },
      B: {
        chords: 'F C G Am Dm Am E Am',
        tune: `F5 . . . C5 . . . | C5 . . E5 . G5 . . | B5 . . G5 . D5 . . | E5 . D5 . A4 . . . |
               F5 . . . D5 . . . | A4 . . C5 . E5 . . | B5 . . G#5 . E5 . . | E5 . D5 . A4 . . .`,
      },
    },
  },
  /** Conti al volo: un carillon che conta uno, due, tre. */
  conti: {
    bpm: 144,
    beats: 4,
    steps: 2,
    lead: { with: 'carillon', level: 0.22 },
    comp: { with: 'marimba', level: 0.1, play: '0.1.2.1.' },
    bass: { with: 'basso', level: 0.24, play: '1...5...' },
    drums: { legnetto: 'x.o.x.o.', spazzola: '....x...' },
    form: 'ABAC',
    parts: {
      A: {
        chords: 'F F Bb C F Dm Gm C',
        tune: `C5 . F5 . A5 . . . | A5 . F5 . C5 . F5 . | F5 . Bb5 . D6 . . . | G5 F5 E5 D5 C5 . . . |
               C5 . F5 . A5 . . . | A5 . F5 . D5 . F5 . | G5 . Bb5 . D6 . . . | G5 F5 E5 D5 C5 . . .`,
      },
      B: {
        chords: 'Bb F Gm C Bb F C F',
        tune: `D6 . . . Bb5 . F5 . | A5 . . . F5 . C5 . | D5 G5 Bb5 . Bb5 . . . | E5 . F5 . G5 . . . |
               D6 . . . Bb5 . F5 . | A5 . . . F5 . C5 . | C5 E5 G5 . G5 . . . | F5 . G5 . A5 . . .`,
      },
      C: {
        chords: 'Dm Am Bb F Gm Dm C F',
        tune: `D5 . D5 . F5 . F5 . | A5 . A5 . E5 . . . | F5 . F5 . Bb5 . Bb5 . | C6 . A5 . C5 . . . |
               D5 . D5 . G5 . G5 . | A5 . A5 . F5 . . . | E5 . E5 . G5 . G5 . | C6 . A5 . C5 . . .`,
      },
    },
  },
  /** Dritto al centro: calma e occhio fino, un valzerino. */
  centro: {
    bpm: 112,
    beats: 3,
    steps: 2,
    lead: { with: 'fischio', level: 0.14 },
    comp: { with: 'corda', level: 0.09, play: '..x.x.' },
    bass: { with: 'basso', level: 0.22, play: '1.....' },
    pad: 0.06,
    drums: { triangolo: 'o.....' },
    form: 'ABA',
    parts: {
      A: {
        chords: 'Bb Gm Eb F Bb Gm F Bb',
        tune: `Bb4 - D5 - F5 - | G5 - - F5 D5 - | Eb5 - G5 - Bb5 - | A5 - - - . . |
               Bb4 - D5 - F5 - | G5 - - F5 D5 - | F5 - A5 - C6 - | F5 - - - . .`,
      },
      B: {
        chords: 'Eb Bb Cm Gm Eb Bb F Bb',
        tune: `Bb5 - - - G5 - | F5 - D5 - Bb4 - | C5 - D5 - Eb5 - | D5 - - - . . |
               Bb5 - - - G5 - | F5 - D5 - Bb4 - | C5 - D5 - F5 - | D5 - - - . .`,
      },
    },
  },
  /** Blocco su blocco: ogni battuta sale di un gradino. */
  blocchi: {
    bpm: 132,
    beats: 4,
    steps: 2,
    lead: { with: 'organetto', level: 0.11 },
    comp: { with: 'marimba', level: 0.12, play: '0.2.1.2.' },
    bass: { with: 'basso', level: 0.27, play: '1.1.5.5.' },
    pad: 0.03,
    drums: { cassa: 'x...x...', legnetto: '..o...o.' },
    form: 'AABC',
    parts: {
      A: {
        chords: 'D G D A Bm G A D',
        tune: `F#4 . F#4 . A4 . D5 . | G4 . B4 . D5 . . . | A4 . A4 . D5 . F#5 . | A5 . E5 . C#5 . . . |
               F#4 . F#4 . B4 . D5 . | G4 . B4 . D5 . . . | C#5 . C#5 . E5 . A5 . | F#5 . D5 . A4 . . .`,
      },
      B: {
        chords: 'G D Em Bm G D A A',
        tune: `D5 . . . G5 . D5 . | A4 . . . D5 . A4 . | G4 . B4 . E5 . G5 . | F#5 - - - . . D5 . |
               D5 . . . G5 . D5 . | A4 . . . D5 . A4 . | A4 . C#5 . E5 . A5 . | A5 - - - . . E5 .`,
      },
      C: {
        chords: 'Bm G D A G A D D',
        tune: `F#5 . F#5 . D5 . D5 . | B4 . D5 . G5 . . . | A5 . F#5 . D5 . A4 . | A4 - - - . . . . |
               G5 . G5 . D5 . D5 . | C#5 . E5 . A5 . . . | A5 . F#5 . D5 . A4 . | F#4 - - - . . . .`,
      },
    },
  },
  /** Lancio dei coltelli: rullo di tamburi e trombette da circo. */
  coltelli: {
    bpm: 138,
    beats: 4,
    steps: 2,
    lead: { with: 'trombetta', level: 0.11 },
    comp: { with: 'organetto', level: 0.05, play: '.x.x.x.x' },
    bass: { with: 'basso', level: 0.27, play: '1...5...' },
    drums: { cassa: 'x...x...', rullante: '..xo..xx', piatto: 'x.......' },
    form: 'ABAB',
    parts: {
      A: {
        chords: 'Cm Cm Fm G7 Cm Ab G7 Cm',
        tune: `G4 . G4 G4 C5 Eb5 . . | Eb5 . F5 . Eb5 . C5 . | C5 . C5 C5 F5 Ab5 . . | D5 . B4 . G4 . . . |
               G4 . G4 G4 C5 Eb5 . . | Eb5 . F5 . Eb5 . C5 . | B4 . B4 B4 D5 F5 . . | Eb5 . C5 . G4 . . .`,
      },
      B: {
        chords: 'Ab Eb Fm Cm Ab Eb G7 Cm',
        tune: `Ab5 - - . Eb5 . C5 . | Eb5 - - . Bb4 . G4 . | Ab4 . C5 . F5 . Ab5 . | Eb5 D5 C5 . G4 . . . |
               Ab5 - - . Eb5 . C5 . | Eb5 - - . Bb4 . G4 . | G4 . B4 . D5 . F5 . | Eb5 D5 C5 . G4 . . .`,
      },
    },
  },
  /** Segui la freccia: scatti di qua e di là, dritta e svelta. */
  frecce: {
    bpm: 160,
    beats: 4,
    steps: 2,
    lead: { with: 'gettone', level: 0.1 },
    comp: { with: 'marimba', level: 0.12, play: 'x..x..x.' },
    bass: { with: 'basso', level: 0.27, play: '1..1..5.' },
    pad: 0.03,
    drums: { cassa: 'x..x..x.', piatto: '..o...o.' },
    form: 'ABCAB',
    parts: {
      A: {
        chords: 'A A D E A F#m E A',
        tune: `A4 . . E5 . . C#5 . | A5 . . C#5 . . E5 . | D5 . . A5 . . F#5 . | G#5 . . E5 . B4 . . |
               A4 . . E5 . . C#5 . | A5 . . C#5 . . F#5 . | E5 . . B5 . . G#5 . | E5 . . C#5 . A4 . .`,
      },
      B: {
        chords: 'D A E A D A E E',
        tune: `F#5 . F#5 . A4 . . . | A5 . A5 . C#5 . . . | E5 . E5 . B5 . . . | E5 . C#5 . E5 . . . |
               F#5 . F#5 . A4 . . . | A5 . A5 . C#5 . . . | E5 . E5 . B5 . . . | G#5 . E5 . G#5 . . .`,
      },
      C: {
        chords: 'F#m D A E',
        tune: `A4 . C#5 F#5 . C#5 . . | D5 . F#5 A5 . F#5 . . | A4 . C#5 E5 . C#5 . . | E5 . G#5 B5 . G#5 . .`,
      },
    },
  },
  /** Il serpentone: una melodia che striscia, tutta a semitoni vicini. */
  serpente: {
    bpm: 124,
    beats: 4,
    steps: 2,
    swing: 0.12,
    lead: { with: 'clarinetto', level: 0.14 },
    comp: { with: 'corda', level: 0.1, play: 'x...x.x.' },
    bass: { with: 'basso', level: 0.26, play: '1..5.1..' },
    drums: { legnetto: 'x..x..o.', spazzola: '..o...o.' },
    form: 'ABAB',
    parts: {
      A: {
        chords: 'Gm Gm Cm D Gm Eb D Gm',
        tune: `G4 - A4 - Bb4 - A4 - | Bb4 - A4 - G4 . . . | C5 - D5 - Eb5 - D5 - | A4 - - - . . . . |
               G4 - A4 - Bb4 - A4 - | Bb4 - A4 - G4 . . . | D5 - Eb5 - Gb5 - F5 - | G4 - - - . . . .`,
      },
      B: {
        chords: 'Bb F Gm Dm Cm Gm D Gm',
        tune: `F5 - Eb5 - D5 . . . | C5 - D5 - F5 . . . | G5 - D5 - Bb4 - A4 - | A4 - Bb4 - A4 . . . |
               Eb5 - D5 - C5 . . . | Bb4 - C5 - D5 . . . | A5 - Gb5 - D5 - C5 - | G4 - A4 - G4 . . .`,
      },
    },
  },
  /** Salta la corda: la conta del cortile, a due a due. */
  corda: {
    bpm: 148,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.15 },
    comp: { with: 'corda', level: 0.11, play: '..x...x.' },
    bass: { with: 'basso', level: 0.27, play: '1...5...' },
    drums: { cassa: 'x...x...', spazzola: '..x...x.', legnetto: '......oo' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'C C F G C Am G C',
        tune: `E5 . E5 . C5 . E5 . | G5 . E5 . C5 . . . | C5 . C5 . F5 . A5 . | D5 . B4 . G4 . . . |
               E5 . E5 . C5 . E5 . | A5 . E5 . C5 . . . | B4 . B4 . D5 . G5 . | E5 . C5 . G4 . . .`,
      },
      B: {
        chords: 'F C Dm G F C G C',
        tune: `A5 . A5 . F5 . A5 . | E5 . E5 . C5 . . . | A4 . D5 . F5 . D5 . | B4 . C5 . D5 . . . |
               A5 . A5 . F5 . A5 . | E5 . E5 . C5 . . . | G4 . B4 . D5 . B4 . | C5 . D5 . E5 . . .`,
      },
    },
  },
  /** Tempo scaduto: un orologio che zoppica, a un passo che non aiuta a contare i secondi. */
  cronometro: {
    bpm: 107,
    beats: 3,
    steps: 2,
    lead: { with: 'marimba', level: 0.22 },
    comp: { with: 'corda', level: 0.08, play: '..x..x' },
    bass: { with: 'basso', level: 0.24, play: '1..5..' },
    pad: 0.04,
    drums: { legnetto: 'x..o..' },
    form: 'ABA',
    parts: {
      A: {
        chords: 'Dm Am Bb F Gm Dm A Dm',
        tune: `D5 . . A4 . F4 | E5 . . C5 . A4 | F5 . D5 . Bb4 . | C5 - - . A4 . |
               Bb4 . . G4 . D5 | F5 . . D5 . A4 | C#5 . E5 . A5 . | D5 - - . . .`,
      },
      B: {
        chords: 'F C Bb Dm Gm F A A',
        tune: `A5 . . F5 . C5 | G5 . . E5 . C5 | F5 . . D5 . Bb4 | A4 - - . D5 . |
               G5 . Bb5 . G5 . | F5 . A5 . F5 . | E5 . C#5 . A4 . | E5 - - . . .`,
      },
    },
  },
  /** Uno dopo l'altro: una scaletta che sale di un gradino a battuta, come i numeri. */
  palloncini: {
    bpm: 150,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.14 },
    comp: { with: 'marimba', level: 0.11, play: '0.1.2.1.' },
    bass: { with: 'basso', level: 0.25, play: '1...5...' },
    drums: { spazzola: '..x...x.', triangolo: 'o.......' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Eb Fm Gm Ab Bb Cm Bb Eb',
        tune: `Eb5 . Eb5 G5 . Eb5 . . | F5 . F5 Ab5 . F5 . . | G5 . G5 Bb5 . G5 . . | Ab5 . Ab5 C6 . Ab5 . . |
               Bb5 . F5 D5 . F5 . . | C6 . G5 Eb5 . G5 . . | F5 . Ab5 . G5 . F5 . | Eb5 . . . Bb4 . . .`,
      },
      B: {
        chords: 'Ab Eb Bb Cm Ab Eb Bb Bb',
        tune: `C6 . Ab5 . Eb5 . Ab5 . | Bb5 . G5 . Eb5 . . . | F5 . D5 . Bb4 . D5 . | G5 . Eb5 . C5 . . . |
               Ab4 . C5 . Eb5 . Ab5 . | G5 . Eb5 . Bb4 . . . | D5 . F5 . Bb5 . Ab5 . | F5 - - . . . . .`,
      },
    },
  },
  /** Il colore bugiardo: allegra e poi triste con le stesse note, per confondere. */
  colori: {
    bpm: 140,
    beats: 4,
    steps: 2,
    lead: { with: 'organetto', level: 0.11 },
    comp: { with: 'corda', level: 0.1, play: '..x..x.x' },
    bass: { with: 'basso', level: 0.27, play: '1..1.5..' },
    pad: 0.03,
    drums: { cassa: 'x..x....', spazzola: '....x...', legnetto: '.o...o.o' },
    form: 'ABAB',
    parts: {
      A: {
        chords: 'C C F G C Am D G',
        tune: `E5 . G5 . . E5 C5 . | E5 . G5 . . . . . | F5 . A5 . . F5 C5 . | D5 . G5 . . . . . |
               E5 . G5 . . E5 C5 . | C5 . E5 . . A4 . . | F#5 . A5 . . F#5 D5 . | G5 - - . . . . .`,
      },
      B: {
        chords: 'Cm Cm Fm G Cm Ab G G',
        tune: `Eb5 . G5 . . Eb5 C5 . | Eb5 . G5 . . . . . | F5 . Ab5 . . F5 C5 . | D5 . G5 . . . . . |
               Eb5 . G5 . . Eb5 C5 . | C5 . Eb5 . . Ab4 . . | B4 . D5 . . F5 D5 . | G5 - - . . . . .`,
      },
    },
  },
  /** Salto al millimetro: una rumba da stagno, con un salto grande in ogni frase. */
  rana: {
    bpm: 116,
    beats: 4,
    steps: 2,
    swing: 0.16,
    lead: { with: 'clarinetto', level: 0.14 },
    comp: { with: 'corda', level: 0.1, play: '.x.x.xx.' },
    bass: { with: 'basso', level: 0.28, play: '1..5..1.' },
    drums: { cassa: 'x..x..x.', legnetto: 'o.o..o..' },
    form: 'ABA',
    parts: {
      A: {
        chords: 'F F C7 C7 Gm C7 F F',
        tune: `F4 . F5 . . C5 A4 . | C5 . D5 . C5 . . . | E4 . E5 . . Bb4 G4 . | Bb4 . C5 . Bb4 . . . |
               G4 . G5 . . D5 Bb4 . | E5 . D5 . C5 . Bb4 . | A4 . C5 . F5 . . . | F4 - . . . . . .`,
      },
      B: {
        chords: 'Bb F C7 F Bb F G C7',
        tune: `D5 . D5 . F5 . D5 . | C5 . A4 . C5 - . . | Bb4 . C5 . E5 . G5 . | F5 . C5 . A4 . . . |
               D5 . D5 . Bb5 . F5 . | A5 . F5 . C5 - . . | B4 . D5 . G5 . F5 . | E5 . G5 . C5 . . .`,
      },
    },
  },
  /** Trova l'intruso: un'indagine a passi felpati. */
  intruso: {
    bpm: 128,
    beats: 4,
    steps: 2,
    swing: 0.22,
    lead: { with: 'clarinetto', level: 0.13 },
    comp: { with: 'marimba', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.3, play: '1.3.5.3.' },
    drums: { spazzola: '..x...x.', piatto: 'o..oo..o' },
    form: 'AABA',
    parts: {
      A: {
        chords: 'Em Em Am Em C B7 Em B7',
        tune: `E4 . G4 . B4 . . Bb4 | B4 - - . . . . . | A4 . C5 . E5 . . Eb5 | E5 - - . B4 . . . |
               G5 . . E5 . C5 . . | F#5 . . D#5 . B4 . . | E5 . B4 . G4 . E4 . | F#4 . A4 . B4 . . .`,
      },
      B: {
        chords: 'Am D G C Am Em F# B7',
        tune: `C5 . E5 . A5 . G5 . | F#5 . D5 . A4 . . . | B4 . D5 . G5 . F#5 . | E5 . C5 . G4 . . . |
               A4 . C5 . E5 . A5 . | G5 . E5 . B4 . . . | C#5 . F#5 . A#5 . . . | B5 . A5 . F#5 . D#5 .`,
      },
    },
  },
  /** Quanto è lungo?: note corte e note lunghe, a coppie. */
  misura: {
    bpm: 104,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.13 },
    comp: { with: 'corda', level: 0.09, play: '0.1.2.1.' },
    bass: { with: 'basso', level: 0.23, play: '1.....5.' },
    pad: 0.05,
    drums: { triangolo: 'o...o...' },
    form: 'AB',
    parts: {
      A: {
        chords: 'A E F#m D A E D E',
        tune: `A4 . C#5 - - - . . | B4 . E5 - - - . . | A4 . F#5 - - - . . | F#5 E5 D5 - - . . . |
               E5 . A5 - - - . . | G#5 . E5 - - - . . | F#5 . A5 . F#5 . D5 . | E5 - - - . . . .`,
      },
      B: {
        chords: 'D A Bm F#m D A E A',
        tune: `F#5 - - - A5 . F#5 . | E5 - - - C#5 . . . | D5 - - - F#5 . D5 . | C#5 - - - A4 . . . |
               D5 . F#5 . A5 - - - | C#6 . A5 . E5 - - - | B4 . E5 . G#5 . B5 . | A5 - - - . . . .`,
      },
    },
  },
  /** Non farlo cadere: scivola giù a gradini e torna su, brillante come il ghiaccio. */
  ghiaccio: {
    bpm: 132,
    beats: 3,
    steps: 2,
    lead: { with: 'carillon', level: 0.2 },
    comp: { with: 'corda', level: 0.09, play: '..x.x.' },
    bass: { with: 'basso', level: 0.22, play: '1.....' },
    pad: 0.06,
    drums: { triangolo: 'o...o.', spazzola: '..x...' },
    form: 'ABAB',
    parts: {
      A: {
        chords: 'Bm A G F#m G D Em F#',
        tune: `B5 . A5 . F#5 . | A5 . E5 . C#5 . | G5 . D5 . B4 . | F#5 . C#5 . A4 . |
               B4 . D5 . G5 . | A5 . F#5 . D5 . | G5 . E5 . B4 . | A#4 - - . C#5 . `,
      },
      B: {
        chords: 'D A Bm G D Em F# Bm',
        tune: `F#5 - - . A5 . | E5 - - . C#5 . | D5 - - . F#5 . | B5 - - . G5 . |
               A5 . F#5 . D5 . | B4 . E5 . G5 . | F#5 . A#5 . C#6 . | B5 - - . . . `,
      },
    },
  },
  /** Acchiappa la mosca: un ronzio di note vicinissime, sempre di corsa. */
  mosca: {
    bpm: 172,
    beats: 4,
    steps: 2,
    lead: { with: 'fisarmonica', level: 0.12 },
    comp: { with: 'corda', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.27, play: '1...5...' },
    drums: { cassa: 'x...x...', spazzola: '..x.x.x.' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Gm Gm D D Gm Cm D Gm',
        tune: `G5 F#5 G5 A5 Bb5 A5 G5 . | D5 . G5 . D5 . . . | F#5 F5 F#5 G5 A5 G5 F#5 . | D5 . A4 . D5 . . . |
               G5 F#5 G5 A5 Bb5 A5 G5 . | C6 . G5 . Eb5 . . . | D5 Eb5 F#5 G5 A5 F#5 C5 . | Bb4 . A4 . G4 . . .`,
      },
      B: {
        chords: 'Eb Bb F Gm Eb Bb D D',
        tune: `Bb5 . G5 . Eb5 . G5 . | F5 E5 F5 G5 F5 . D5 . | A5 . F5 . C5 . F5 . | G5 F#5 G5 A5 Bb5 . G5 . |
               Eb5 . G5 . Bb5 . Eb5 . | D5 C#5 D5 Eb5 F5 . Bb4 . | A4 . D5 . F#5 . A5 . | D6 . C6 . A5 . F#5 .`,
      },
    },
  },
  /** Quanti erano?: domanda e risposta, con una pausa per pensarci. */
  quanti: {
    bpm: 122,
    beats: 4,
    steps: 2,
    lead: { with: 'gettone', level: 0.1 },
    comp: { with: 'marimba', level: 0.11, play: 'x..x.x..' },
    bass: { with: 'basso', level: 0.26, play: '1..1..5.' },
    pad: 0.04,
    drums: { cassa: 'x...x...', legnetto: '..o..o..' },
    form: 'ABAC',
    parts: {
      A: {
        chords: 'Ab Fm Db Eb Ab Fm Eb Ab',
        tune: `C5 . Eb5 . Ab5 . . . | C5 . F5 . Ab5 . . . | F5 . Db5 . Ab4 . Db5 . | Eb5 - - . . . . . |
               Eb5 . Ab5 . C6 . . . | Ab5 . F5 . C5 . . . | Bb4 . Eb5 . G5 . Bb5 . | Ab5 - - . . . . .`,
      },
      B: {
        chords: 'Db Ab Eb Fm Db Ab Eb Eb',
        tune: `Ab5 . F5 . Db5 . F5 . | Eb5 . C5 . Ab4 . . . | G4 . Bb4 . Eb5 . G5 . | Ab5 . F5 . C5 . . . |
               Db5 . F5 . Ab5 . F5 . | C5 . Eb5 . Ab5 . . . | G5 . F5 . Eb5 . Db5 . | Bb4 - - . . . . .`,
      },
      C: {
        chords: 'Fm Cm Db Ab Db Eb Ab Ab',
        tune: `F5 . Ab5 . C6 . Ab5 . | G5 . Eb5 . C5 . . . | F5 . Ab5 . F5 . Db5 . | Eb5 . C5 . Ab4 . . . |
               Db5 . Db5 . F5 . Ab5 . | G5 . Eb5 . Bb4 . Eb5 . | C5 . Eb5 . Ab5 . . . | Ab4 - - . . . . .`,
      },
    },
  },
  /** Gonfia e scoppia: destra, sinistra, destra, sinistra, con il botto alla fine della frase. */
  gonfia: {
    bpm: 164,
    beats: 4,
    steps: 2,
    lead: { with: 'trombetta', level: 0.1 },
    comp: { with: 'organetto', level: 0.05, play: '.x.x.x.x' },
    bass: { with: 'basso', level: 0.28, play: '1.5.1.5.' },
    drums: { cassa: 'x.x.x.x.', rullante: '.......x', piatto: 'x.......' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Bb Bb F F Gm Eb F Bb',
        tune: `Bb4 . D5 . Bb4 . D5 . | F5 . D5 . F5 . . . | A4 . C5 . A4 . C5 . | F5 . C5 . F5 . . . |
               G4 . Bb4 . D5 . G5 . | Bb5 . G5 . Eb5 . G5 . | F5 F5 F5 F5 A5 . F5 . | Bb5 . . . . . . .`,
      },
      B: {
        chords: 'Eb Bb C F Eb Bb F Bb',
        tune: `G5 . Eb5 . G5 . Eb5 . | F5 . D5 . F5 . D5 . | E5 . C5 . E5 . G5 . | A5 . F5 . C5 . . . |
               G5 . Bb5 . G5 . Eb5 . | F5 . Bb5 . F5 . D5 . | C5 D5 Eb5 F5 G5 A5 C6 . | Bb5 . F5 . Bb5 . . .`,
      },
    },
  },
  /** Positivo o negativo?: la macchina ronza in minore, e a ogni cambio di polo la melodia salta dall'altra parte. */
  polarita: {
    bpm: 132,
    beats: 4,
    steps: 2,
    lead: { with: 'gettone', level: 0.1 },
    comp: { with: 'marimba', level: 0.1, play: '0.2.1.2.' },
    bass: { with: 'basso', level: 0.27, play: '1.8.1.8.' },
    drums: { cassa: 'x...x...', legnetto: '..o..o.o' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Dm Dm Bb C Dm Gm A7 Dm',
        tune: `D5 . D5 . A4 . F5 . | D5 . F5 . A5 . . . | Bb5 . F5 . D5 . F5 . | E5 . G5 . C5 . . . |
               D5 . D5 . A4 . F5 . | G5 . Bb5 . D5 . G5 . | E5 . C#5 . A4 . C#5 . | D5 - - . . . . .`,
      },
      B: {
        chords: 'F C Bb F Gm Dm A7 A7',
        tune: `A5 . C6 . A5 . F5 . | G5 . E5 . C5 . . . | F5 . D5 . Bb4 . D5 . | C5 . F5 . A5 . . . |
               Bb5 . G5 . D5 . G5 . | A5 . F5 . D5 . . . | C#5 . E5 . G5 . E5 . | A5 . G5 . E5 . C#5 .`,
      },
    },
  },
  /** Il pollaio: un ballo sull'aia, con le note che beccano. */
  pollaio: {
    bpm: 140,
    beats: 4,
    steps: 2,
    swing: 0.12,
    lead: { with: 'clarinetto', level: 0.2 },
    comp: { with: 'corda', level: 0.1, play: '..x...x.' },
    bass: { with: 'basso', level: 0.26, play: '1...5...' },
    drums: { cassa: 'x...x...', legnetto: '..x...xx' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'D D G A D Bm E7 A',
        tune: `D5 . D5 D5 F#5 . A5 . | F#5 . D5 . A4 . . . | G5 . G5 G5 B5 . G5 . | E5 . C#5 . A4 . . . |
               D5 . D5 D5 F#5 . A5 . | B5 . F#5 . D5 . . . | E5 . E5 E5 G#5 . B5 . | A5 - - . . . . .`,
      },
      B: {
        chords: 'G D A D G D A D',
        tune: `B5 . B5 . G5 . D5 . | A5 . A5 . F#5 . D5 . | C#5 . E5 . A5 . G5 . | F#5 . D5 . A4 . . . |
               B5 . B5 . G5 . D5 . | A5 . A5 . F#5 . D5 . | E5 . C#5 . A4 . C#5 . | D5 . . D5 D5 . . .`,
      },
    },
  },
  /** Il cerchio perfetto: un valzer che gira su sé stesso e torna da dove era partito. */
  cerchio: {
    bpm: 112,
    beats: 3,
    steps: 2,
    lead: { with: 'carillon', level: 0.26 },
    comp: { with: 'corda', level: 0.09, play: '..x.x.' },
    bass: { with: 'basso', level: 0.2, play: '1.....' },
    pad: 0.06,
    form: 'ABAB',
    parts: {
      A: {
        chords: 'F Dm Gm C F Dm Gm C',
        tune: `A5 - F5 - C5 - | D5 - F5 - A5 - | Bb5 - A5 - G5 - | E5 - - - . . |
               A5 - F5 - C5 - | D5 - F5 - A5 - | G5 - Bb5 - A5 - | G5 - - - . .`,
      },
      B: {
        chords: 'Bb F C F Bb F C F',
        tune: `D5 - F5 - Bb5 - | A5 - - - F5 - | G5 - E5 - C5 - | F5 - - - . . |
               D5 - F5 - Bb5 - | C6 - - - A5 - | G5 - Bb5 - E5 - | F5 - - - . .`,
      },
    },
  },
  /** Spegni tutto: è tardi e si va in punta di piedi, ma qualcuno tiene ancora la luce accesa. */
  lampadine: {
    bpm: 138,
    beats: 4,
    steps: 2,
    swing: 0.3,
    lead: { with: 'marimba', level: 0.24 },
    comp: { with: 'organetto', level: 0.045, play: '..x..x..' },
    bass: { with: 'basso', level: 0.28, play: '1.5.8.5.' },
    drums: { spazzola: 'x.xxx.xx', cassa: 'x...o...' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'Am Am Dm Dm E7 E7 Am Am',
        tune: `A4 . C5 . E5 . . C5 | A4 . . . E5 - - . | D5 . F5 . A5 . . F5 | D5 . . . A5 - - . |
               G#4 . B4 . E5 . . B4 | D5 . . . B4 - - . | C5 . E5 . A5 . E5 . | A4 - - . . . . .`,
      },
      B: {
        chords: 'F C E7 Am F C E7 E7',
        tune: `C5 . F5 . A5 . . F5 | G5 . E5 . C5 . . . | B4 . E5 . G#5 . . E5 | A5 . E5 . C5 . . . |
               F5 . A5 . C6 . . A5 | G5 . . . E5 - - . | D5 . B4 . G#4 . B4 . | E5 - - . . . . .`,
      },
    },
  },
  /** Uova al volo: una polka da cortile, di corsa da un nido all'altro. */
  uova: {
    bpm: 150,
    beats: 4,
    steps: 2,
    lead: { with: 'fischio', level: 0.13 },
    comp: { with: 'fisarmonica', level: 0.05, play: '..x...x.' },
    bass: { with: 'basso', level: 0.27, play: '1...5...' },
    drums: { cassa: 'x...x...', rullante: '..o...o.', legnetto: '.......x' },
    form: 'AABAB',
    parts: {
      A: {
        chords: 'C F G C Am Dm G C',
        tune: `E5 . G5 . C6 . G5 . | A5 . F5 . C5 . . . | B4 . D5 . G5 . F5 . | E5 . C5 . G4 . . . |
               C5 . E5 . A5 . E5 . | F5 . D5 . A4 . . . | G5 G5 F5 F5 D5 . B4 . | C5 . . . C5 . . .`,
      },
      B: {
        chords: 'F C G Am F C D7 G',
        tune: `A5 A5 . A5 C6 . A5 . | G5 G5 . G5 E5 . C5 . | D5 . B4 . D5 . G5 . | E5 . C5 . A4 . . . |
               A5 A5 . A5 C6 . A5 . | G5 G5 . G5 E5 . C5 . | F#5 . A5 . D5 . F#5 . | G5 . . . . . . .`,
      },
    },
  },
}

// ---------------------------------------------------------------- Dallo spartito alle note

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const semitone = (letter: string, sign = '') => LETTERS[letter]! + (sign === '#' ? 1 : sign === 'b' ? -1 : 0)

/** "F#4" → 66, il numero della nota (il La dell'orchestra, A4, è 69). */
export function midiOf(name: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(name)
  if (!match) throw new Error(`Nota sconosciuta: ${name}`)
  return 12 * (Number(match[3]) + 1) + semitone(match[1]!, match[2])
}

const QUALITIES: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10] }
/** "F#m" → la nota di base (0-11) e gli intervalli. */
export function chordOf(name: string) {
  const match = /^([A-G])([#b]?)(m|7|)$/.exec(name)
  if (!match) throw new Error(`Accordo sconosciuto: ${name}`)
  return { root: (semitone(match[1]!, match[2]) + 12) % 12, tones: QUALITIES[match[3]!]! }
}

/** L'accordo vicino al Do centrale: le sue note, dalla più bassa, qualunque sia la prima. */
function voicing({ root, tones }: ReturnType<typeof chordOf>) {
  return tones
    .slice(0, 4)
    .map((t) => 55 + ((root + t - 55 + 120) % 12))
    .sort((a, b) => a - b)
}

/** Il basso sta fra il Mi e il Re sopra: più giù gli altoparlanti dei telefoni non arrivano. */
const bassOf = (root: number) => 40 + ((root - 40 + 120) % 12)

export type NoteEvent = { step: number; with: Instrument; midi: number; steps: number; level: number }
export type DrumEvent = { step: number; drum: Drum; level: number }
export type Score = { length: number; notes: NoteEvent[]; drums: DrumEvent[] }

const bar = (song: Song) => song.beats * song.steps
export const tokensOf = (tune: string) => tune.split(/[\s|]+/).filter(Boolean)
export const chordsOf = (part: Part) => part.chords.split(' ')

/** Una canzone intera, pronta da suonare: ogni nota con il suo passo. Alla fine ricomincia da capo. */
export function scoreOf(song: Song): Score {
  const width = bar(song)
  const notes: NoteEvent[] = []
  const drums: DrumEvent[] = []
  let start = 0
  for (const letter of song.form) {
    const part = song.parts[letter.toUpperCase()]!
    const chords = chordsOf(part)
    if (song.lead && part.tune && letter === letter.toUpperCase()) {
      const tokens = tokensOf(part.tune)
      tokens.forEach((token, i) => {
        if (token === '.' || token === '-') return
        let steps = 1
        while (tokens[i + steps] === '-') steps++
        notes.push({ step: start + i, with: song.lead!.with, midi: midiOf(token), steps, level: song.lead!.level })
      })
    }
    chords.forEach((name, b) => {
      const at = start + b * width
      const chord = chordOf(name)
      const tones = voicing(chord)
      if (song.pad) for (const midi of tones.slice(0, 3)) notes.push({ step: at, with: 'velo', midi, steps: width, level: song.pad })
      for (let i = 0; i < width; i++) {
        const comp = song.comp?.play[i] ?? '.'
        if (song.comp && comp !== '.') {
          const picked = comp === 'x' ? tones.slice(0, 3) : [Number(comp) < 3 ? tones[Number(comp)]! : tones[0]! + 12]
          for (const midi of picked) notes.push({ step: at + i, with: song.comp.with, midi, steps: 1, level: song.comp.level })
        }
        const low = song.bass?.play[i] ?? '.'
        if (song.bass && low !== '.') {
          const up = { '1': 0, '3': chord.tones[1]!, '5': 7, '8': 12 }[low]!
          notes.push({ step: at + i, with: song.bass.with, midi: bassOf(chord.root) + up, steps: 2, level: song.bass.level })
        }
        for (const [drum, play] of Object.entries(song.drums ?? {}) as [Drum, string][]) {
          if (play[i] !== '.') drums.push({ step: at + i, drum, level: play[i] === 'x' ? 0.4 : 0.22 })
        }
      }
    })
    start += chords.length * width
  }
  const byStep = (a: { step: number }, b: { step: number }) => a.step - b.step
  return { length: start, notes: notes.sort(byStep), drums: drums.sort(byStep) }
}

export const stepSeconds = (song: Song) => 60 / song.bpm / song.steps
