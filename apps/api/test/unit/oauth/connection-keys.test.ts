import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isPermissionKey, isValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { CONNECTION_READ_KEYS, CONNECTION_WRITE_KEYS } from '../../../src/oauth/oauth.constants.js'

const TOOLS = fileURLToPath(new URL('../../../src/mcp/tools', import.meta.url))
const ISSUE_ACCESS = fileURLToPath(new URL('../../../src/issues/issue-access.ts', import.meta.url))

/** Les clés que le code des outils MCP et la règle d'édition d'un ticket nomment. */
const keysNamedByTools = (): Set<PermissionKey> => {
  const sources = [...readdirSync(TOOLS).map((name) => join(TOOLS, name)), ISSUE_ACCESS].map(
    (file) => readFileSync(file, 'utf8'),
  )
  const keys = new Set<PermissionKey>()
  for (const source of sources) {
    for (const match of source.matchAll(/'([a-z_]+(?:\.[a-z_]+)+)'/g)) {
      const candidate = match[1]
      if (isPermissionKey(candidate)) {
        keys.add(candidate)
      }
    }
  }

  return keys
}

describe("clés qu'une connexion d'assistant peut porter", () => {
  it("couvrent chaque clé que les outils nomment, sauf celles qu'une connexion ne reçoit jamais", () => {
    const named = [...keysNamedByTools()].filter(
      (key) => key !== 'sprint.manage' && !key.endsWith('.moderate'),
    )

    expect(named.filter((key) => !CONNECTION_WRITE_KEYS.includes(key))).toEqual([])
  })

  it("ne contiennent aucune clé d'instance, de suppression, de membres, de restriction, de workflow ni de réglage", () => {
    for (const key of CONNECTION_WRITE_KEYS) {
      expect(isValidInScope(key, 'instance'), key).toBe(false)
      expect(key, key).not.toMatch(
        /delete|members|restrict|workflow|settings|moderate|archive|fields|versions|webhooks|sprint/,
      )
    }
  })

  it('en lecture seule, ne gardent que la lecture', () => {
    expect([...CONNECTION_READ_KEYS].sort()).toEqual(['page.read', 'project.read'])
    expect(CONNECTION_READ_KEYS.every((key) => CONNECTION_WRITE_KEYS.includes(key))).toBe(true)
  })
})
