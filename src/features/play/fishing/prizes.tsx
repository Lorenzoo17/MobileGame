import type { Prize } from '../../../../shared/fishing.ts'
import { Model } from '../scene/models.tsx'

/*
 * I premi della vasca (tools/models/fishing.py). Guardano verso +x, con il centro nell'origine e l'acqua a y = 0.
 * Stanno tutti dentro il loro raggio (PRIZE_INFO): quello che si vede è quello che il magnete prende.
 */

/** La papera e il magnete stanno in un file a parte: li mostra anche la pagina Oggi, che così scarica poco. */
export const PrizeModel = ({ kind }: { kind: Prize }) => <Model pack={kind === 'papera' ? 'duck' : 'fishing'} name={kind} />

/** Quanto è alto ogni premio: le punte del magnete lo tengono dalla cima, senza entrarci. */
export const TOPS: Record<Prize, number> = { corona: 0.42, stella: 0.24, pesce: 0.42, papera: 0.6, stivale: 0.31, lattina: 0.6 }

/** Il magnete a ferro di cavallo, con le punte in basso all'altezza y = 0. */
export const Magnet = () => <Model pack="duck" name="magnet" />
