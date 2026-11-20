// -- Imports internes --
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import { DEFAULT_SSO_LABEL } from '@/schemas/auth/login.schemas'

/** Libellé du fournisseur de la connexion unique, repris par les boutons ; GitLab tant qu'il est inconnu. */
export const useSsoLabel = (): string => useAuthMethods().data?.ssoLabel ?? DEFAULT_SSO_LABEL
