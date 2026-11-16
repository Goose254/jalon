// -- Imports bibliothèques --
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { SecondFactorMutation, SecondFactorMutationOptions } from '@/pages/auth/types'
import { classifyFailure, isPendingExpired } from '@/services/auth/failure.utils'

/**
 * Envoie un second facteur de connexion. Un 401 dit soit « facteur refusé », soit « état en attente expiré » :
 * le motif `pending_expired` du serveur tranche, et seul l'état expiré renvoie au mot de passe.
 */
export const useSecondFactorMutation = <Value>(
  send: (value: Value) => Promise<void>,
  { onSuccess, onExpired, onRefused }: SecondFactorMutationOptions,
): SecondFactorMutation<Value> => {
  const mutation: UseMutationResult<void, Error, Value> = useMutation<void, Error, Value>({
    mutationFn: send,
    onSuccess,
    onError: (error: Error): void => {
      if (isPendingExpired(error)) {
        onExpired()

        return
      }
      onRefused?.()
    },
  })

  return {
    submit: mutation.mutate,
    isPending: mutation.isPending,
    failure: mutation.isError ? classifyFailure(mutation.error) : null,
  }
}
