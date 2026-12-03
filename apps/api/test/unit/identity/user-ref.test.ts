import { describe, expect, it } from 'vitest'

import { avatarOf, toUserRef } from '../../../src/identity/user-ref.js'
import { toActor as toWebhookActor } from '../../../src/webhooks/webhook-payload.js'

const columns = {
  avatarKind: 'initials',
  avatarColor: null,
  avatarPreset: null,
  avatarVersion: 0,
}

describe("référence de compte : l'avatar", () => {
  it('initiales avec ou sans couleur, image intégrée, image déposée', () => {
    expect(avatarOf(columns)).toEqual({ kind: 'initials' })
    expect(avatarOf({ ...columns, avatarColor: 'ok' })).toEqual({ kind: 'initials', color: 'ok' })
    expect(avatarOf({ ...columns, avatarKind: 'preset', avatarPreset: 'orbit' })).toEqual({
      kind: 'preset',
      preset: 'orbit',
    })
    expect(avatarOf({ ...columns, avatarKind: 'image', avatarVersion: 4 })).toEqual({
      kind: 'image',
      version: 4,
    })
  })

  it("retombe sur les initiales quand l'image intégrée ou la couleur n'est plus dans la liste fermée", () => {
    expect(avatarOf({ ...columns, avatarKind: 'preset', avatarPreset: 'retiree' })).toEqual({
      kind: 'initials',
    })
    expect(avatarOf({ ...columns, avatarColor: '#ff0000' })).toEqual({ kind: 'initials' })
  })

  it("un compte de service garde l'avatar de l'application, quoi que la base porte", () => {
    const ref = toUserRef({
      id: 'sa',
      displayName: 'Robot',
      kind: 'service_account',
      ...columns,
      avatarKind: 'image',
      avatarVersion: 2,
    })

    expect(ref.avatar).toEqual({ kind: 'initials' })
  })

  it("les événements sortants ne portent ni avatar ni adresse d'image", () => {
    const actor = toWebhookActor(
      { id: 'u1' } as never,
      { kind: 'person', displayName: 'Camille', avatar: { kind: 'image', version: 1 } } as never,
    )

    expect(Object.keys(actor ?? {}).sort()).toEqual(['displayName', 'id', 'kind'])
  })
})
