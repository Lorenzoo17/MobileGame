/*
 * I giochi senza fine (Luci nella notte, Torre di peluche, Sotto il cilindro): un livello dopo l'altro,
 * sempre più difficili, finché non si sbaglia. Al primo errore la partita finisce.
 * Senza un massimo, la precisione la dà una curva a soglie, una per gioco, da ritoccare quando serve.
 */

/** Quanti livelli si preparano per la sfida del giorno: molti più di quanti se ne riescano a superare. */
export const ENDLESS_LEVELS = 30

/**
 * Una lista di livelli che nascono solo quando si guardano, poi restano quelli. Serve nelle prove, dove i livelli li
 * inventa il telefono: farli tutti prima di cominciare lo terrebbe fermo per qualche secondo.
 */
export function onDemand<T>(count: number, make: (level: number) => T): T[] {
  const list = Array<T>(count)
  for (let i = 0; i < count; i++)
    Object.defineProperty(list, i, {
      configurable: true,
      enumerable: true,
      get: () => {
        const value = make(i)
        Object.defineProperty(list, i, { configurable: true, enumerable: true, writable: true, value })
        return value
      },
    })
  return list
}

/**
 * Una curva di precisione: soglie [punteggio, precisione] con il punteggio in ordine crescente.
 * Fra due soglie si va in linea retta; sotto la prima vale la prima, dall'ultima in su vale l'ultima.
 * La precisione 100 va messa solo sull'ultima soglia: è la "partita perfetta" (medaglie, traguardi).
 */
export type AccuracyCurve = readonly (readonly [score: number, accuracy: number])[]

/** La precisione di un punteggio lungo la curva, intera; 100 solo arrivando all'ultima soglia. */
export function curveAccuracy(curve: AccuracyCurve, score: number): number {
  const last = curve.at(-1)
  if (!last || !Number.isFinite(score)) return 0
  if (score >= last[0]) return last[1]
  let value = curve[0]![1]
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1]!
    const [x1, y1] = curve[i]!
    if (score < x1) {
      value = score <= x0 ? y0 : y0 + ((y1 - y0) * (score - x0)) / (x1 - x0)
      break
    }
  }
  // Prima dell'ultima soglia non si arriva mai a 100 per un arrotondamento.
  return Math.min(last[1] === 100 ? 99 : last[1], Math.floor(value))
}

/** I livelli dopo i primi tre seguono la stessa curva: ogni passo un po' più stretto, fino a un limite. */
export const shrink = (value: number, factor: number, steps: number, floor: number) => Math.max(floor, value * factor ** steps)
