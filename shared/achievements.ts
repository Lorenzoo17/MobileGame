/**
 * Medaglie personali e traguardi del bancone, uguali per server e app.
 * Non si salvano: si ricavano dai numeri del profilo e del gruppo, quindi non possono andare persi
 * e cambiando una soglia qui cambia per tutti.
 */

/** I numeri di una persona da cui nascono le medaglie. */
export type PlayerStats = {
  played: number
  wins: number
  perfect: number
  podiums: number
  seasonWins: number
  /** La serie più lunga di giorni di fila in cui ha giocato. */
  streak: number
}

export type Medal = { id: string; name: string; how: string; stat: keyof PlayerStats; target: number }

export const MEDALS = [
  { id: 'prima-partita', name: 'Prima partita', how: 'Gioca la tua prima sfida', stat: 'played', target: 1 },
  { id: 'habitue', name: 'Di casa', how: 'Gioca 30 sfide', stat: 'played', target: 30 },
  { id: 'veterano', name: 'Veterano', how: 'Gioca 100 sfide', stat: 'played', target: 100 },
  { id: 'prima-vittoria', name: 'Prima vittoria', how: 'Vinci una giornata', stat: 'wins', target: 1 },
  { id: 'asso', name: 'Asso', how: 'Vinci 10 giornate', stat: 'wins', target: 10 },
  { id: 'perfetto', name: 'Perfetto!', how: 'Fai il massimo in una sfida', stat: 'perfect', target: 1 },
  { id: 'perfezionista', name: 'Perfezionista', how: 'Fai il massimo 10 volte', stat: 'perfect', target: 10 },
  { id: 'costante', name: 'Costante', how: 'Gioca 7 giorni di fila', stat: 'streak', target: 7 },
  { id: 'instancabile', name: 'Instancabile', how: 'Gioca 30 giorni di fila', stat: 'streak', target: 30 },
  { id: 'podio', name: 'Sul podio', how: 'Finisci un mese tra i primi tre', stat: 'podiums', target: 1 },
  { id: 're-del-mese', name: 'Re del mese', how: 'Vinci una stagione', stat: 'seasonWins', target: 1 },
] as const satisfies readonly Medal[]

export type MedalId = (typeof MEDALS)[number]['id']

/** I numeri di un bancone, di tutto il gruppo insieme. */
export type StallStats = {
  /** Giornate in cui hanno giocato almeno in due. */
  together: number
  /** Giornate in cui hanno giocato tutti (almeno in due). */
  full: number
  /** Partite fatte al massimo. */
  perfect: number
  /** Stagioni finite e salvate. */
  seasons: number
  /** Partite di tutti, in totale. */
  plays: number
}

export type Decoration = { id: string; name: string; how: string; stat: keyof StallStats; target: number }

/** Ogni traguardo di squadra sblocca una decorazione per il tendone. */
export const DECORATIONS = [
  { id: 'bandierine', name: 'Bandierine', how: 'Giocate in due la stessa sfida', stat: 'together', target: 1 },
  { id: 'lucine', name: 'Lucine', how: 'Una giornata in cui giocate tutti', stat: 'full', target: 1 },
  { id: 'stelle', name: 'Stelle', how: 'Qualcuno fa il massimo in una sfida', stat: 'perfect', target: 1 },
  { id: 'palloncini', name: 'Palloncini', how: '30 giornate giocate insieme', stat: 'together', target: 30 },
  { id: 'coriandoli', name: 'Coriandoli', how: 'Finite la prima stagione', stat: 'seasons', target: 1 },
  { id: 'oro', name: 'Insegna d’oro', how: '300 partite nel bancone', stat: 'plays', target: 300 },
] as const satisfies readonly Decoration[]

export type DecorationId = (typeof DECORATIONS)[number]['id']
export const DECORATION_IDS = DECORATIONS.map((d) => d.id) as [DecorationId, ...DecorationId[]]

export const isDecorationId = (value: unknown): value is DecorationId =>
  DECORATION_IDS.includes(value as DecorationId)

/** Quanto manca: il valore raggiunto (fermo al traguardo) e se è sbloccato. */
export function progressOf<S extends Record<string, number>>(stats: S, goal: { stat: keyof S; target: number }) {
  const value = Math.min(stats[goal.stat], goal.target)
  return { value, target: goal.target, done: value >= goal.target }
}
