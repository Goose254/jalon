/**
 * Parts en pour cent entières dont la somme fait exactement 100 (au plus fort reste) ; toutes nulles quand il n'y a
 * rien. Une valeur non nulle peut s'arrondir à 0 : la légende écrit toujours le nombre à côté.
 */
export const roundedShares = (values: readonly number[]): number[] => {
  const total: number = values.reduce((sum: number, value: number): number => sum + value, 0)
  if (total <= 0) {
    return values.map((): number => 0)
  }
  const exact: number[] = values.map((value: number): number => (value / total) * 100)
  const shares: number[] = exact.map((value: number): number => Math.floor(value))
  const missing: number =
    100 - shares.reduce((sum: number, value: number): number => sum + value, 0)
  const order: number[] = exact
    .map((_: number, index: number): number => index)
    .sort(
      (a: number, b: number): number => exact[b]! - shares[b]! - (exact[a]! - shares[a]!) || a - b,
    )
  for (const index of order.slice(0, missing)) {
    shares[index] = shares[index]! + 1
  }

  return shares
}

/** Longueur d'une barre en pour cent de la plus grande ; une valeur non nulle reste visible. */
export const barPercent = (value: number, max: number): number =>
  value <= 0 || max <= 0 ? 0 : Math.max(4, Math.min(100, Math.round((value / max) * 100)))
