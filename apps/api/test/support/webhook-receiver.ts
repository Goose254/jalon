/*
 * Un récepteur de webhooks en processus, sur la boucle locale : il garde chaque requête reçue et répond ce que le test
 * a réglé (un statut, un délai, une redirection, une socket coupée).
 */

// -- Imports bibliothèques --
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'

export type ReceivedRequest = {
  method: string
  path: string
  headers: IncomingHttpHeaders
  body: string
}

export type Behaviour = {
  status?: number
  /** Attend avant de répondre, en millisecondes. */
  delayMs?: number
  headers?: Record<string, string>
  body?: string
  /** Répond une redirection vers cette adresse. */
  redirectTo?: string
  /** Coupe la connexion sans répondre. */
  closeSocket?: boolean
}

export type Receiver = {
  origin: string
  /** `127.0.0.1:port`, la forme d'une entrée de la liste des destinations. */
  host: string
  url: (path?: string) => string
  requests: ReceivedRequest[]
  /** Règle la réponse suivante (une fonction du numéro de la requête, de 1) ; sans réglage : 200. */
  respond: (behaviour: Behaviour | ((count: number) => Behaviour)) => void
  reset: () => void
  close: () => Promise<void>
}

/** Vrai quand la signature `v1=` est celle de `horodatage.corps` avec le secret. */
export const signatureMatches = (
  secret: string,
  timestamp: string,
  body: string,
  signature: string,
): boolean =>
  signature === `v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`

export const startReceiver = async (): Promise<Receiver> => {
  const requests: ReceivedRequest[] = []
  const sockets = new Set<Socket>()
  const timers = new Set<NodeJS.Timeout>()
  let behaviour: Behaviour | ((count: number) => Behaviour) = {}

  const answer = (req: IncomingMessage, res: ServerResponse, body: string): void => {
    requests.push({ method: req.method ?? '', path: req.url ?? '', headers: req.headers, body })
    const chosen = typeof behaviour === 'function' ? behaviour(requests.length) : behaviour
    const reply = (): void => {
      if (chosen.closeSocket === true) {
        req.socket.destroy()

        return
      }
      if (chosen.redirectTo !== undefined) {
        res.writeHead(302, { Location: chosen.redirectTo })
        res.end()

        return
      }
      res.writeHead(chosen.status ?? 200, chosen.headers ?? {})
      res.end(chosen.body ?? 'ok')
    }
    if (chosen.delayMs === undefined) {
      reply()

      return
    }
    const timer = setTimeout(() => {
      timers.delete(timer)
      reply()
    }, chosen.delayMs)
    timers.add(timer)
  }

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => answer(req, res, Buffer.concat(chunks).toString('utf8')))
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  const origin = `http://127.0.0.1:${port}`

  return {
    origin,
    host: `127.0.0.1:${port}`,
    url: (path = '/hook') => `${origin}${path}`,
    requests,
    respond: (next) => {
      behaviour = next
    },
    reset: () => {
      requests.length = 0
      behaviour = {}
    },
    close: async () => {
      for (const timer of timers) {
        clearTimeout(timer)
      }
      for (const socket of sockets) {
        socket.destroy()
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
