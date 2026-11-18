// -- Imports internes --
import type { ApiToken } from '@/types/integrations/serviceAccounts.types'

/**
 * Jeton dont l'échéance compte le plus : le plus proche parmi les actifs ; sans jeton actif, le dernier jeton
 * expiré non révoqué ; sinon aucun.
 */
export const soonestExpiry = (tokens: readonly ApiToken[]): ApiToken | null => {
  const byDate = (left: ApiToken, right: ApiToken): number =>
    left.expiresAt.localeCompare(right.expiresAt)
  const active: ApiToken[] = tokens.filter((token: ApiToken): boolean => token.state === 'active')
  if (active.length > 0) {
    return [...active].sort(byDate)[0] ?? null
  }
  const expired: ApiToken[] = tokens.filter((token: ApiToken): boolean => token.state === 'expired')

  return [...expired].sort(byDate).at(-1) ?? null
}

/** Dernière utilisation d'un jeton du compte, la plus récente ; nulle quand aucun n'a servi. */
export const lastUse = (tokens: readonly ApiToken[]): string | null =>
  tokens.reduce<string | null>(
    (latest: string | null, token: ApiToken): string | null =>
      token.lastUsedAt !== null && (latest === null || token.lastUsedAt > latest)
        ? token.lastUsedAt
        : latest,
    null,
  )

/** Valeur masquée d'un jeton : son préfixe, des puces, puis ses quatre derniers caractères. */
export const maskedToken = (token: ApiToken): string =>
  `${token.prefix}\u2022\u2022\u2022\u2022${token.lastFour}`
