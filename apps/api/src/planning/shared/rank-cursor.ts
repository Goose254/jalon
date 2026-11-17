/** Position dans une liste triée par rang : la clé et le numéro du dernier ticket servi. */
export type RankCursor = { rank: string; number: number }

export const encodeRankCursor = (cursor: RankCursor): string =>
  Buffer.from(JSON.stringify({ r: cursor.rank, n: cursor.number })).toString('base64url')

/** Lit un curseur de `encodeRankCursor` ; `null` pour toute autre valeur. */
export const decodeRankCursor = (value: string): RankCursor | null => {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const { r, n } = parsed as Record<string, unknown>

    return typeof r === 'string' &&
      r.length > 0 &&
      r.length <= 200 &&
      typeof n === 'number' &&
      Number.isInteger(n) &&
      n > 0
      ? { rank: r, number: n }
      : null
  } catch {
    return null
  }
}
