// -- Imports internes --
import { DEFINITION_KEYS } from '@/services/issues/issueKeys'

/**
 * Clés de cache du workflow dans les réglages d'un projet. Elles s'étendent des clés de définitions des écrans
 * de tickets : invalider celles-ci recharge aussi les réglages, et inversement.
 */
export const WORKFLOW_KEYS = {
  root: (projectId: string): readonly unknown[] => [
    ...DEFINITION_KEYS.workflow(projectId),
    'settings',
  ],
}
