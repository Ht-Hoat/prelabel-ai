import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// Socket.IO Gateway theo API_CONTRACT mục 3.
// - namespace /ws
// - Auth JWT khi handshake (KHÔNG để ngỏ như bản gốc của anh Luận).
// - room = image:<imageId>; broadcast annotation:created/updated/deleted + presence.
@WebSocketGateway({
  namespace: '/ws',
  cors: { origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',') },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  // Theo dõi user đang ở trong từng room ảnh, để tính presence.
  // roomName -> Map<socketId, {id, fullName}>
  private presence = new Map<string, Map<string, { id: number; fullName: string }>>();

  constructor(private readonly jwt: JwtService) {}

  // Verify JWT ngay khi client kết nối. Token lấy từ handshake.auth.token.
  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        (client.handshake.headers.authorization ?? '').replace('Bearer ', '');
      if (!token) throw new Error('Thiếu token');
      const payload = await this.jwt.verifyAsync(token, {
        secret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
      });
      // Gắn thông tin user vào socket để dùng khi join room.
      client.data.user = {
        id: payload.sub,
        fullName: payload.fullName ?? payload.email ?? `user#${payload.sub}`,
      };
    } catch (err) {
      this.logger.warn(`WS từ chối kết nối: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    // Rời tất cả room đang giữ presence và phát lại presence.
    for (const [room, members] of this.presence.entries()) {
      if (members.delete(client.id)) {
        this.emitPresence(room);
      }
    }
  }

  private roomName(imageId: number | string) {
    return `image:${imageId}`;
  }

  private emitPresence(room: string) {
    const members = this.presence.get(room);
    const users = members ? Array.from(members.values()) : [];
    this.server.to(room).emit('presence', { users });
  }

  @SubscribeMessage('join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { imageId: number },
  ) {
    const room = this.roomName(body.imageId);
    client.join(room);
    if (!this.presence.has(room)) this.presence.set(room, new Map());
    this.presence.get(room)!.set(client.id, client.data.user);
    this.emitPresence(room);
  }

  @SubscribeMessage('leave')
  handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { imageId: number },
  ) {
    const room = this.roomName(body.imageId);
    client.leave(room);
    this.presence.get(room)?.delete(client.id);
    this.emitPresence(room);
  }

  // === Được gọi từ AnnotationService để phát thay đổi cho mọi người trong room ===
  broadcastCreated(imageId: number, annotation: any) {
    this.server.to(this.roomName(imageId)).emit('annotation:created', { annotation });
  }

  broadcastUpdated(imageId: number, annotation: any) {
    this.server.to(this.roomName(imageId)).emit('annotation:updated', { annotation });
  }

  broadcastDeleted(imageId: number, id: number) {
    this.server.to(this.roomName(imageId)).emit('annotation:deleted', { id });
  }
}
