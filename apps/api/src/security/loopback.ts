// -- Imports bibliothèques --
import { BlockList, isIP } from 'node:net'

const LOOPBACK = new BlockList()
LOOPBACK.addSubnet('127.0.0.0', 8, 'ipv4')
LOOPBACK.addAddress('::1', 'ipv6')

/** Vrai pour 127.0.0.0/8, ::1 et leur forme IPv4 mappée (::ffff:127.x) ; faux pour toute autre valeur. */
export const isLoopbackAddress = (address: string | undefined): boolean => {
  if (address === undefined) {
    return false
  }
  const family = isIP(address)
  if (family === 0) {
    return false
  }

  try {
    return LOOPBACK.check(address, family === 4 ? 'ipv4' : 'ipv6')
  } catch {
    return false
  }
}
