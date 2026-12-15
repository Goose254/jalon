/*
 * Un serveur IMAP réduit, en processus, sur la boucle locale : TLS d'emblée ou STARTTLS, avec un certificat de test.
 * Il ne connaît que les commandes dont la relève a besoin et note chacune, pour vérifier ce que le client a envoyé et
 * dans quel ordre. Rien n'en sort du processus de test.
 */

// -- Imports bibliothèques --
import { createServer as createTcpServer } from 'node:net'
import type { AddressInfo, Server, Socket } from 'node:net'
import { TLSSocket, createServer as createTlsServer } from 'node:tls'

// -- Imports internes --
import type { Leaf } from './test-ca.js'

export type StubMessage = { uid: number; raw: Buffer; flags: Set<string>; folder: string }

export type ImapStubOptions = {
  leaf: Leaf
  mode: 'tls' | 'starttls'
  /** En mode `starttls`, faux : le serveur ne propose pas la montée en TLS. */
  offerStartTls?: boolean
  user: string
  password: string
}

export type ImapStub = {
  port: number
  messages: StubMessage[]
  folders: Set<string>
  /** Commandes reçues, sans étiquette ni mot de passe, dans l'ordre. */
  commands: string[]
  /** Connexions TCP ouvertes, qu'elles aboutissent ou non. */
  connections: () => number
  /** Appelé à chaque commande, avant la réponse : de quoi faire arriver un message pendant une relève. */
  onCommand: ((command: string) => void) | null
  add: (raw: string, folder?: string) => number
  close: () => Promise<void>
}

const UID_VALIDITY = 7
const CRLF = '\r\n'

/** Découpe les arguments d'une commande : atomes, chaînes entre guillemets et listes entre parenthèses. */
const tokens = (text: string): string[] => {
  const out: string[] = []
  let index = 0
  while (index < text.length) {
    const char = text.charAt(index)
    if (char === ' ') {
      index += 1
    } else if (char === '"') {
      let value = ''
      index += 1
      while (index < text.length && text.charAt(index) !== '"') {
        if (text.charAt(index) === '\\') {
          index += 1
        }
        value += text.charAt(index)
        index += 1
      }
      out.push(value)
      index += 1
    } else if (char === '(') {
      let depth = 0
      const start = index
      do {
        depth += text.charAt(index) === '(' ? 1 : text.charAt(index) === ')' ? -1 : 0
        index += 1
      } while (depth > 0 && index < text.length)
      out.push(text.slice(start, index))
    } else {
      const start = index
      while (index < text.length && text.charAt(index) !== ' ') {
        index += 1
      }
      out.push(text.slice(start, index))
    }
  }

  return out
}

const inSet = (set: string, uid: number, highest: number): boolean =>
  set.split(',').some((part) => {
    const [from = '', to = from] = part.split(':')
    const low = from === '*' ? highest : Number(from)
    const high = to === '*' ? highest : Number(to)

    return uid >= Math.min(low, high) && uid <= Math.max(low, high)
  })

const literal = (bytes: Buffer): string => `{${bytes.length}}${CRLF}${bytes.toString('latin1')}`

export const startImapStub = async (options: ImapStubOptions): Promise<ImapStub> => {
  let nextUid = 1
  let connections = 0
  const sockets = new Set<Socket>()
  const stub: ImapStub = {
    port: 0,
    messages: [],
    folders: new Set(['INBOX']),
    commands: [],
    connections: () => connections,
    onCommand: null,
    add: (raw, folder = 'INBOX') => {
      const uid = nextUid++
      stub.messages.push({
        uid,
        raw: Buffer.from(raw.replace(/\r?\n/g, CRLF), 'latin1'),
        flags: new Set(),
        folder,
      })

      return uid
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) {
          socket.destroy()
        }
        server.close(() => resolve())
      }),
  }

  const serve = (initial: Socket, secure: boolean): void => {
    let socket: Socket = initial
    let tls = secure
    let selected: string | null = null
    let known = 0
    let buffer = Buffer.alloc(0)
    let carry = ''
    let need: number | null = null

    const capabilities = (): string =>
      [
        'IMAP4rev1',
        'UIDPLUS',
        'MOVE',
        ...(!tls && options.offerStartTls !== false ? ['STARTTLS'] : []),
        ...(!tls ? ['LOGINDISABLED'] : []),
      ].join(' ')
    const write = (text: string): void => {
      socket.write(text + CRLF, 'latin1')
    }
    const inFolder = (): StubMessage[] =>
      stub.messages.filter((message) => message.folder === selected)
    const expunge = (removed: StubMessage[]): void => {
      const list = inFolder()
      const sequences = removed.map((message) => list.indexOf(message) + 1).sort((a, b) => b - a)
      for (const message of removed) {
        stub.messages.splice(stub.messages.indexOf(message), 1)
      }
      for (const sequence of sequences) {
        write(`* ${sequence} EXPUNGE`)
      }
      known = inFolder().length
    }
    const announce = (): void => {
      if (selected !== null && inFolder().length > known) {
        known = inFolder().length
        write(`* ${known} EXISTS`)
      }
    }

    const fetch = (tag: string, set: string, items: string, byUid: boolean): void => {
      const list = inFolder()
      const highest = list.at(-1)?.uid ?? 0
      const wanted = items.toUpperCase()
      list.forEach((message, index) => {
        if (!inSet(set, byUid ? message.uid : index + 1, highest)) {
          return
        }
        const parts = [`UID ${message.uid}`]
        if (wanted.includes('RFC822.SIZE')) {
          parts.push(`RFC822.SIZE ${message.raw.length}`)
        }
        if (wanted.includes('FLAGS')) {
          parts.push(`FLAGS (${[...message.flags].join(' ')})`)
        }
        if (wanted.includes('BODY.PEEK[HEADER]')) {
          const raw = message.raw.toString('latin1')
          const end = raw.indexOf(CRLF + CRLF)
          parts.push(
            `BODY[HEADER] ${literal(Buffer.from(end === -1 ? raw : raw.slice(0, end + 4), 'latin1'))}`,
          )
        } else if (wanted.includes('BODY.PEEK[]')) {
          parts.push(`BODY[] ${literal(message.raw)}`)
        }
        write(`* ${index + 1} FETCH (${parts.join(' ')})`)
      })
      write(`${tag} OK FETCH completed`)
    }

    const handle = (line: string): void => {
      const [tag = '*', rawName = '', ...rest] = tokens(line)
      let name = rawName.toUpperCase()
      let args = rest
      if (name === 'UID') {
        name = `UID ${(args[0] ?? '').toUpperCase()}`
        args = args.slice(1)
      }
      stub.commands.push(name === 'LOGIN' ? `LOGIN ${args[0] ?? ''}` : [name, ...args].join(' '))
      stub.onCommand?.(name)
      if (!['LOGOUT', 'STARTTLS'].includes(name)) {
        announce()
      }
      switch (name) {
        case 'CAPABILITY':
          write(`* CAPABILITY ${capabilities()}`)
          write(`${tag} OK CAPABILITY completed`)
          return
        case 'STARTTLS': {
          if (tls || options.offerStartTls === false) {
            write(`${tag} BAD STARTTLS unavailable`)
            return
          }
          write(`${tag} OK Begin TLS negotiation now`)
          const upgraded = new TLSSocket(socket, {
            isServer: true,
            key: options.leaf.keyPem,
            cert: options.leaf.certificatePem,
          })
          upgraded.on('error', () => undefined)
          upgraded.on('data', receive)
          socket.removeAllListeners('data')
          socket = upgraded
          sockets.add(upgraded)
          tls = true
          return
        }
        case 'LOGIN':
          if (!tls) {
            write(`${tag} NO [PRIVACYREQUIRED] TLS required`)
          } else if (args[0] === options.user && args[1] === options.password) {
            write(`${tag} OK [CAPABILITY ${capabilities()}] Logged in`)
          } else {
            write(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`)
          }
          return
        case 'LIST': {
          const pattern = args[1] ?? ''
          if (pattern === '') {
            write('* LIST (\\Noselect) "/" ""')
          } else {
            for (const folder of stub.folders) {
              if (pattern === '*' || pattern === folder) {
                write(`* LIST () "/" "${folder}"`)
              }
            }
          }
          write(`${tag} OK LIST completed`)
          return
        }
        case 'CREATE':
          if (stub.folders.has(args[0] ?? '')) {
            write(`${tag} NO [ALREADYEXISTS] Mailbox exists`)
          } else {
            stub.folders.add(args[0] ?? '')
            write(`${tag} OK CREATE completed`)
          }
          return
        case 'SELECT':
        case 'EXAMINE': {
          if (!stub.folders.has(args[0] ?? '')) {
            write(`${tag} NO [NONEXISTENT] Unknown mailbox`)
            return
          }
          selected = args[0] ?? ''
          known = inFolder().length
          write('* FLAGS (\\Seen \\Flagged \\Deleted)')
          write('* OK [PERMANENTFLAGS (\\Seen \\Flagged \\Deleted \\*)] Flags permitted')
          write(`* ${known} EXISTS`)
          write(`* OK [UIDVALIDITY ${UID_VALIDITY}] UIDs valid`)
          write(`* OK [UIDNEXT ${nextUid}] Predicted next UID`)
          write(`${tag} OK [READ-WRITE] SELECT completed`)
          return
        }
        case 'STATUS': {
          const messages = stub.messages.filter((message) => message.folder === args[0])
          const unseen = messages.filter((message) => !message.flags.has('\\Seen')).length
          write(`* STATUS "${args[0] ?? ''}" (MESSAGES ${messages.length} UNSEEN ${unseen})`)
          write(`${tag} OK STATUS completed`)
          return
        }
        case 'UID SEARCH': {
          const found = inFolder()
            .filter((message) => !message.flags.has('\\Seen'))
            .map((message) => message.uid)
          write(`* SEARCH${found.map((uid) => ` ${uid}`).join('')}`)
          write(`${tag} OK SEARCH completed`)
          return
        }
        case 'FETCH':
        case 'UID FETCH':
          fetch(tag, args[0] ?? '', args.slice(1).join(' '), name === 'UID FETCH')
          return
        case 'STORE':
        case 'UID STORE': {
          const list = inFolder()
          const highest = list.at(-1)?.uid ?? 0
          const flags = (args[2] ?? '').replace(/[()]/g, '').split(' ').filter(Boolean)
          list.forEach((message, index) => {
            if (inSet(args[0] ?? '', name === 'UID STORE' ? message.uid : index + 1, highest)) {
              for (const flag of flags) {
                message.flags.add(flag)
              }
            }
          })
          write(`${tag} OK STORE completed`)
          return
        }
        case 'UID MOVE': {
          const list = inFolder()
          const highest = list.at(-1)?.uid ?? 0
          const moved = list.filter((message) => inSet(args[0] ?? '', message.uid, highest))
          const target = args[1] ?? ''
          for (const message of moved) {
            const copy = { ...message, flags: new Set(message.flags), folder: target }
            stub.messages.push({ ...copy, uid: nextUid++ })
          }
          expunge(moved)
          write(`${tag} OK MOVE completed`)
          return
        }
        case 'UID EXPUNGE':
        case 'EXPUNGE': {
          const list = inFolder()
          const highest = list.at(-1)?.uid ?? 0
          expunge(
            list.filter(
              (message) =>
                message.flags.has('\\Deleted') &&
                (name === 'EXPUNGE' || inSet(args[0] ?? '', message.uid, highest)),
            ),
          )
          write(`${tag} OK EXPUNGE completed`)
          return
        }
        case 'NOOP':
        case 'CHECK':
          write(`${tag} OK done`)
          return
        case 'CLOSE':
          selected = null
          write(`${tag} OK CLOSE completed`)
          return
        case 'LOGOUT':
          write('* BYE Logging out')
          write(`${tag} OK LOGOUT completed`)
          socket.end()
          return
        default:
          write(`${tag} BAD Unknown command`)
      }
    }

    // Lignes de commande, avec les littéraux `{n}` qu'un client peut envoyer, rendus en chaînes entre guillemets.
    const receive = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk])
      for (;;) {
        if (need !== null) {
          if (buffer.length < need) {
            return
          }
          const value = buffer.subarray(0, need).toString('latin1')
          carry += `"${value.replace(/(["\\])/g, '\\$1')}"`
          buffer = buffer.subarray(need)
          need = null
        }
        const end = buffer.indexOf(CRLF)
        if (end === -1) {
          return
        }
        const line = carry + buffer.subarray(0, end).toString('latin1')
        buffer = buffer.subarray(end + 2)
        const marker = /\{(\d+)(\+?)\}$/.exec(line)
        if (marker !== null) {
          carry = line.slice(0, marker.index)
          need = Number(marker[1])
          if (marker[2] === '') {
            write('+ Ready for literal data')
          }
          continue
        }
        carry = ''
        handle(line)
      }
    }

    socket.on('data', receive)
    socket.on('error', () => undefined)
    write(`* OK [CAPABILITY ${capabilities()}] Stub ready`)
  }

  const server: Server =
    options.mode === 'tls'
      ? createTlsServer(
          { key: options.leaf.keyPem, cert: options.leaf.certificatePem },
          (socket) => {
            sockets.add(socket)
            serve(socket, true)
          },
        )
      : createTcpServer((socket) => {
          sockets.add(socket)
          serve(socket, false)
        })
  server.on('connection', () => {
    connections += 1
  })
  server.on('tlsClientError', () => undefined)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  stub.port = (server.address() as AddressInfo).port

  return stub
}
