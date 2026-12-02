import type { ConnectedAssistant, ConsentRequest } from '@/types/assistants/assistants.types'

/** Identifiant de demande valable : 43 caractères base64url. */
export const REQUEST_ID: string = 'a'.repeat(43)

/** Une demande d'un client local qui demande l'écriture, avec deux projets et un espace. */
export const CONSENT_REQUEST: ConsentRequest = {
  client: {
    name: '<b>Assistant</b> de test',
    redirectHost: '127.0.0.1:8765',
    loopback: true,
    registeredAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  },
  offersWrite: true,
  projects: [
    { id: '00000000-0000-7000-8000-000000000001', key: 'ALPHA', name: 'Projet Alpha' },
    { id: '00000000-0000-7000-8000-000000000002', key: 'BETA', name: 'Projet Bêta' },
  ],
  spaces: [{ id: '00000000-0000-7000-8000-000000000003', key: 'DOC', name: 'Documentation' }],
}

/** Deux assistants connectés : l'un sans limite et en lecture, l'autre limité et en écriture. */
export const ASSISTANTS: ConnectedAssistant[] = [
  {
    id: '00000000-0000-7000-8000-0000000000a1',
    clientName: 'Claude Code',
    access: 'read',
    limits: null,
    createdAt: '2026-11-20T08:00:00.000Z',
    expiresAt: '2027-02-18T08:00:00.000Z',
    lastUsedAt: null,
    lastUsedIp: null,
  },
  {
    id: '00000000-0000-7000-8000-0000000000a2',
    clientName: null,
    access: 'write',
    limits: {
      projects: [
        { id: '00000000-0000-7000-8000-000000000001', key: 'ALPHA', name: 'Projet Alpha' },
      ],
      spaces: [{ id: '00000000-0000-7000-8000-000000000009', key: null, name: null }],
    },
    createdAt: '2026-11-21T08:00:00.000Z',
    expiresAt: '2027-02-19T08:00:00.000Z',
    lastUsedAt: '2026-11-30T08:00:00.000Z',
    lastUsedIp: '203.0.113.9',
  },
]
