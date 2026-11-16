// -- Imports bibliothèques --
import { create, type StoreApi, type UseBoundStore } from 'zustand'

// -- Imports internes --
import type { AuthState, AuthUser } from '@/types/auth/auth.types'

export const useAuthStore: UseBoundStore<StoreApi<AuthState>> = create<AuthState>()(
  (set: StoreApi<AuthState>['setState']): AuthState => ({
    user: null,
    setUser: (user: AuthUser): void => set({ user }),
    clear: (): void => set({ user: null }),
  }),
)
