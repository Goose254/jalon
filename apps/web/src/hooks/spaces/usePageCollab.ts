// -- Imports bibliothèques --
import { useCallback, useEffect, useRef, useState } from 'react'

// -- Imports internes --
import type {
  CollabConnection,
  CollabHandlers,
  CollabSession,
  CollabStatus,
  CollabStopReason,
  CollabUser,
} from '@/components/ui/organisms/types/pageEditor.types'
import { decideClose, retryDelay } from '@/hooks/spaces/collab.utils'
import type { PageCollab } from '@/hooks/types'
import { fetchPage } from '@/services/spaces/pages.service'

/** Ouverture d'une connexion : la fonction que le module de co-édition exporte */
type OpenCollab = (pageId: string, handlers: CollabHandlers) => Promise<CollabConnection>

/** Intervalle de la requête ordinaire qui garde la session ouverte pendant qu'une page reste affichée. */
export const KEEP_ALIVE_MS: number = 45 * 60 * 1000

/**
 * Connexion de co-édition d'une page ouverte : une seule, fermée quand on quitte la page. Le chargement de Yjs et du
 * fournisseur est différé jusqu'ici. L'état suit ce que le serveur dit : connecté, reconnexion, hors ligne, arrêt
 * (avec sa raison) et lecture seule ; les arrêts et les tentatives suivent `decideClose`.
 */
export const usePageCollab = (pageId: string, enabled: boolean = true): PageCollab => {
  const [session, setSession] = useState<CollabSession | null>(null)
  const [status, setStatus] = useState<CollabStatus>('connecting')
  const [readOnly, setReadOnly] = useState<boolean>(false)
  const [downgraded, setDowngraded] = useState<boolean>(false)
  const [stop, setStop] = useState<CollabStopReason | null>(null)
  const [users, setUsers] = useState<CollabUser[]>([])
  const [restored, setRestored] = useState<number>(0)
  const [attempt, setAttempt] = useState<number>(0)
  const connection = useRef<CollabConnection | null>(null)

  useEffect((): (() => void) | undefined => {
    if (!enabled) {
      return undefined
    }
    let cancelled: boolean = false
    let stopped: boolean = false
    let offline: boolean = !window.navigator.onLine
    let everConnected: boolean = false
    let wasWritable: boolean = false
    let failures: number = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let backingOff: boolean = false

    const waiting = (): CollabStatus =>
      offline ? 'offline' : everConnected ? 'reconnecting' : 'connecting'

    const halt = (reason: CollabStopReason): void => {
      stopped = true
      clearTimeout(timer)
      connection.current?.disconnect()
      setStop(reason)
      setStatus('stopped')
    }

    const handlers: CollabHandlers = {
      onLink: (open: boolean): void => {
        if (!open && !stopped && !backingOff) {
          setStatus(waiting())
        }
      },
      onAuthenticated: (isReadOnly: boolean): void => {
        if (stopped) {
          return
        }
        failures = 0
        everConnected = true
        setReadOnly(isReadOnly)
        if (isReadOnly && wasWritable) {
          setDowngraded(true)
        }
        wasWritable = wasWritable || !isReadOnly
        setStatus(offline ? 'offline' : 'connected')
      },
      onClose: (code: number): void => {
        if (stopped || backingOff) {
          return
        }
        failures += 1
        const decision = decideClose(code, failures)
        if (decision.kind === 'stop') {
          halt(decision.reason)
        } else if (decision.kind === 'backoff') {
          backingOff = true
          connection.current?.disconnect()
          setStatus(waiting())
          timer = setTimeout((): void => {
            backingOff = false
            connection.current?.reconnect()
          }, retryDelay(failures))
        } else {
          setStatus(waiting())
        }
      },
      onGiveUp: (): void => {
        if (!stopped) {
          halt('unavailable')
        }
      },
      onRestored: (): void => setRestored((count: number): number => count + 1),
      onUsers: (next: CollabUser[]): void =>
        setUsers((current: CollabUser[]): CollabUser[] =>
          JSON.stringify(current) === JSON.stringify(next) ? current : next,
        ),
    }

    const onOffline = (): void => {
      offline = true
      if (!stopped) {
        setStatus('offline')
      }
    }
    const onOnline = (): void => {
      offline = false
      if (!stopped) {
        setStatus(everConnected ? 'reconnecting' : 'connecting')
        connection.current?.reconnect()
      }
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)

    // Le trafic de collaboration ne compte pas pour la session : une requête ordinaire la garde ouverte.
    const keepAlive: ReturnType<typeof setInterval> = setInterval((): void => {
      void fetchPage(pageId).catch((): undefined => undefined)
    }, KEEP_ALIVE_MS)

    void import('@/components/ui/organisms/editor/page/collab/collab.connection')
      .then(({ openCollab }: { openCollab: OpenCollab }): Promise<CollabConnection> =>
        openCollab(pageId, handlers),
      )
      .then((opened: CollabConnection): void => {
        if (cancelled) {
          opened.destroy()

          return
        }
        connection.current = opened
        setSession(opened.session)
      })
      .catch((): void => {
        if (!cancelled) {
          halt('unavailable')
        }
      })

    return (): void => {
      cancelled = true
      clearTimeout(timer)
      clearInterval(keepAlive)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      connection.current?.destroy()
      connection.current = null
      setSession(null)
    }
  }, [pageId, attempt, enabled])

  const retry = useCallback((): void => {
    setStop(null)
    setStatus('connecting')
    setAttempt((current: number): number => current + 1)
  }, [])

  return { session, status, readOnly, downgraded, stop, users, restored, retry }
}
