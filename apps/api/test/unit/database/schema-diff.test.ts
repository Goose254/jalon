import { describe, expect, it } from 'vitest'

import { compareMigrations, describeSchemaDiff } from '../../../src/database/schema-diff.js'

const A = '20261116100000_accounts_core'
const B = '20261116120000_access_request_username'
const C = '20261201090000_ticket_labels'

describe('compareMigrations', () => {
  it("ne trouve aucun écart quand la base et l'image portent les mêmes migrations", () => {
    expect(compareMigrations([B, A], [A, B])).toEqual({ ahead: [], behind: [] })
  })

  it('nomme les migrations qui manquent à la base', () => {
    expect(compareMigrations([A], [A, B, C])).toEqual({ ahead: [], behind: [B, C] })
  })

  it("nomme les migrations que l'image ne connaît pas", () => {
    expect(compareMigrations([A, B, C], [A, B])).toEqual({ ahead: [C], behind: [] })
  })
})

describe('describeSchemaDiff', () => {
  it('ne dit rien quand tout correspond', () => {
    expect(describeSchemaDiff({ ahead: [], behind: [] })).toBeNull()
  })

  it("désigne une base plus récente que l'image", () => {
    expect(describeSchemaDiff({ ahead: [C], behind: [] })).toContain(`ne connaît pas (${C})`)
  })

  it("désigne une base en retard sur l'image", () => {
    expect(describeSchemaDiff({ ahead: [], behind: [B] })).toContain(
      `manque à la base des migrations`,
    )
  })
})
