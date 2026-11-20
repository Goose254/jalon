// -- Imports bibliothèques --
import type { InstanceInfo } from '@jalon/shared'

// -- Imports internes --
import { parseInstance } from '@/schemas/instance/instance.schemas'
import { apiClient } from '@/services/api/client'
import { OWN_401 } from '@/services/auth/request.constants'

/** Clé de cache de l'instance. */
export const INSTANCE_QUERY_KEY: readonly string[] = ['instance']

/** Lit l'état public de l'instance : installée ou non, son nom, son fuseau et son format de date. */
export const fetchInstance = async (): Promise<InstanceInfo> =>
  parseInstance(await apiClient.get<unknown>('/instance', OWN_401))
