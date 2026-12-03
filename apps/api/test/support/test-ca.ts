/*
 * Une autorité de certification jetable pour les tests de TLS, avec les seuls modules de Node : les certificats X.509
 * se construisent en DER à la main et se signent par ECDSA P-256. Rien n'en sort du processus de test.
 */

// -- Imports bibliothèques --
import { createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import { isIP } from 'node:net'

const length = (size: number): Buffer =>
  size < 0x80
    ? Buffer.from([size])
    : size < 0x100
      ? Buffer.from([0x81, size])
      : Buffer.from([0x82, size >> 8, size & 0xff])

const tlv = (tag: number, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts)

  return Buffer.concat([Buffer.from([tag]), length(body.length), body])
}

const sequence = (...parts: Buffer[]): Buffer => tlv(0x30, ...parts)
const set = (...parts: Buffer[]): Buffer => tlv(0x31, ...parts)
const boolean = (): Buffer => tlv(0x01, Buffer.from([0xff]))
const octets = (bytes: Buffer): Buffer => tlv(0x04, bytes)
const utf8 = (text: string): Buffer => tlv(0x0c, Buffer.from(text))
const bits = (bytes: Buffer, unused: number): Buffer => tlv(0x03, Buffer.from([unused]), bytes)

const integer = (bytes: Buffer): Buffer =>
  tlv(0x02, (bytes[0] ?? 0) >= 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes)

const oid = (dotted: string): Buffer => {
  const [first = 0, second = 0, ...rest] = dotted.split('.').map(Number)
  const bytes = [first * 40 + second]
  for (const arc of rest) {
    const chunk = [arc & 0x7f]
    for (let value = arc >> 7; value > 0; value >>= 7) {
      chunk.unshift((value & 0x7f) | 0x80)
    }
    bytes.push(...chunk)
  }

  return tlv(0x06, Buffer.from(bytes))
}

const utcTime = (date: Date): Buffer =>
  tlv(0x17, Buffer.from(`${date.toISOString().slice(2, 19).replace(/[-:T]/g, '')}Z`))

const name = (commonName: string): Buffer =>
  sequence(set(sequence(oid('2.5.4.3'), utf8(commonName))))

const extension = (id: string, critical: boolean, value: Buffer): Buffer =>
  sequence(oid(id), ...(critical ? [boolean()] : []), octets(value))

const ECDSA_SHA256 = sequence(oid('1.2.840.10045.4.3.2'))

const pem = (label: string, der: Buffer): string =>
  `-----BEGIN ${label}-----\n${der.toString('base64').replace(/(.{64})/g, '$1\n')}\n-----END ${label}-----\n`

export type Authority = { commonName: string; key: KeyObject; certificatePem: string }

export type Leaf = { certificatePem: string; keyPem: string }

type Fields = {
  subject: string
  issuer: string
  publicKey: KeyObject
  signer: KeyObject
  notBefore: Date
  notAfter: Date
  extensions: Buffer[]
}

const certificate = (fields: Fields): Buffer => {
  const serial = randomBytes(16)
  serial[0] = (serial[0] ?? 0) & 0x7f
  const tbs = sequence(
    tlv(0xa0, integer(Buffer.from([2]))),
    integer(serial),
    ECDSA_SHA256,
    name(fields.issuer),
    sequence(utcTime(fields.notBefore), utcTime(fields.notAfter)),
    name(fields.subject),
    fields.publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, sequence(...fields.extensions)),
  )

  return sequence(tbs, ECDSA_SHA256, bits(sign('sha256', tbs, fields.signer), 0))
}

const HOUR_MS = 60 * 60 * 1000

/** Une autorité racine neuve, valable un jour. */
export const createAuthority = (commonName: string): Authority => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const now = Date.now()
  const der = certificate({
    subject: commonName,
    issuer: commonName,
    publicKey,
    signer: privateKey,
    notBefore: new Date(now - HOUR_MS),
    notAfter: new Date(now + 24 * HOUR_MS),
    extensions: [
      extension('2.5.29.19', true, sequence(boolean())),
      extension('2.5.29.15', true, bits(Buffer.from([0x06]), 1)),
    ],
  })

  return { commonName, key: privateKey, certificatePem: pem('CERTIFICATE', der) }
}

/** L'autorité dont la clé est dans ce PEM (PKCS#8) : son nom suffit à refaire les certificats qu'elle signe. */
export const loadAuthority = (
  commonName: string,
  keyPem: string,
  certificatePem: string,
): Authority => ({ commonName, key: createPrivateKey(keyPem), certificatePem })

export const authorityKeyPem = (authority: Authority): string =>
  authority.key.export({ type: 'pkcs8', format: 'pem' }).toString()

/** Un certificat de serveur signé par l'autorité, valable pour ces noms ou adresses IP, entre ces dates. */
export const issueLeaf = (
  authority: Authority,
  options: { hosts: readonly string[]; notBefore?: Date; notAfter?: Date },
): Leaf => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const now = Date.now()
  const names = options.hosts.map((host) =>
    isIP(host) === 4
      ? tlv(0x87, Buffer.from(host.split('.').map(Number)))
      : tlv(0x82, Buffer.from(host)),
  )
  const der = certificate({
    subject: options.hosts[0] ?? 'localhost',
    issuer: authority.commonName,
    publicKey,
    signer: authority.key,
    notBefore: options.notBefore ?? new Date(now - HOUR_MS),
    notAfter: options.notAfter ?? new Date(now + 24 * HOUR_MS),
    extensions: [
      extension('2.5.29.19', true, sequence()),
      extension('2.5.29.15', true, bits(Buffer.from([0x80]), 7)),
      extension('2.5.29.37', false, sequence(oid('1.3.6.1.5.5.7.3.1'))),
      extension('2.5.29.17', false, sequence(...names)),
    ],
  })

  return {
    certificatePem: pem('CERTIFICATE', der),
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  }
}
