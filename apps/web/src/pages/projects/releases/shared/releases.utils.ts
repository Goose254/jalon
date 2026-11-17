/** Part terminée en pour cent, arrondie ; zéro quand il n'y a rien à faire. */
export const percentOf = (done: number, total: number): number =>
  total <= 0 ? 0 : Math.min(100, Math.round((done / total) * 100))
