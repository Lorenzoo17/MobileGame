import type { GroupColor } from '../../../shared/avatar.ts'

/*
 * I colori delle linee: chi guarda ha la tinta del gruppo, gli altri i colori qui sotto in ordine di arrivo.
 * Scelti con il controllo per i daltonici: i primi sono i più lontani dalla tinta e fra loro. Quando si è in tanti
 * aiuta anche il tratteggio, diverso per ognuno.
 */
const OTHERS: Record<GroupColor, readonly string[]> = {
  viola: ['#4d8a00', '#0090b8', '#d6508f', '#8a5a2b', '#6a4ce2', '#d9591c', '#00926f'],
  petrolio: ['#6a4ce2', '#b07800', '#0090b8', '#8a5a2b', '#a23fbf', '#d6508f', '#00926f'],
  cobalto: ['#d9591c', '#00926f', '#0090b8', '#8a5a2b', '#4d8a00', '#d6508f', '#a23fbf'],
  lampone: ['#257de0', '#b07800', '#8a5a2b', '#0090b8', '#a23fbf', '#d6508f', '#6a4ce2'],
  bosco: ['#6a4ce2', '#d6508f', '#0090b8', '#c93636', '#b07800', '#a23fbf', '#00926f'],
  terracotta: ['#257de0', '#00926f', '#b07800', '#0090b8', '#a23fbf', '#d6508f', '#6a4ce2'],
}

const DASHES = ['8 5', '2 5', '12 4 2 4', '5 4', '14 5', '2 4 2 8', '10 3 4 3']

export type LineStyle = { color: string; dash?: string }

/** Il tratto di ognuno. Segue la persona, non il posto in classifica: selezionando qualcuno i colori non cambiano. */
export function lineStyles(ids: readonly string[], myId: string, group: GroupColor): Map<string, LineStyle> {
  const others = ids.filter((id) => id !== myId)
  return new Map([
    [myId, { color: 'var(--tint)' }],
    ...others.map((id, i): [string, LineStyle] => [id, { color: OTHERS[group][i % 7]!, dash: DASHES[i % 7] }]),
  ])
}
