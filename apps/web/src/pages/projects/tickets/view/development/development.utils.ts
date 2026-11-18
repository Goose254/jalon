// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { Development } from '@/types/gitlab/gitlab.types'

/** Statuts de pipeline que l'interface nomme ; tout autre statut s'affiche comme « inconnu ». */
export const PIPELINE_STATUSES = [
  'created',
  'waiting_for_resource',
  'preparing',
  'pending',
  'running',
  'success',
  'failed',
  'canceled',
  'skipped',
  'manual',
  'scheduled',
] as const

export type PipelineStatus = (typeof PIPELINE_STATUSES)[number]

/** États d'une demande de fusion que l'interface nomme. */
export const MERGE_REQUEST_STATES = ['opened', 'merged', 'closed', 'locked'] as const

export type MergeRequestState = (typeof MERGE_REQUEST_STATES)[number]

const PIPELINE_TONES: Record<PipelineStatus, StatusTone> = {
  created: 'neutral',
  waiting_for_resource: 'neutral',
  preparing: 'info',
  pending: 'info',
  running: 'info',
  success: 'ok',
  failed: 'danger',
  canceled: 'neutral',
  skipped: 'neutral',
  manual: 'warn',
  scheduled: 'neutral',
}

const MERGE_REQUEST_TONES: Record<MergeRequestState, StatusTone> = {
  opened: 'info',
  merged: 'ok',
  closed: 'neutral',
  locked: 'warn',
}

/** Statut de pipeline reconnu, ou nul. */
export const knownPipelineStatus = (status: string): PipelineStatus | null =>
  PIPELINE_STATUSES.find((known: PipelineStatus): boolean => known === status) ?? null

/** État de demande de fusion reconnu, ou nul. */
export const knownMergeRequestState = (state: string): MergeRequestState | null =>
  MERGE_REQUEST_STATES.find((known: MergeRequestState): boolean => known === state) ?? null

/** Ton de la pastille d'un statut de pipeline ; neutre pour un statut inconnu. */
export const pipelineTone = (status: string): StatusTone => {
  const known: PipelineStatus | null = knownPipelineStatus(status)

  return known === null ? 'neutral' : PIPELINE_TONES[known]
}

/** Ton de la pastille d'un état de demande de fusion ; neutre pour un état inconnu. */
export const mergeRequestTone = (state: string): StatusTone => {
  const known: MergeRequestState | null = knownMergeRequestState(state)

  return known === null ? 'neutral' : MERGE_REQUEST_TONES[known]
}

/** Longueur de l'empreinte abrégée d'un commit. */
export const SHORT_SHA_LENGTH: number = 7

/** Empreinte abrégée d'un commit. */
export const shortSha = (sha: string): string => sha.slice(0, SHORT_SHA_LENGTH)

/** Nombre d'éléments du panneau que l'onglet affiche : branches et demandes de fusion. */
export const developmentCount = (development: Development): number =>
  development.branches.length + development.mergeRequests.length

/** Détermine si quoi que ce soit est lié au ticket. */
export const isDevelopmentEmpty = (development: Development): boolean =>
  developmentCount(development) === 0 &&
  development.commits.length === 0 &&
  development.releases.length === 0
