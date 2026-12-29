import { createContext, useContext } from 'react'

export interface Session {
  cloud: boolean
  online: boolean
  pending: number
  syncing: boolean
  syncError: string
  sync: () => void
  signOut: () => void
}
export const SessionCtx = createContext<Session>(null!)
export const useSession = () => useContext(SessionCtx)
