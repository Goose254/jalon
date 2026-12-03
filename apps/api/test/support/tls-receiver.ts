/*
 * Un récepteur HTTPS en processus, sur la boucle locale : il présente le certificat donné et garde ce qu'il reçoit.
 * Une connexion que le client refuse après la poignée de main ne compte pas comme une requête.
 */

// -- Imports bibliothèques --
import { createServer } from 'node:https'
import type { AddressInfo } from 'node:net'

// -- Imports internes --
import type { Leaf } from './test-ca.js'

export type TlsReceiver = {
  /** `127.0.0.1:port`, la forme d'une entrée de la liste des destinations. */
  host: string
  port: number
  requests: { headers: Record<string, string | string[] | undefined>; body: string }[]
  /** Connexions TCP ouvertes, qu'elles aboutissent ou non à une requête. */
  connections: () => number
  close: () => Promise<void>
}

export const startTlsReceiver = async (leaf: Leaf): Promise<TlsReceiver> => {
  const requests: TlsReceiver['requests'] = []
  let connections = 0
  const server = createServer({ key: leaf.keyPem, cert: leaf.certificatePem }, (req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      requests.push({ headers: req.headers, body: Buffer.concat(chunks).toString() })
      res.writeHead(200)
      res.end('ok')
    })
  })
  server.on('connection', () => {
    connections += 1
  })
  server.on('tlsClientError', () => undefined)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    host: `127.0.0.1:${port}`,
    port,
    requests,
    connections: () => connections,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}
