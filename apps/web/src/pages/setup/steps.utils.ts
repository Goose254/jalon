// -- Imports bibliothèques --
import type { SetupState } from '@jalon/shared'

// -- Imports internes --
import type { SetupStepName } from '@/types/setup/setup.types'

/** Les étapes de l'installation, dans l'ordre ; « Terminé » vient après, quand le compte est activé. */
export const SETUP_STEPS: readonly SetupStepName[] = [
  'welcome',
  'instance',
  'mail',
  'administrator',
  'security',
]

/** Rang de la dernière étape : la page de fin. */
export const DONE_RANK: number = SETUP_STEPS.length + 1

/** Vrai pour un nom d'étape connu. */
export const isStepName = (value: string | null): value is SetupStepName =>
  SETUP_STEPS.some((step: SetupStepName): boolean => step === value)

/**
 * Étape où l'on peut réellement être, compte tenu de ce que le serveur sait : sans identité enregistrée on ne passe
 * pas au courrier ni à l'administrateur, et sans invitation d'administrateur vivante on ne passe pas à la sécurité.
 */
export const reachableStep = (
  step: SetupStepName,
  state: SetupState,
  hasInvitation: boolean,
): SetupStepName => {
  if ((step === 'mail' || step === 'administrator') && !state.instance.saved) {
    return 'instance'
  }
  if (step === 'security' && !(hasInvitation && state.administratorPending)) {
    return state.instance.saved ? 'administrator' : 'instance'
  }

  return step
}
