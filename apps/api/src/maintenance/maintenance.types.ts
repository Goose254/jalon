/** Une tâche de maintenance : une purge par lots, qui rend le nombre d'éléments supprimés. */
export type MaintenanceJob = {
  name: string
  /** Période voulue entre deux passages réussis. */
  everyMs: number
  run: (now: Date) => Promise<number>
}

export type JobResult =
  | { name: string; status: 'ok'; count: number }
  | { name: string; status: 'failed'; code: string }
  | { name: string; status: 'locked' }
  | { name: string; status: 'not_due' }
