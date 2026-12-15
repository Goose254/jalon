// -- Imports bibliothèques --
import type { InboundLogPage, InboundMailSettingsView } from '@jalon/shared'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import type { InboundMailMutations } from '@/hooks/settings/types'
import {
  fetchInboundLog,
  fetchInboundMail,
  INBOUND_MAIL_QUERY_KEY,
  saveInboundMail,
  testInboundMail,
} from '@/services/settings/inboundMail.service'

/** Section du courriel entrant de l'instance. */
export const useInboundMailQuery = (): UseQueryResult<InboundMailSettingsView, Error> =>
  useQuery<InboundMailSettingsView, Error>({
    queryKey: [...INBOUND_MAIL_QUERY_KEY],
    queryFn: fetchInboundMail,
  })

/** Écriture et essai ; l'écriture relit la section. */
export const useInboundMailMutations = (): InboundMailMutations => {
  const queryClient = useQueryClient()

  return {
    save: useMutation({
      mutationFn: saveInboundMail,
      onSuccess: (): Promise<void> =>
        queryClient.invalidateQueries({ queryKey: [...INBOUND_MAIL_QUERY_KEY] }),
    }),
    test: useMutation({ mutationFn: testInboundMail }),
  }
}

/** Journal des messages reçus par pages à curseur ; « charger plus » demande la page suivante. */
export const useInboundLogQuery = (): UseInfiniteQueryResult<
  InfiniteData<InboundLogPage, string | null>,
  Error
> =>
  useInfiniteQuery<
    InboundLogPage,
    Error,
    InfiniteData<InboundLogPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: [...INBOUND_MAIL_QUERY_KEY, 'log'],
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<InboundLogPage> =>
      fetchInboundLog(pageParam),
    initialPageParam: null,
    getNextPageParam: (last: InboundLogPage): string | null => last.nextCursor,
  })
