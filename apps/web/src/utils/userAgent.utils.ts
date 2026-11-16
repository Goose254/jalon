// -- Imports internes --
import type { DeviceDescription } from '@/types/shared/device.types'

/** Navigateurs reconnus, du plus spécifique au plus général : plusieurs se déclarent « Chrome » ou « Safari ». */
const BROWSERS: readonly [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|Chromium\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]

/** Systèmes reconnus ; l'iPhone et l'iPad se disent aussi « Mac OS X ». */
const SYSTEMS: readonly [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Ubuntu/, 'Ubuntu'],
  [/Linux/, 'Linux'],
]

const firstMatch = (userAgent: string, table: readonly [RegExp, string][]): string | null =>
  table.find(([pattern]: [RegExp, string]): boolean => pattern.test(userAgent))?.[1] ?? null

/** Navigateur et système d'une chaîne d'agent utilisateur ; null pour ce qui n'est pas reconnu. */
export const describeUserAgent = (userAgent: string | null): DeviceDescription => ({
  browser: userAgent === null ? null : firstMatch(userAgent, BROWSERS),
  system: userAgent === null ? null : firstMatch(userAgent, SYSTEMS),
})
