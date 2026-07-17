// Client Socket.IO — kết nối realtime tới Backend (namespace /ws).
// Theo API_CONTRACT mục 3: gửi JWT khi handshake, join/leave room theo imageId,
// lắng nghe annotation:created/updated/deleted + presence.
import { io, type Socket } from 'socket.io-client'
import { useRuntimeConfig } from '#imports'
import type { Annotation, PresenceUser } from '~/types'
import { useAuth } from './useAuth'

export interface SocketHandlers {
  onCreated?: (a: Annotation) => void
  onUpdated?: (a: Annotation) => void
  onDeleted?: (id: number) => void
  onPresence?: (users: PresenceUser[]) => void
}

export function useSocket() {
  const config = useRuntimeConfig()
  const { token } = useAuth()
  let socket: Socket | null = null

  function connect(imageId: number, handlers: SocketHandlers) {
    socket = io(`${config.public.wsBaseUrl}/ws`, {
      auth: { token: token.value },
      transports: ['websocket'],
    })

    socket.on('connect', () => socket?.emit('join', { imageId }))
    if (handlers.onCreated) socket.on('annotation:created', (p: { annotation: Annotation }) => handlers.onCreated!(p.annotation))
    if (handlers.onUpdated) socket.on('annotation:updated', (p: { annotation: Annotation }) => handlers.onUpdated!(p.annotation))
    if (handlers.onDeleted) socket.on('annotation:deleted', (p: { id: number }) => handlers.onDeleted!(p.id))
    if (handlers.onPresence) socket.on('presence', (p: { users: PresenceUser[] }) => handlers.onPresence!(p.users))

    return socket
  }

  function disconnect(imageId: number) {
    socket?.emit('leave', { imageId })
    socket?.disconnect()
    socket = null
  }

  return { connect, disconnect }
}
