// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SealedValuesRepo } from './sealed-values.repo.js'
import type { BatchTally, Rekey } from './sealed-values.repo.js'
import { SEALED_PLACES } from '../crypto/sealed-registry.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'

/** Lignes relues et réécrites par transaction. */
const BATCH_SIZE = 200

/** Bilan d'un emplacement : `resealed` compte les lignes réécrites, ou à réécrire pour un simple contrôle. */
export type PlaceReport = BatchTally & { id: string }

export type RotationReport = {
  places: PlaceReport[]
  /** Une fois la rotation faite, ce qui ne s'ouvre pas encore avec la clé actuelle seule. */
  remaining: { previous: number; unreadable: number }
}

const emptyTally = (): BatchTally => ({ scanned: 0, current: 0, resealed: 0, unreadable: 0 })

/** Rechiffrement de toutes les valeurs chiffrées avec la clé actuelle ; reprise sûre après une interruption. */
@Injectable()
export class SecretsRotationService {
  constructor(
    private readonly box: SecretBoxService,
    private readonly values: SealedValuesRepo,
  ) {}

  /** Compte, par emplacement, ce qui s'ouvre avec la clé actuelle, avec l'ancienne ou avec aucune. */
  async inspect(): Promise<PlaceReport[]> {
    return this.sweep(false)
  }

  /**
   * Réécrit chaque valeur lisible avec l'ancienne clé, un lot par transaction, puis relit tout : le résultat dit ce
   * qui ne s'ouvre pas avec la clé actuelle seule. Une valeur illisible n'est jamais modifiée.
   */
  async rotate(): Promise<RotationReport> {
    const places = await this.sweep(true)
    const after = await this.sweep(false)
    const remaining = { previous: 0, unreadable: 0 }
    for (const place of after) {
      remaining.previous += place.resealed
      remaining.unreadable += place.unreadable
    }

    return { places, remaining }
  }

  private async sweep(write: boolean): Promise<PlaceReport[]> {
    const reports: PlaceReport[] = []
    for (const place of SEALED_PLACES) {
      const total = emptyTally()
      let after: string | null = null
      for (;;) {
        const outcome = await this.values.rekeyBatch(place, after, BATCH_SIZE, this.rekey, write)
        for (const key of Object.keys(total) as (keyof BatchTally)[]) {
          total[key] += outcome.tally[key]
        }
        if (outcome.lastId === null || outcome.tally.scanned < BATCH_SIZE) {
          break
        }
        after = outcome.lastId
      }
      reports.push({ id: place.id, ...total })
    }

    return reports
  }

  private readonly rekey: Rekey = (sealed) => {
    const state = this.box.stateOf(sealed)

    return state === 'previous' ? { sealed: this.box.seal(this.box.open(sealed)) } : { state }
  }
}
