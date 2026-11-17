/** La date sans heure vers `AAAA-MM-JJ`. */
export const fromDay = (value: Date | null): string | null =>
  value === null ? null : value.toISOString().slice(0, 10)

/** Aujourd'hui, en date sans heure UTC. */
export const today = (now: Date = new Date()): string => now.toISOString().slice(0, 10)
