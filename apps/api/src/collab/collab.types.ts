// -- Imports bibliothèques --
import type { Connection } from '@hocuspocus/server'
import type { AvatarRef } from '@jalon/shared'
import type { WebSocket } from 'ws'

/** Ce que l'authentification d'une connexion ajoute à son contexte : l'identité que le serveur impose. */
export type CollabContext = {
  userId: string
  sessionId: string
  displayName: string
  /** Avatar de la personne, montré avec son curseur ; absent, ses initiales. */
  avatar?: AvatarRef
  color: string
  /** Numéro de la dernière annonce de révocation vue avant l'évaluation des droits de la connexion. */
  sequence: number
}

/**
 * Contexte d'une écriture du serveur (REST, import) : le compte au nom duquel le contenu change, absent quand aucun
 * compte ne répond de l'écriture. `silent` écarte l'écriture du suivi des modifications à versionner (la reprise
 * d'une version).
 */
export type CollabWriteContext = { userId?: string; direct: true; silent?: boolean }

/** Une socket ouverte sur `/collab`, authentifiée par son cookie de session, qui ne porte qu'une page. */
export type LiveSocket = {
  ws: WebSocket
  socketId: string | null
  userId: string
  sessionId: string
  pageId: string | null
  /** Retire les connexions de la socket de leurs documents sans attendre la fin de la poignée de main de fermeture. */
  detach: (code: number, reason: string) => void
}

/** Une connexion établie sur une page : de quoi la réévaluer, la rétrograder et la fermer. */
export type LiveConnection = {
  connection: Connection
  socket: LiveSocket
  userId: string
  sessionId: string
  pageId: string
  readOnly: boolean
  closing: boolean
}

/** Refus levé dans un hook : Hocuspocus ferme alors la connexion avec ce code et ce motif. */
export type Refusal = { code: number; reason: string }
