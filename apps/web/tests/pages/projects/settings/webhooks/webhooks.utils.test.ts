import { WEBHOOK_EVENTS } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import {
  EVENT_GROUPS,
  VISIBLE_EVENT_BADGES,
} from '@/pages/projects/settings/webhooks/webhooks.constants'
import { classifyDeliveryError, splitUrl } from '@/pages/projects/settings/webhooks/webhooks.utils'

describe('EVENT_GROUPS', () => {
  it('classe chaque événement du catalogue partagé dans un groupe, une seule fois', () => {
    const grouped = EVENT_GROUPS.flatMap((group) => [...group.events])

    expect([...grouped].sort()).toEqual([...WEBHOOK_EVENTS].sort())
    expect(EVENT_GROUPS.map((group) => group.id)).toEqual([
      'issues',
      'sprints',
      'versions',
      'pages',
    ])
  })

  it('montre trois pastilles avant le compteur', () => {
    expect(VISIBLE_EVENT_BADGES).toBe(3)
  })
})

describe('splitUrl', () => {
  it("met l'hôte, avec son port, entre le protocole et le chemin", () => {
    expect(splitUrl('https://hooks.example.com:8443/jalon?x=1')).toEqual({
      head: 'https://',
      host: 'hooks.example.com:8443',
      tail: '/jalon?x=1',
    })
    expect(splitUrl('https://hooks.example.com/').tail).toBe('')
  })

  it('garde une adresse illisible entière', () => {
    expect(splitUrl('pas une adresse')).toEqual({ head: '', host: '', tail: 'pas une adresse' })
  })
})

describe('classifyDeliveryError', () => {
  it("classe un code nommé, un statut http, un code inconnu et l'absence d'erreur", () => {
    expect(classifyDeliveryError('timeout')).toEqual({ kind: 'named', code: 'timeout' })
    expect(classifyDeliveryError('http_503')).toEqual({ kind: 'http', status: 503 })
    expect(classifyDeliveryError('futur_code')).toEqual({ kind: 'unknown' })
    expect(classifyDeliveryError(null)).toEqual({ kind: 'none' })
  })
})
