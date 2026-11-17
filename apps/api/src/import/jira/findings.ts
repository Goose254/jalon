/** Compteur de constats de l'import : un libellé, combien de fois. Le rapport les liste ; aucun contenu n'y entre. */
export class Findings {
  private readonly counts = new Map<string, number>()

  add(label: string, by = 1): void {
    this.counts.set(label, (this.counts.get(label) ?? 0) + by)
  }

  merge(other: ReadonlyMap<string, number>): void {
    for (const [label, by] of other) {
      this.add(label, by)
    }
  }

  entries(): [string, number][] {
    return [...this.counts.entries()].sort(([a], [b]) => a.localeCompare(b))
  }

  get map(): ReadonlyMap<string, number> {
    return this.counts
  }
}
