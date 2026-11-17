import { describe, expect, it } from 'vitest'

import { formatFileSize } from '@/utils/file.utils'

describe('formatFileSize', () => {
  it.each([
    [512, '512 o'],
    [2048, '2 Ko'],
    [3481, '3,4 Ko'],
    [12 * 1024 * 1024, '12 Mo'],
    [3 * 1024 ** 3, '3 Go'],
  ])('%s octets donnent %s', (bytes, expected) => {
    expect(formatFileSize(bytes)).toBe(expected)
  })
})
