import { readFileSync } from 'node:fs'

import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { renderOpenApi } from '../../src/api-v1/openapi/openapi.render.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@openapi.example.test'
const COMMITTED = new URL('../../../../docs/api/openapi.json', import.meta.url)

type Operation = {
  operationId: string
  'x-required-permission'?: string
  responses: Record<string, unknown>
}
type Document = {
  openapi: string
  paths: Record<string, Record<string, Operation>>
  components: { schemas: Record<string, unknown> }
}

const refsOf = (node: unknown, found: Set<string> = new Set()): Set<string> => {
  if (Array.isArray(node)) {
    node.forEach((item) => refsOf(item, found))
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') {
        found.add(value)
      } else {
        refsOf(value, found)
      }
    }
  }

  return found
}

describe("description OpenAPI de l'API publique", () => {
  let context: AccountsContext
  let token: string
  let generated: string
  let document: Document

  beforeAll(async () => {
    context = await createAccountsApp()
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    token = (
      await issueToken(context, admin.id, await seedServiceAccount(context, admin.id, 'openapi'))
    ).token
    generated = await renderOpenApi()
    document = JSON.parse(generated) as Document
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('le fichier docs/api/openapi.json est celui que le code génère (pnpm --filter @jalon/api openapi)', () => {
    expect(readFileSync(COMMITTED, 'utf8')).toBe(generated)
  })

  it('décrit chaque route /api/v1 du manifeste, et elles seules, avec la clé de permission de son marqueur', () => {
    const manifest = context.app
      .get(RouteAuditService)
      .manifest()
      .filter((entry) => entry.v1)
    const fromManifest = manifest
      .map(
        (entry) =>
          `${entry.method.toLowerCase()} ${entry.path.replace('/api/v1', '').replace(/:(\w+)/g, '{$1}')}`,
      )
      .sort()
    const described = Object.entries(document.paths)
      .flatMap(([path, operations]) => Object.keys(operations).map((method) => `${method} ${path}`))
      .sort()

    expect(described).toEqual(fromManifest)
    for (const entry of manifest) {
      const path = entry.path.replace('/api/v1', '').replace(/:(\w+)/g, '{$1}')
      const operation = document.paths[path]?.[entry.method.toLowerCase()]
      expect(operation?.['x-required-permission'], `${entry.method} ${entry.path}`).toBe(
        entry.marker?.kind === 'permission' ? entry.marker.key : undefined,
      )
    }
  })

  it('est un document OpenAPI 3.1 cohérent : identifiants uniques, références résolues, erreurs décrites', () => {
    expect(document.openapi).toBe('3.1.0')
    const ids = Object.values(document.paths).flatMap((operations) =>
      Object.values(operations).map((operation) => operation.operationId),
    )
    expect(new Set(ids).size).toBe(ids.length)
    for (const operations of Object.values(document.paths)) {
      for (const operation of Object.values(operations)) {
        expect(Object.keys(operation.responses)).toEqual(expect.arrayContaining(['401', '429']))
      }
    }
    for (const ref of refsOf(document)) {
      expect(ref.startsWith('#/components/schemas/')).toBe(true)
      expect(
        document.components.schemas[ref.replace('#/components/schemas/', '')],
        ref,
      ).toBeDefined()
    }
    expect(Object.keys(document.components.schemas)).toEqual(
      expect.arrayContaining(['Ticket', 'Page', 'Project', 'Error', 'SearchHit']),
    )
  })

  it('est servi à tout appelant authentifié par jeton, sous /api/v1/openapi.json, identique au fichier', async () => {
    const served = await v1(context, 'get', '/openapi.json', token)
    expect(served.status).toBe(200)
    expect(served.body).toEqual(document)
    expect((await request(context.server()).get('/api/v1/openapi.json')).status).toBe(401)
  })
})
