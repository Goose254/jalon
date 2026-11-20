// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import { UsageError } from './import-jira-args.js'
import { MaintenanceRunner } from '../maintenance/maintenance-runner.service.js'
import type { JobResult } from '../maintenance/maintenance.types.js'

export const MAINTENANCE_USAGE = 'Usage : cli maintenance:run [tâche]'

export const parseMaintenanceArgs = (args: readonly string[]): { job: string | null } => {
  if (args.length > 1) {
    throw new UsageError('Une seule tâche à la fois.')
  }

  return { job: args[0] ?? null }
}

const describe = (result: JobResult): string => {
  switch (result.status) {
    case 'ok':
      return `${result.name} : terminée, ${result.count} élément(s) supprimé(s).`
    case 'failed':
      return `${result.name} : échec (${result.code}), réessayée au prochain passage.`
    case 'locked':
      return `${result.name} : déjà en cours dans un autre processus.`
    case 'not_due':
      return `${result.name} : pas encore échue.`
  }
}

/** Lance une tâche de maintenance, ou toutes, tout de suite. Renvoie 1 quand une tâche échoue. */
export const maintenanceRun = async (
  app: INestApplicationContext,
  invocation: { job: string | null },
  print: (line: string) => void,
): Promise<number> => {
  const runner = app.get(MaintenanceRunner)
  const names = invocation.job === null ? runner.jobNames : [invocation.job]
  if (invocation.job !== null && !runner.jobNames.includes(invocation.job)) {
    print(`Tâche inconnue : ${invocation.job}. Tâches : ${runner.jobNames.join(', ')}.`)

    return 2
  }
  let failed = false
  for (const name of names) {
    const result = await runner.runJob(name)
    print(describe(result))
    failed ||= result.status === 'failed'
  }

  return failed ? 1 : 0
}
