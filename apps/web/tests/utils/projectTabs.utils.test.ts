import { describe, expect, it } from 'vitest'

import { entryTabSegment, projectTabSegment, visibleProjectTabs } from '@/utils/projectTabs.utils'

const ALL = visibleProjectTabs({ reports: true, settings: true })
const BASIC = visibleProjectTabs({ reports: false, settings: false })

describe('projectTabs.utils', () => {
  it("liste les onglets dans l'ordre de la barre, rapports et paramètres seulement quand ils existent", () => {
    expect(ALL).toEqual([
      'tickets',
      'tableau',
      'backlog',
      'planification',
      'documents',
      'rapports',
      'apercu',
      'parametres',
    ])
    expect(BASIC).toEqual(['tickets', 'tableau', 'backlog', 'planification', 'documents', 'apercu'])
  })

  it('ouvre les versions pour « Planification », le segment lui-même sinon', () => {
    expect(projectTabSegment('planification')).toBe('versions')
    expect(projectTabSegment('backlog')).toBe('backlog')
  })

  it("ouvre le tableau sans préférence, et l'onglet choisi quand il existe", () => {
    expect(entryTabSegment(undefined, ALL)).toBe('tableau')
    expect(entryTabSegment('board', ALL)).toBe('tableau')
    expect(entryTabSegment('backlog', ALL)).toBe('backlog')
    expect(entryTabSegment('overview', ALL)).toBe('apercu')
    expect(entryTabSegment('planning', ALL)).toBe('versions')
    expect(entryTabSegment('documents', ALL)).toBe('documents')
    expect(entryTabSegment('reports', ALL)).toBe('rapports')
    expect(entryTabSegment('tickets', ALL)).toBe('tickets')
  })

  it("ouvre le premier onglet de la barre quand l'onglet choisi n'existe pas ici", () => {
    expect(entryTabSegment('reports', BASIC)).toBe('tickets')
    expect(entryTabSegment('board', ['backlog', 'apercu'])).toBe('backlog')
  })

  it("retombe sur les tickets quand aucun onglet n'est connu", () => {
    expect(entryTabSegment('board', [])).toBe('tickets')
  })
})
