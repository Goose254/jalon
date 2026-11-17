import { describe, expect, it } from 'vitest'

import {
  AddressRefusal,
  checkAddress,
  isInternalAddress,
} from '../../../src/gitlab/client/address-policy.js'
import { policyOf } from '../../../src/gitlab/client/gitlab-policy.js'

const PRODUCTION = { requireHttps: true, allowPrivateNetworks: false }

const refusal = (raw: string, policy = PRODUCTION): string | null => {
  try {
    checkAddress(raw, policy)

    return null
  } catch (error) {
    return error instanceof AddressRefusal ? error.code : 'other'
  }
}

describe('politique d adresse des connexions GitLab', () => {
  it('reconnaît les adresses de boucle locale, de lien local et privées', () => {
    for (const address of [
      '127.0.0.1',
      '127.8.8.8',
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::',
      'fe80::1',
      'fd00::1',
      'fc00::1',
      '::ffff:10.0.0.1',
      '[::1]',
    ]) {
      expect(isInternalAddress(address), address).toBe(true)
    }
    for (const address of [
      '8.8.8.8',
      '172.32.0.1',
      '192.169.0.1',
      '2001:db8::1',
      'gitlab.example.com',
    ]) {
      expect(isInternalAddress(address), address).toBe(false)
    }
  })

  it('en production exige https et refuse les réseaux internes, sauf autorisation', () => {
    expect(refusal('https://gitlab.example.com')).toBeNull()
    expect(refusal('https://gitlab.example.com/gitlab')).toBeNull()
    expect(refusal('http://gitlab.example.com')).toBe('https_required')
    expect(refusal('https://localhost')).toBe('private_network')
    expect(refusal('https://gitlab.localhost')).toBe('private_network')
    expect(refusal('https://127.0.0.1:8443')).toBe('private_network')
    expect(refusal('https://10.1.2.3')).toBe('private_network')
    expect(refusal('https://[::1]')).toBe('private_network')
    expect(refusal('https://169.254.169.254')).toBe('private_network')
    expect(
      refusal('https://10.1.2.3', { requireHttps: true, allowPrivateNetworks: true }),
    ).toBeNull()
  })

  it('refuse ce qui n est pas une adresse de serveur', () => {
    for (const raw of [
      'ftp://gitlab.example.com',
      'gitlab.example.com',
      'https://user:pass@gitlab.example.com',
      'https://gitlab.example.com?x=1',
      'https://gitlab.example.com#x',
      '',
    ]) {
      expect(refusal(raw, { requireHttps: false, allowPrivateNetworks: true }), raw).toBe(
        'invalid_address',
      )
    }
  })

  it('hors production accepte http et les réseaux privés ; la variable décide en production', () => {
    expect(policyOf({ NODE_ENV: 'development', GITLAB_ALLOW_PRIVATE_NETWORKS: undefined })).toEqual(
      {
        requireHttps: false,
        allowPrivateNetworks: true,
      },
    )
    expect(policyOf({ NODE_ENV: 'production', GITLAB_ALLOW_PRIVATE_NETWORKS: undefined })).toEqual({
      requireHttps: true,
      allowPrivateNetworks: false,
    })
    expect(policyOf({ NODE_ENV: 'production', GITLAB_ALLOW_PRIVATE_NETWORKS: true })).toEqual({
      requireHttps: true,
      allowPrivateNetworks: true,
    })
    expect(
      policyOf({ NODE_ENV: 'development', GITLAB_ALLOW_PRIVATE_NETWORKS: false })
        .allowPrivateNetworks,
    ).toBe(false)
  })
})
