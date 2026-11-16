import { describe, expect, it } from 'vitest'

import { isLoopbackAddress } from '../../../src/security/loopback.js'

describe('isLoopbackAddress', () => {
  it.each([
    '127.0.0.1',
    '127.1.2.3',
    '127.255.255.255',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:127.9.9.9',
  ])('accepte %s', (address) => {
    expect(isLoopbackAddress(address)).toBe(true)
  })

  it.each([
    undefined,
    '',
    'localhost',
    '10.0.0.5',
    '172.18.0.3',
    '192.168.1.10',
    '126.255.255.255',
    '128.0.0.1',
    '::',
    '::2',
    '::ffff:10.0.0.5',
    '2001:db8::1',
    '127.0.0.1, 10.0.0.5',
    '127.0.0.1\n',
    '0:0:0:0:0:0:0:2',
  ])('refuse %s', (address) => {
    expect(isLoopbackAddress(address)).toBe(false)
  })
})
