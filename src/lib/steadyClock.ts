/**
 * L'orologio dei fotogrammi, senza tremolii. Il telefono mostra le immagini a intervalli regolari, ma avvisa la pagina un
 * po' prima o un po' dopo: a seguire quell'ora così com'è, le cose che corrono avanzano a strappi. Qui ogni fotogramma
 * dura quanto durano gli altri (o il doppio, il triplo, se qualcuno è andato perso) e l'ora vera si riprende piano.
 */
export function steadyClock() {
  const gaps: number[] = []
  let last: number | null = null
  let shown = 0
  return (stamp: number) => {
    const gap = last === null ? 0 : stamp - last
    last = stamp
    if (gap <= 0) return (shown = Math.max(shown, stamp))
    gaps.push(gap)
    if (gaps.length > 30) gaps.shift()
    const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1]!
    const beatsIn = (ms: number) => Math.max(1, Math.round(ms / usual))
    // Quanto dura davvero un fotogramma, contando anche quelli persi.
    const beat = gaps.reduce((a, b) => a + b, 0) / gaps.reduce((n, ms) => n + beatsIn(ms), 0)
    shown += beatsIn(gap) * beat
    shown += (stamp - shown) * 0.1
    return shown
  }
}
