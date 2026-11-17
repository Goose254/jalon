import { describe, expect, it } from 'vitest'

import { accessLevelOf } from '@/utils/projectRole.utils'

describe('accessLevelOf', () => {
  it.each([
    [['project.read', 'project.members.manage'], 'admin'],
    [['project.read', 'project.archive'], 'admin'],
    [['project.read', 'issue.create', 'sprint.manage'], 'lead'],
    [['project.read', 'issue.create', 'page.edit'], 'member'],
    [['project.read'], 'viewer'],
    [[], 'viewer'],
  ] as const)('%j donne %s', (permissions, level) => {
    expect(accessLevelOf(permissions)).toBe(level)
  })
})
