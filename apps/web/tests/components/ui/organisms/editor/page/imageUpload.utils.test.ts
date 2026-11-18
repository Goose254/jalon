import { describe, expect, it } from 'vitest'

import { imageUploadErrorKey } from '@/components/ui/organisms/editor/page/imageUpload.utils'
import { ApiClientError } from '@/services/api/client'

describe('imageUploadErrorKey', () => {
  it('refuse un type avant tout envoi', () => {
    expect(imageUploadErrorKey({ kind: 'type' })).toBe('unsupported')
  })

  it("nomme la taille, la limite, les droits et l'archivage", () => {
    expect(imageUploadErrorKey({ kind: 'api', error: new ApiClientError(413, '', null) })).toBe(
      'tooLarge',
    )
    expect(
      imageUploadErrorKey({
        kind: 'api',
        error: new ApiClientError(409, '', { reason: 'page_attachment_limit' }),
      }),
    ).toBe('limit')
    expect(
      imageUploadErrorKey({
        kind: 'api',
        error: new ApiClientError(409, '', { reason: 'space_archived' }),
      }),
    ).toBe('archived')
    expect(imageUploadErrorKey({ kind: 'api', error: new ApiClientError(403, '', null) })).toBe(
      'forbidden',
    )
    expect(imageUploadErrorKey({ kind: 'api', error: new ApiClientError(500, '', null) })).toBe(
      'generic',
    )
  })
})
