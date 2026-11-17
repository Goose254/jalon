// -- Imports bibliothèques --
import { isPermissionKey, isValidInScope, type PermissionKey, type RoleScope } from '@jalon/shared'
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import type { Snapshot } from './authz.types.js'
import { announceRevocation } from '../valkey/revocation.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const VERSION_KEY = 'jalon:authz:version'
const SNAPSHOT_PREFIX = 'jalon:authz:snapshot:'

/** Filet de sécurité : un jeu de clés oublié par une invalidation manquée ne survit pas plus longtemps. */
const SNAPSHOT_TTL_SECONDS = 600

const entrySchema = z.object({
  version: z.string(),
  instanceRoles: z.array(z.string()),
  instance: z.array(z.string()),
  projects: z.record(z.string(), z.array(z.string())),
  spaces: z.record(z.string(), z.array(z.string())),
})

const snapshotKey = (userId: string): string => `${SNAPSHOT_PREFIX}${userId}`

/** Clés du catalogue valides pour la portée : une entrée de cache est revalidée comme une ligne de base. */
const onlyKeys = (values: readonly string[], scope: RoleScope): PermissionKey[] =>
  values.filter(
    (value): value is PermissionKey => isPermissionKey(value) && isValidInScope(value, scope),
  )

/** Une lecture : la version courante, et le jeu de clés s'il a été écrit sous cette version. */
export type CacheRead = { version: string; snapshot: Snapshot | null }

/**
 * Jeux de clés par compte dans Valkey. Une version globale, relevée à chaque écriture qui peut changer un
 * droit, fait partie de la validité de chaque entrée : relever la version invalide tout d'un coup. La version
 * est lue avant la base, si bien qu'un jeu construit pendant un relèvement est écrit sous l'ancienne version
 * et n'est jamais relu.
 */
@Injectable()
export class SnapshotCache {
  constructor(private readonly valkey: ValkeyService) {}

  async read(userId: string): Promise<CacheRead> {
    const [version = null, raw = null] = await this.valkey.client.mget(
      VERSION_KEY,
      snapshotKey(userId),
    )
    if (version === null) {
      return { version: await this.initVersion(), snapshot: null }
    }

    return { version, snapshot: decode(raw, version) }
  }

  async write(userId: string, version: string, snapshot: Snapshot): Promise<void> {
    const entry = {
      version,
      instanceRoles: [...snapshot.instanceRoles],
      instance: [...snapshot.instance],
      projects: Object.fromEntries([...snapshot.projects].map(([id, keys]) => [id, [...keys]])),
      spaces: Object.fromEntries([...snapshot.spaces].map(([id, keys]) => [id, [...keys]])),
    }
    await this.valkey.client.set(
      snapshotKey(userId),
      JSON.stringify(entry),
      'EX',
      SNAPSHOT_TTL_SECONDS,
    )
  }

  /** Relève la version : tous les jeux écrits jusqu'ici cessent de valoir. Les connexions ouvertes sont réévaluées. */
  async bump(): Promise<void> {
    await this.valkey.client.incr(VERSION_KEY)
    await announceRevocation(this.valkey)
  }

  /** Supprime le jeu d'un compte. */
  async forget(userId: string): Promise<void> {
    await this.valkey.client.del(snapshotKey(userId))
  }

  /** Crée la version à partir de l'horloge : une base Valkey vidée ne reprend jamais un numéro déjà servi. */
  private async initVersion(): Promise<string> {
    await this.valkey.client.set(VERSION_KEY, String(Date.now()), 'NX')

    return (await this.valkey.client.get(VERSION_KEY)) ?? ''
  }
}

/** Entrée valable sous la version courante, ou `null` : absente, périmée ou illisible. Les clés sont revalidées. */
const decode = (raw: string | null, version: string): Snapshot | null => {
  if (raw === null) {
    return null
  }
  try {
    const entry = entrySchema.parse(JSON.parse(raw))
    if (entry.version !== version) {
      return null
    }

    return {
      instanceRoles: new Set(entry.instanceRoles),
      instance: new Set(onlyKeys(entry.instance, 'instance')),
      projects: new Map(
        Object.entries(entry.projects).map(([id, keys]) => [
          id,
          new Set(onlyKeys(keys, 'project')),
        ]),
      ),
      spaces: new Map(
        Object.entries(entry.spaces).map(([id, keys]) => [id, new Set(onlyKeys(keys, 'space'))]),
      ),
    }
  } catch {
    return null
  }
}
