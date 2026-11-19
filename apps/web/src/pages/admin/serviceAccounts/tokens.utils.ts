// -- Imports internes --
import type { ApiToken } from '@/types/integrations/serviceAccounts.types'

/** Valeur masquée d'un jeton : son préfixe, des puces, puis ses quatre derniers caractères. */
export const maskedToken = (token: ApiToken): string =>
  `${token.prefix}\u2022\u2022\u2022\u2022${token.lastFour}`
