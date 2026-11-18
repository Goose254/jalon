import { describe, expect, it } from 'vitest'

import {
  developmentCount,
  isDevelopmentEmpty,
  knownMergeRequestState,
  knownPipelineStatus,
  mergeRequestTone,
  pipelineTone,
  shortSha,
} from '@/pages/projects/tickets/view/development/development.utils'
import { DEVELOPMENT } from '@tests/utils/gitlabFixtures'

describe('pipelineTone', () => {
  it('donne un ton à chaque statut', () => {
    expect(pipelineTone('success')).toBe('ok')
    expect(pipelineTone('failed')).toBe('danger')
    expect(pipelineTone('running')).toBe('info')
    expect(pipelineTone('manual')).toBe('warn')
    expect(pipelineTone('canceled')).toBe('neutral')
  })

  it('reste neutre pour un statut que GitLab ajouterait', () => {
    expect(pipelineTone('inconnu')).toBe('neutral')
    expect(knownPipelineStatus('inconnu')).toBeNull()
    expect(knownPipelineStatus('success')).toBe('success')
  })
})

describe('mergeRequestTone', () => {
  it('donne un ton à chaque état et reste neutre pour un état inconnu', () => {
    expect(mergeRequestTone('merged')).toBe('ok')
    expect(mergeRequestTone('opened')).toBe('info')
    expect(mergeRequestTone('closed')).toBe('neutral')
    expect(mergeRequestTone('autre')).toBe('neutral')
    expect(knownMergeRequestState('autre')).toBeNull()
  })
})

describe('shortSha et compteurs', () => {
  it('abrège une empreinte à sept caractères', () => {
    expect(shortSha('9f3c2ab41d0e7788')).toBe('9f3c2ab')
    expect(shortSha('abc')).toBe('abc')
  })

  it('compte les branches et les demandes de fusion, pas les commits', () => {
    expect(developmentCount(DEVELOPMENT)).toBe(1)
    expect(developmentCount({ ...DEVELOPMENT, branches: [], commitCount: 9 })).toBe(0)
  })

  it('détecte un panneau vide', () => {
    expect(isDevelopmentEmpty(DEVELOPMENT)).toBe(false)
    expect(isDevelopmentEmpty({ ...DEVELOPMENT, branches: [] })).toBe(true)
  })
})
