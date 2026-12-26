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
