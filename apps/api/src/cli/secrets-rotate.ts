// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import { UsageError } from './import-jira-args.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { SecretsRotationService } from '../secrets/secrets-rotation.service.js'
import type { PlaceReport } from '../secrets/secrets-rotation.service.js'

export const ROTATE_USAGE = 'Usage : cli secrets:rotate [--check] [--summary]'

export type RotateInvocation = { check: boolean; summary: boolean }

export const parseRotateArgs = (args: readonly string[]): RotateInvocation => {
  for (const arg of args) {
    if (arg !== '--check' && arg !== '--summary') {
      throw new UsageError(`Option inconnue : ${arg}`)
    }
  }

  return { check: args.includes('--check'), summary: args.includes('--summary') }
}

const line = (place: PlaceReport, verb: string): string =>
  `${place.id} : ${place.scanned} valeur(s), ${place.current} avec la clé actuelle, ${place.resealed} ${verb}, ${place.unreadable} illisible(s).`

/**
 * Rechiffre toutes les valeurs chiffrées avec `APP_ENCRYPTION_KEY` ; avec `--check`, compte sans rien écrire ;
 * avec `--summary`, n'affiche que "<ouvertes> <avec l'ancienne clé> <illisibles>" (lu par `jalon doctor`).
 * Renvoie 1 tant qu'une valeur ne s'ouvre pas avec la clé actuelle seule.
 */
export const secretsRotate = async (
  app: INestApplicationContext,
  invocation: RotateInvocation,
  print: (line: string) => void,
): Promise<number> => {
  const rotation = app.get(SecretsRotationService)
  const hasPrevious = app.get(SecretBoxService).hasPreviousKey()
  if (invocation.summary) {
    const places = await rotation.inspect()
    const sum = (key: 'current' | 'resealed' | 'unreadable'): number =>
      places.reduce((total, place) => total + place[key], 0)
    print(`${sum('current') + sum('resealed')} ${sum('resealed')} ${sum('unreadable')}`)

    return 0
  }
  if (invocation.check) {
    const places = await rotation.inspect()
    for (const place of places) {
      print(line(place, "avec l'ancienne clé"))
    }

    return places.some((place) => place.resealed > 0 || place.unreadable > 0) ? 1 : 0
  }

  const { places, remaining } = await rotation.rotate()
  for (const place of places) {
    print(line(place, 'réécrite(s)'))
  }
  if (remaining.previous === 0 && remaining.unreadable === 0) {
    print(
      hasPrevious
        ? "Terminé : tout s'ouvre avec la clé actuelle seule. Retirez APP_ENCRYPTION_KEY_PREVIOUS."
        : "Terminé : tout s'ouvre avec la clé actuelle.",
    )

    return 0
  }
  print(
    `Inachevé : ${remaining.unreadable} valeur(s) illisible(s) avec les clés configurées, ${remaining.previous} encore avec l'ancienne clé.`,
  )
  print(
    hasPrevious
      ? "Vérifiez APP_ENCRYPTION_KEY_PREVIOUS (la clé d'avant le changement) ; rien n'a été détruit."
      : "Aucune ancienne clé configurée (APP_ENCRYPTION_KEY_PREVIOUS) ; rien n'a été détruit.",
  )

  return 1
}
