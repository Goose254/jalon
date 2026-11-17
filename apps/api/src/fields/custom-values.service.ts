// -- Imports bibliothèques --
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { planCustom } from './custom-values.js'
import { parseFilters } from './field-filter.js'
import type { CustomFilter } from './field-filter.js'
import { FieldRepo } from './field.repo.js'
import type { CustomChangeRow, StoredCustom } from './fields.types.js'
import { conflictWith } from '../authz/conflict.js'

/** Ce qu'une écriture de ticket range : les valeurs complètes du ticket et une ligne d'historique par champ changé. */
export type CustomWrite = { stored: StoredCustom; rows: CustomChangeRow[] }

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/** Valeurs des champs personnalisés d'un ticket : validation contre les définitions du projet, fusion et filtres de liste. */
@Injectable()
export class CustomValuesService {
  constructor(private readonly fields: FieldRepo) {}

  /** Valeurs d'un ticket qui naît : tout champ obligatoire de son type doit en avoir une. */
  async forCreate(
    projectId: string,
    typeId: string,
    input: Record<string, unknown> | undefined,
  ): Promise<CustomWrite> {
    const plan = planCustom({
      fields: await this.fields.list(projectId),
      stored: {},
      input: input ?? {},
      typeId,
      creating: true,
      typeChanged: false,
    })
    if (plan.kind !== 'ok') {
      throw invalid()
    }

    return plan
  }

  /**
   * Fusionne `input` aux valeurs du ticket ; `null` quand il n'y a rien à vérifier (ni valeur reçue ni changement de
   * type). Au changement de type, les champs obligatoires du nouveau type doivent avoir une valeur, sinon 409.
   */
  async forUpdate(
    projectId: string,
    issueId: string,
    typeId: string,
    typeChanged: boolean,
    input: Record<string, unknown> | undefined,
  ): Promise<CustomWrite | null> {
    if (!typeChanged && (input === undefined || Object.keys(input).length === 0)) {
      return null
    }
    const plan = planCustom({
      fields: await this.fields.list(projectId),
      stored: await this.fields.storedValues(projectId, issueId),
      input: input ?? {},
      typeId,
      creating: false,
      typeChanged,
    })
    if (plan.kind === 'missing') {
      throw conflictWith('required_field_missing', { fields: plan.keys })
    }
    if (plan.kind === 'invalid') {
      throw invalid()
    }

    return plan
  }

  /** Les filtres `cf.<clé>` d'une requête de liste ; une clé inconnue ou une valeur invalide est une requête invalide. */
  async filters(projectId: string, query: Record<string, unknown>): Promise<CustomFilter[]> {
    if (!Object.keys(query).some((name) => name.startsWith('cf.'))) {
      return []
    }
    const filters = parseFilters(query, await this.fields.list(projectId))
    if (filters === null) {
      throw invalid()
    }

    return filters
  }
}
