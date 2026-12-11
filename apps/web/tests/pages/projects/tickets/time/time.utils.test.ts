import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import type { IssueAccess } from '@/pages/projects/tickets/shared/shared.types'
import {
  draftOf,
  readDraft,
  readEstimate,
  timeAccess,
  timeProgress,
} from '@/pages/projects/tickets/view/time/time.utils'

const t = i18n.getFixedT('fr', 'tickets')
const access = (edit: boolean): IssueAccess => ({ edit }) as IssueAccess
const figures = (estimate: number | null, logged: number) => ({
  estimateMinutes: estimate,
  loggedMinutes: logged,
  remainingMinutes: estimate === null ? null : Math.max(0, estimate - logged),
})

describe('timeAccess', () => {
  it('saisir demande issue.time.log, et jamais sur un ticket archivé', () => {
    expect(timeAccess(['issue.time.log'], access(false), false)).toEqual({
      log: true,
      estimate: false,
    })
    expect(timeAccess(['issue.time.log'], access(true), true)).toEqual({
      log: false,
      estimate: false,
    })
    expect(timeAccess([], access(false), false).log).toBe(false)
  })

  it("l'estimation suit la modification du ticket ou issue.time.manage", () => {
    expect(timeAccess([], access(true), false).estimate).toBe(true)
    expect(timeAccess(['issue.time.manage'], access(false), false).estimate).toBe(true)
  })
})

describe('timeProgress', () => {
  it.each([
    [null, 30, 'info', '', false],
    [120, 30, 'info', 'Reste 1 h 30', false],
    [120, 110, 'warn', 'Reste 10 min', false],
    [120, 120, 'warn', 'Reste 0 min', false],
    [120, 150, 'danger', 'Dépassement de 30 min', true],
    [0, 15, 'danger', 'Dépassement de 15 min', true],
  ])('estimation %s, saisi %s : %s « %s »', (estimate, logged, tone, text, over) => {
    expect(timeProgress(t, figures(estimate, logged))).toEqual({ tone, text, over })
  })
})

describe('readDraft', () => {
  const today = '2026-12-10'

  it('rend la saisie quand tout est lisible, note rognée', () => {
    expect(
      readDraft(t, { duration: '1h30', workedOn: '2026-12-09', note: ' revue ' }, today),
    ).toEqual({
      input: { minutes: 90, workedOn: '2026-12-09', note: 'revue' },
    })
  })

  it.each([
    ['2j', '2026-12-10', { duration: 'Durée illisible : écrire par exemple 1h30 ou 90m.' }],
    ['0', '2026-12-10', { duration: "Une saisie va d'une minute à 24 heures." }],
    ['25h', '2026-12-10', { duration: "Une saisie va d'une minute à 24 heures." }],
    ['1h', '2026-12-11', { workedOn: 'La date ne peut pas être dans le futur.' }],
    ['1h', '', { workedOn: 'Choisir une date.' }],
  ])('refuse %s le %s', (duration, workedOn, errors) => {
    expect(readDraft(t, { duration, workedOn, note: '' }, today)).toEqual({ errors })
  })

  it("part d'aujourd'hui pour une nouvelle saisie, des valeurs de la saisie sinon", () => {
    expect(draftOf(today)).toEqual({ duration: '', workedOn: today, note: '' })
    expect(
      draftOf(today, {
        id: 'w',
        author: null,
        workedOn: '2026-12-01',
        minutes: 65,
        note: 'n',
        createdAt: '',
        updatedAt: '',
        editable: true,
      }),
    ).toEqual({ duration: '1 h 05', workedOn: '2026-12-01', note: 'n' })
  })
})

describe('readEstimate', () => {
  it('lit une durée, retire sur un champ vide, refuse le reste', () => {
    expect(readEstimate(t, '4h')).toEqual({ minutes: 240 })
    expect(readEstimate(t, '  ')).toEqual({ minutes: null })
    expect(readEstimate(t, '2j')).toEqual({
      error: 'Estimation illisible : écrire par exemple 4h ou 90m.',
    })
    expect(readEstimate(t, '1000h')).toEqual({ error: "L'estimation va jusqu'à 999 heures." })
  })
})
