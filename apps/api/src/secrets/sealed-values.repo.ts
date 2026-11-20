// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { SealedPlace } from '../crypto/sealed-place.js'
import { PrismaService } from '../database/prisma.service.js'

export type BatchTally = { scanned: number; current: number; resealed: number; unreadable: number }

export type BatchOutcome = { lastId: string | null; tally: BatchTally }

/** Rend la valeur à écrire, ou `null` quand la ligne reste telle quelle (déjà à jour, ou illisible). */
export type Rekey = (sealed: string) => { state: 'current' | 'unreadable' } | { sealed: string }

const IDENTIFIER = /^[a-z][a-z0-9_]*$/

/** Les noms viennent du registre, jamais d'une requête ; ils sont tout de même contrôlés avant d'entrer dans le SQL. */
const quote = (name: string): string => {
  if (!IDENTIFIER.test(name)) {
    throw new Error(`Identifiant SQL refusé : ${name}`)
  }

  return `"${name}"`
}

type Row = { id: string; value: string }

/** Relecture et réécriture des colonnes chiffrées, un lot par transaction. */
@Injectable()
export class SealedValuesRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Traite au plus `limit` lignes après `after`, dans une transaction qui les verrouille ; `write` à faux ne fait que
   * compter.
   */
  rekeyBatch(
    place: SealedPlace,
    after: string | null,
    limit: number,
    rekey: Rekey,
    write: boolean,
  ): Promise<BatchOutcome> {
    const table = quote(place.table)
    const column = quote(place.column)
    const id = quote(place.idColumn)

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Row[]>(
        `SELECT ${id}::text AS id, ${column} AS value FROM ${table}
         WHERE ${column} IS NOT NULL AND ($1::uuid IS NULL OR ${id} > $1::uuid)
         ORDER BY ${id} LIMIT ${Math.trunc(limit)} FOR UPDATE`,
        after,
      )
      const tally: BatchTally = { scanned: rows.length, current: 0, resealed: 0, unreadable: 0 }
      for (const row of rows) {
        const result = rekey(row.value)
        if ('state' in result) {
          tally[result.state === 'current' ? 'current' : 'unreadable'] += 1
          continue
        }
        tally.resealed += 1
        if (write) {
          await tx.$executeRawUnsafe(
            `UPDATE ${table} SET ${column} = $1 WHERE ${id} = $2::uuid AND ${column} = $3`,
            result.sealed,
            row.id,
            row.value,
          )
        }
      }

      return { lastId: rows.at(-1)?.id ?? null, tally }
    })
  }
}
