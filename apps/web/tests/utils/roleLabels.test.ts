import { describe, expect, it } from 'vitest'

import { roleLabel } from '@/utils/roleLabels'

describe('roleLabel', () => {
  it.each([
    ['instance-admin', "Administrateur de l'instance"],
    ['project-creator', 'Créateur de projets'],
    ['project-viewer', 'Lecteur'],
    ['project-member', 'Membre'],
    ['project-lead', 'Chef de projet'],
    ['project-admin', 'Administrateur du projet'],
  ])('nomme le rôle système %s', (slug: string, label: string) => {
    expect(roleLabel({ slug, name: 'Nom de la base', isSystem: true })).toBe(label)
  })

  it('garde le nom saisi pour un rôle personnalisé, même au slug connu', () => {
    expect(roleLabel({ slug: 'auditeur', name: 'Auditeur', isSystem: false })).toBe('Auditeur')
    expect(roleLabel({ slug: 'project-admin', name: 'Mon rôle', isSystem: false })).toBe('Mon rôle')
  })

  it('garde le nom reçu pour un rôle système inconnu', () => {
    expect(roleLabel({ slug: 'futur', name: 'Futur', isSystem: true })).toBe('Futur')
  })
})
