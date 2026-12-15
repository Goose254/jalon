// -- Imports internes --
import i18n from '@/i18n'
import { ROUTES } from '@/router/constants'
import { useAuthStore } from '@/store/useAuthStore'
import type { ApiClientConfig, ApiClientParams } from '@/types/api/client.types'
import { rememberReturnTo } from '@/utils/returnTo.utils'

const API_BASE_URL: string = '/api'

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: 'application/json',
}

// Exigé par l'API sur toute requête qui modifie l'état : un formulaire d'un autre site ne peut pas l'envoyer.
const CSRF_HEADER: Record<string, string> = { 'X-Jalon-CSRF': '1' }
const SAFE_METHODS: readonly string[] = ['GET', 'HEAD']

/** Erreur levée quand l'API répond hors 2xx ; le message est toujours celui de l'interface. */
export class ApiClientError extends Error {
  status: number
  payload: unknown

  constructor(status: number, message: string, payload: unknown) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.payload = payload
  }
}

const messageForStatus = (status: number): string => {
  if (status === 401) {
    return i18n.t('errors.unauthorized')
  }
  if (status === 403) {
    return i18n.t('errors.forbidden')
  }
  if (status === 404) {
    return i18n.t('errors.notFound')
  }

  return i18n.t('errors.unknown')
}

const shouldStringifyBody = (body: unknown): boolean => {
  if (body === undefined || body === null || typeof body === 'string') {
    return false
  }

  return !(body instanceof FormData || body instanceof URLSearchParams || body instanceof Blob)
}

const buildUrl = (path: string, params?: ApiClientParams): string => {
  const query: URLSearchParams = new URLSearchParams()
  Object.entries(params ?? {}).forEach(([key, value]: [string, ApiClientParams[string]]): void => {
    if (Array.isArray(value)) {
      value.forEach((item: string): void => query.append(key, item))
    } else if (value !== undefined && value !== null) {
      query.set(key, String(value))
    }
  })

  const queryString: string = query.toString()
  const url: string = `${API_BASE_URL}${path}`

  return queryString ? `${url}${url.includes('?') ? '&' : '?'}${queryString}` : url
}

const parsePayload = async (response: Response): Promise<unknown> => {
  if (response.status === 204) {
    return null
  }

  const contentType: string = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    return (await response.text()) || null
  }

  return response.json()
}

/** Vrai pour le refus d'une session d'invité hors de sa surface : l'espace des membres n'est pas le sien. */
const isGuestOnly = (status: number, payload: unknown): boolean =>
  status === 403 &&
  typeof payload === 'object' &&
  payload !== null &&
  (payload as { reason?: unknown }).reason === 'guest_only'

// Un invité qui atteint l'espace des membres est mené au sien.
const redirectToGuestSpace = (): void => {
  if (!window.location.pathname.startsWith(ROUTES.guestHome)) {
    window.location.assign(ROUTES.guestHome)
  }
}

// Un 401 hors de la page de connexion renvoie vers celle-ci : la session a expiré ou n'existe pas. La page quittée est
// retenue pour la personne qui l'occupait, et reprise une fois reconnectée.
const redirectToSignIn = (): void => {
  if (window.location.pathname !== ROUTES.signIn) {
    rememberReturnTo(window.location, useAuthStore.getState().user?.id)
    window.location.assign(ROUTES.signIn)
  }
}

class ApiClient {
  async request<Payload = unknown>(path: string, config: ApiClientConfig = {}): Promise<Payload> {
    const {
      params,
      body,
      headers,
      redirectOnAuthError = true,
      credentials = 'include',
      ...requestInit
    }: ApiClientConfig = config

    const stringifyBody: boolean = shouldStringifyBody(body)
    const response: Response = await fetch(buildUrl(path, params), {
      ...requestInit,
      credentials,
      headers: {
        ...DEFAULT_HEADERS,
        ...(stringifyBody ? { 'Content-Type': 'application/json' } : {}),
        ...(SAFE_METHODS.includes((requestInit.method ?? 'GET').toUpperCase()) ? {} : CSRF_HEADER),
        ...headers,
      },
      body: stringifyBody ? JSON.stringify(body) : (body as BodyInit | null | undefined),
    })

    const payload: unknown = await parsePayload(response)

    if (!response.ok) {
      if (response.status === 401 && redirectOnAuthError) {
        redirectToSignIn()
      }
      if (isGuestOnly(response.status, payload)) {
        redirectToGuestSpace()
      }

      throw new ApiClientError(response.status, messageForStatus(response.status), payload)
    }

    return payload as Payload
  }

  get<Payload = unknown>(path: string, config?: Omit<ApiClientConfig, 'method'>): Promise<Payload> {
    return this.request<Payload>(path, { ...config, method: 'GET' })
  }

  post<Payload = unknown>(
    path: string,
    body?: unknown,
    config?: Omit<ApiClientConfig, 'method' | 'body'>,
  ): Promise<Payload> {
    return this.request<Payload>(path, { ...config, method: 'POST', body })
  }

  put<Payload = unknown>(
    path: string,
    body?: unknown,
    config?: Omit<ApiClientConfig, 'method' | 'body'>,
  ): Promise<Payload> {
    return this.request<Payload>(path, { ...config, method: 'PUT', body })
  }

  patch<Payload = unknown>(
    path: string,
    body?: unknown,
    config?: Omit<ApiClientConfig, 'method' | 'body'>,
  ): Promise<Payload> {
    return this.request<Payload>(path, { ...config, method: 'PATCH', body })
  }

  delete<Payload = unknown>(
    path: string,
    config?: Omit<ApiClientConfig, 'method'>,
  ): Promise<Payload> {
    return this.request<Payload>(path, { ...config, method: 'DELETE' })
  }
}

export const apiClient: ApiClient = new ApiClient()
