/** Les identifiants dans leur nouvel ordre quand `id` prend la place `position` (la fin quand elle est absente ou trop grande). */
export const withPlace = (
  ids: readonly string[],
  id: string,
  position: number | undefined,
): string[] => {
  const ordered = ids.filter((candidate) => candidate !== id)
  const at = Math.min(position ?? ordered.length, ordered.length)
  ordered.splice(at, 0, id)

  return ordered
}

export const hasCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code
