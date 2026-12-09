import { describe, expect, it } from 'vitest'

import {
  entryTabSegment,
  projectTabSegment,
  visibleProjectTabs,
  wantedEntryTab,
} from '@/utils/projectTabs.utils'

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

  it('veut le choix explicite de la personne, quel que soit celui du projet', () => {
    expect(wantedEntryTab('board', 'backlog')).toBe('board')
    expect(wantedEntryTab('overview', 'board')).toBe('overview')
  })

  it("veut l'onglet du projet quand la personne le suit ou n'a rien choisi", () => {
    expect(wantedEntryTab('project', 'backlog')).toBe('backlog')
    expect(wantedEntryTab(undefined, 'documents')).toBe('documents')
    expect(wantedEntryTab('project', undefined)).toBe('board')
  })

  it("ouvre l'onglet voulu quand il existe", () => {
    expect(entryTabSegment('board', ALL)).toBe('tableau')
    expect(entryTabSegment('backlog', ALL)).toBe('backlog')
    expect(entryTabSegment('overview', ALL)).toBe('apercu')
    expect(entryTabSegment('planning', ALL)).toBe('versions')
    expect(entryTabSegment('documents', ALL)).toBe('documents')
    expect(entryTabSegment('reports', ALL)).toBe('rapports')
    expect(entryTabSegment('tickets', ALL)).toBe('tickets')
  })

  it("ouvre le premier onglet de la barre quand l'onglet voulu n'existe pas ici", () => {
    expect(entryTabSegment('reports', BASIC)).toBe('tickets')
    expect(entryTabSegment(wantedEntryTab('project', 'reports'), BASIC)).toBe('tickets')
    expect(entryTabSegment('board', ['backlog', 'apercu'])).toBe('backlog')
  })

  it("retombe sur les tickets quand aucun onglet n'est connu", () => {
    expect(entryTabSegment('board', [])).toBe('tickets')
  })
})
