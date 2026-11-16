import { describe, expect, it } from 'vitest'

import { describeUserAgent } from '@/utils/userAgent.utils'

describe('describeUserAgent', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
      'Firefox',
      'Windows',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      'Safari',
      'iPhone',
    ],
    [
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36',
      'Chrome',
      'Ubuntu',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/129.0 Safari/537.36 Edg/129.0',
      'Edge',
      'Windows',
    ],
  ])('reconnaît %s', (userAgent: string, browser: string, system: string) => {
    expect(describeUserAgent(userAgent)).toEqual({ browser, system })
  })

  it('renvoie des valeurs nulles pour une chaîne absente ou inconnue', () => {
    expect(describeUserAgent(null)).toEqual({ browser: null, system: null })
    expect(describeUserAgent('curl/8.0')).toEqual({ browser: null, system: null })
  })
})
