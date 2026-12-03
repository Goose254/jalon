import { afterEach, describe, expect, it } from 'vitest'

import {
  lastProjectId,
  projectIdOfPath,
  rememberProject,
  startPagePath,
} from '@/utils/startPage.utils'

afterEach(() => {
  window.localStorage.clear()
})

describe('startPage.utils', () => {
  it('retient le dernier projet ouvert et le rend', () => {
    expect(lastProjectId()).toBeNull()

    rememberProject('0192a3b4-0000-7000-8000-000000000001')

    expect(lastProjectId()).toBe('0192a3b4-0000-7000-8000-000000000001')
  })

  it("ignore un identifiant qui n'a pas la forme d'un identifiant : jamais une adresse libre", () => {
    rememberProject('../../evil')
    window.localStorage.setItem('jalon.lastProject', 'https://evil.example/')

    expect(lastProjectId()).toBeNull()
  })

  it("lit l'identifiant du projet d'un chemin, et rien hors d'un projet", () => {
    expect(projectIdOfPath('/projets/abc/tickets/3')).toBe('abc')
    expect(projectIdOfPath('/projets')).toBeNull()
    expect(projectIdOfPath('/compte/profil')).toBeNull()
  })

  it("choisit la page de départ : l'accueil, la liste des projets, Mes tickets ou le dernier projet", () => {
    expect(startPagePath('home', null)).toBe('/accueil')
    expect(startPagePath('projects', null)).toBe('/projets')
    expect(startPagePath('my_tickets', null)).toBe('/mes-tickets')
    expect(startPagePath('last_project', 'abc')).toBe('/projets/abc/tickets')
    expect(startPagePath('last_project', null)).toBe('/projets')
  })
})
