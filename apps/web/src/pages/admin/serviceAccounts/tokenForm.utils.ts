// -- Imports bibliothèques --
import { PERMISSION_KEYS, isPermissionKey, isValidInScope, type PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type {
  ExpiryChoice,
  NarrowingDraft,
} from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import type { AdminRole, PermissionArea, PermissionEntry } from '@/types/admin/authz.types'
import type {
  GrantScope,
  GrantTarget,
  ServiceAccountGrant,
  TokenNarrowing,
} from '@/types/integrations/serviceAccounts.types'

const DAY_MS: number = 24 * 60 * 60 * 1000

/** Plus longue durée d'un jeton, en jours depuis aujourd'hui, pour une date choisie à la main. */
export const CUSTOM_MAX_DAYS: number = 364

/** Durées proposées d'emblée, en jours. */
export const EXPIRY_PRESETS: readonly ExpiryChoice[] = ['30', '90', '180', '365']

/** Brouillon d'une restriction vide : aucun filtre. */
export const EMPTY_NARROWING: NarrowingDraft = {
  limitPermissions: false,
  permissions: new Set<PermissionKey>(),
  limitTargets: false,
  projects: new Set<string>(),
  spaces: new Set<string>(),
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** Date locale au format des champs de date, `AAAA-MM-JJ`. */
export const dateInputValue = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** Bornes de la date libre : demain au plus tôt, un an moins un jour au plus tard. */
export const customBounds = (now: Date = new Date()): { min: string; max: string } => ({
  min: dateInputValue(new Date(now.getTime() + DAY_MS)),
  max: dateInputValue(new Date(now.getTime() + CUSTOM_MAX_DAYS * DAY_MS)),
})

/** Échéance en ISO d'après le choix de durée ; nulle quand la date libre manque ou sort des bornes. */
export const expiryIso = (
  choice: ExpiryChoice,
  customDate: string,
  now: Date = new Date(),
): string | null => {
  if (choice !== 'custom') {
    return new Date(now.getTime() + Number(choice) * DAY_MS).toISOString()
  }
  const { min, max } = customBounds(now)
  if (customDate < min || customDate > max) {
    return null
  }
  const [year = 0, month = 1, day = 1] = customDate.split('-').map(Number)

  return new Date(year, month - 1, day, 23, 59, 59).toISOString()
}

/** Clés de projet et d'espace du catalogue, par domaine ; limitées aux clés données quand elles sont connues. */
export const tokenAreas = (held: ReadonlySet<PermissionKey> | null): PermissionArea[] => {
  const areas: Map<string, PermissionArea> = new Map<string, PermissionArea>()
  for (const key of PERMISSION_KEYS) {
    if (!isValidInScope(key, 'project') && !isValidInScope(key, 'space')) {
      continue
    }
    if (held !== null && !held.has(key)) {
      continue
    }
    const name: string = key.slice(0, key.indexOf('.'))
    const area: PermissionArea = areas.get(name) ?? { area: name, keys: [] }
    const entry: PermissionEntry = {
      key,
      scopes: ['project', 'space'].filter((scope: string): boolean =>
        isValidInScope(key, scope as 'project' | 'space'),
      ),
    }
    area.keys.push(entry)
    areas.set(name, area)
  }

  return [...areas.values()]
}

/** Restriction envoyée au serveur : seules les listes activées et non vides y figurent. */
export const narrowingBody = (draft: NarrowingDraft): TokenNarrowing => ({
  ...(draft.limitPermissions && draft.permissions.size > 0
    ? { permissions: [...draft.permissions] }
    : {}),
  ...(draft.limitTargets && draft.projects.size > 0 ? { projects: [...draft.projects] } : {}),
  ...(draft.limitTargets && draft.spaces.size > 0 ? { spaces: [...draft.spaces] } : {}),
})

/** Projets ou espaces distincts nommés par les accords du compte. */
export const targetsOf = (
  grants: readonly ServiceAccountGrant[],
  kind: GrantScope,
): GrantTarget[] => {
  const found: Map<string, GrantTarget> = new Map<string, GrantTarget>()
  for (const grant of grants) {
    const target: GrantTarget | null = kind === 'project' ? grant.project : grant.space
    if (target !== null) {
      found.set(target.id, target)
    }
  }

  return [...found.values()]
}

/** Clés que les rôles des accords donnent au compte, d'après la liste des rôles ; nul quand les rôles sont inconnus. */
export const heldKeysOf = (
  grants: readonly ServiceAccountGrant[],
  roles: readonly AdminRole[] | undefined,
): ReadonlySet<PermissionKey> | null => {
  if (roles === undefined) {
    return null
  }
  const held: Set<PermissionKey> = new Set<PermissionKey>()
  for (const grant of grants) {
    const role: AdminRole | undefined = roles.find(
      (candidate: AdminRole): boolean => candidate.id === grant.role.id,
    )
    role?.keys.filter(isPermissionKey).forEach((key: PermissionKey): void => void held.add(key))
  }

  return held
}
