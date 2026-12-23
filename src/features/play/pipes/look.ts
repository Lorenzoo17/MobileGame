export const INK = '#1d1445'
/** I gusti delle granite: uno per livello, a rotazione. */
/** `deep` è il bordo in ombra, `light` le bollicine e la neve della granita. */
export const SYRUPS = [
  { name: 'fragola', color: '#ff5a72', deep: '#d93a57', light: '#ffb3c0' },
  { name: 'menta', color: '#3ecb86', deep: '#22a066', light: '#b4f0d1' },
  { name: 'arancia', color: '#ff9a2e', deep: '#dd7512', light: '#ffd9a8' },
  { name: 'uva', color: '#c23fe0', deep: '#9423b4', light: '#f3c4ff' },
  { name: 'limone', color: '#ffdf3a', deep: '#e0b51c', light: '#fff5b8' },
] as const
export const syrupOf = (n: number) => SYRUPS[n % SYRUPS.length]!
