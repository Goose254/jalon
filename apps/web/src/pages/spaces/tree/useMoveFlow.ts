// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import { useMovePage } from '@/hooks/spaces/usePageMutations'
import type { MoveFlow } from '@/pages/spaces/tree/tree.types'
import { lostKindsOf } from '@/pages/spaces/tree/tree.utils'
import { reasonOf } from '@/services/api/error.utils'
import type { MovePageInput } from '@/types/spaces/spaces.types'

/**
 * Déplacement d'une page avec ses refus : un déplacement qui ferait tomber des restrictions héritées est gardé
 * pour confirmation (il repart avec l'accord de les lever), tout autre refus est gardé pour être expliqué.
 */
export const useMoveFlow = (): MoveFlow => {
  const move = useMovePage()
  const [lost, setLost] = useState<{ request: MovePageInput; kinds: string[] } | null>(null)
  const [failure, setFailure] = useState<Error | null>(null)

  return {
    pending: move.isPending,
    lost,
    failure,
    request: (request: MovePageInput, onDone?: () => void): void => {
      setFailure(null)
      move.mutate(request, {
        onSuccess: (): void => {
          setLost(null)
          onDone?.()
        },
        onError: (error: Error): void => {
          if (reasonOf(error) === 'page_restriction_lost') {
            setLost({ request, kinds: lostKindsOf(error) })
          } else {
            setFailure(error)
          }
        },
      })
    },
    dismiss: (): void => {
      setLost(null)
      setFailure(null)
    },
  }
}
