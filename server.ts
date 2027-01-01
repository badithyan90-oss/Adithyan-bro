import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type {
  BoatState,
  ChatSignalMessage,
  ClientToServerMessage,
  FriendStatus,
  RemotePlayerState,
  RoomStateSnapshot,
  ServerToClientMessage,
} from './src/game/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const PLAYER_PALETTE = [
  0xf59e0b, // amber vest
  0x38bdf8, // sky blue vest
  0xf43f5e, // coral vest
  0xa78bfa, // violet vest
  0x34d399, // mint vest
  0xfb923c, // orange vest
];

const INITIAL_FRIENDS: Omit<FriendStatus, 'found' | 'foundBy'>[] = [
  { id: 'friend_rahul', name: 'രാഹുൽ', x: -94, z: -62, color: 0xef4444 },
  { id: 'friend_sana', name: 'സന', x: 108, z: -108, color: 0xec4899 },
  { id: 'friend_anu', name: 'അനു', x: -84, z: 114, color: 0x8b5cf6 },
];

const INITIAL_BOATS: BoatState[] = [
  { id: 'canoe_1', x: -4.2, z: 18, rotY: Math.PI, occupantId: null },
  { id: 'canoe_2', x: 4.4, z: -34, rotY: 0, occupantId: null },
];

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
  alive: boolean;
}

interface RoomState {
  roomCode: string;
  players: Map<string, RemotePlayerState>;
  clients: Map<string, ClientSession>;
  friends: FriendStatus[];
  boats: Map<string, BoatState>;
  victory: boolean;
  startedAt: number;
  completedAt: number | null;
  lastActiveAt: number;
  colorIndex: number;
}

const rooms = new Map<string, RoomState>();

function sanitizeRoomCode(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  return cleaned || 'JNG-849';
}

function sanitizeName(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .slice(0, 20);
  return cleaned || 'സർവേയർ';
}

function createRoom(roomCode: string): RoomState {
  const boats = new Map<string, BoatState>();
  for (const b of INITIAL_BOATS) {
    boats.set(b.id, { ...b });
  }
  return {
    roomCode,
    players: new Map(),
    clients: new Map(),
    friends: INITIAL_FRIENDS.map((f) => ({ ...f, found: false })),
    boats,
    victory: false,
    startedAt: Date.now(),
    completedAt: null,
    lastActiveAt: Date.now(),
    colorIndex: 0,
  };
}

function getOrCreateRoom(roomCode: string): RoomState {
  let room = rooms.get(roomCode);
  if (!room) {
    room = createRoom(roomCode);
    rooms.set(roomCode, room);
  }
  room.lastActiveAt = Date.now();
  return room;
}

function snapshotRoom(room: RoomState): RoomStateSnapshot {
  return {
    roomCode: room.roomCode,
    players: Array.from(room.players.values()),
    friends: room.friends.map((f) => ({ ...f })),
    boats: Array.from(room.boats.values()).map((b) => ({ ...b })),
    victory: room.victory,
    startedAt: room.startedAt,
    completedAt: room.completedAt,
  };
}

function sendJson(ws: WebSocket, payload: ServerToClientMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: RoomState, payload: ServerToClientMessage, excludePlayerId?: string) {
  const raw = JSON.stringify(payload);
  for (const [pid, client] of room.clients.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function leaveCurrentRoom(session: ClientSession) {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  if (!room) {
    session.roomCode = null;
    return;
  }

  // Free any boat occupied by this player
  for (const boat of room.boats.values()) {
    if (boat.occupantId === session.playerId) {
      boat.occupantId = null;
      broadcast(room, { type: 'boat:updated', boat: { ...boat } }, session.playerId);
    }
  }

  room.players.delete(session.playerId);
  room.clients.delete(session.playerId);
  broadcast(room, { type: 'player:left', playerId: session.playerId });
  session.roomCode = null;
  room.lastActiveAt = Date.now();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health & room stats endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // Active rooms list for joining online friends
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.players.size > 0)
      .map((r) => ({
        roomCode: r.roomCode,
        playerCount: r.players.size,
        foundCount: r.friends.filter((f) => f.found).length,
        totalFriends: r.friends.length,
      }));
    res.json({ rooms: list });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      return res.json({ roomCode: code, playerCount: 0, foundCount: 0, totalFriends: INITIAL_FRIENDS.length });
    }
    return res.json({
      roomCode: code,
      playerCount: room.players.size,
      foundCount: room.friends.filter((f) => f.found).length,
      totalFriends: room.friends.length,
    });
  });

  const server = http.createServer(app);

  // WebSocket server mounted on /ws on the same HTTP server (port 3000)
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      playerId: crypto.randomUUID(),
      roomCode: null,
      alive: true,
    };

    ws.on('pong', () => {
      session.alive = true;
    });

    ws.on('message', (data) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(data)) as ClientToServerMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid message format' });
        return;
      }

      if (msg.type === 'room:join') {
        leaveCurrentRoom(session);
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const name = sanitizeName(msg.name);
        const room = getOrCreateRoom(roomCode);

        const spawnAngle = (room.colorIndex % 6) * 1.05;
        const playerColor = PLAYER_PALETTE[room.colorIndex % PLAYER_PALETTE.length];
        room.colorIndex += 1;

        const player: RemotePlayerState = {
          id: session.playerId,
          name,
          color: playerColor,
          x: 20 + Math.cos(spawnAngle) * 2.6,
          y: 0,
          z: 22 + Math.sin(spawnAngle) * 2.6,
          rotY: Math.PI,
          inBoat: false,
          boatId: null,
          health: 100,
          rescuedCount: 0,
          posture: 'stand',
          isGhost: false,
          isCaptured: false,
          micOn: false,
        };

        session.roomCode = roomCode;
        room.players.set(session.playerId, player);
        room.clients.set(session.playerId, session);

        sendJson(ws, {
          type: 'room:welcome',
          playerId: session.playerId,
          state: snapshotRoom(room),
        });
        broadcast(room, { type: 'player:joined', player }, session.playerId);
        return;
      }

      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const player = room.players.get(session.playerId);
      if (!player) return;
      room.lastActiveAt = Date.now();

      switch (msg.type) {
        case 'player:move': {
          if (
            !Number.isFinite(msg.x) ||
            !Number.isFinite(msg.y) ||
            !Number.isFinite(msg.z) ||
            !Number.isFinite(msg.rotY)
          ) {
            return;
          }
          player.x = clamp(msg.x, -195, 195);
          player.y = clamp(msg.y, -3, 45);
          player.z = clamp(msg.z, -195, 195);
          player.rotY = msg.rotY;
          player.health = clamp(Number.isFinite(msg.health) ? msg.health : player.health, 0, 100);
          player.inBoat = Boolean(msg.inBoat);
          player.boatId = msg.inBoat && msg.boatId ? String(msg.boatId) : null;
          if (msg.posture === 'stand' || msg.posture === 'crouch' || msg.posture === 'sit' || msg.posture === 'lie') {
            player.posture = msg.posture;
          }
          if (typeof msg.isGhost === 'boolean') {
            player.isGhost = msg.isGhost;
          }
          if (typeof msg.isCaptured === 'boolean') {
            player.isCaptured = msg.isCaptured;
          }

          if (player.inBoat && player.boatId) {
            const boat = room.boats.get(player.boatId);
            if (boat && boat.occupantId === session.playerId) {
              boat.x = clamp(player.x, -18, 18);
              boat.z = clamp(player.z, -166, 178);
              boat.rotY = player.rotY;
              broadcast(room, { type: 'boat:updated', boat: { ...boat } }, session.playerId);
            }
          }

          broadcast(room, { type: 'player:updated', player: { ...player } }, session.playerId);
          break;
        }

        case 'boat:board': {
          const boat = room.boats.get(String(msg.boatId));
          if (!boat) return;
          if (boat.occupantId && boat.occupantId !== session.playerId) {
            sendJson(ws, { type: 'error', message: 'ഈ തോണിയിൽ മറ്റൊരു കളിക്കാരനുണ്ട്.' });
            return;
          }
          // Release any other boat
          for (const other of room.boats.values()) {
            if (other.occupantId === session.playerId && other.id !== boat.id) {
              other.occupantId = null;
              broadcast(room, { type: 'boat:updated', boat: { ...other } });
            }
          }
          boat.occupantId = session.playerId;
          player.inBoat = true;
          player.boatId = boat.id;
          broadcast(room, { type: 'boat:updated', boat: { ...boat } });
          broadcast(room, { type: 'player:updated', player: { ...player } });
          break;
        }

        case 'boat:exit': {
          const boat = room.boats.get(String(msg.boatId));
          if (boat && boat.occupantId === session.playerId) {
            boat.occupantId = null;
            if (Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
              boat.x = clamp(msg.x, -18, 18);
              boat.z = clamp(msg.z, -166, 178);
            }
            if (Number.isFinite(msg.rotY)) boat.rotY = msg.rotY;
            broadcast(room, { type: 'boat:updated', boat: { ...boat } });
          }
          player.inBoat = false;
          player.boatId = null;
          broadcast(room, { type: 'player:updated', player: { ...player } });
          break;
        }

        case 'friend:rescue': {
          const friend = room.friends.find((f) => f.id === msg.friendId);
          if (!friend || friend.found) return; // Idempotent guard
          const dist = Math.hypot(player.x - friend.x, player.z - friend.z);
          if (dist > 10.5) return; // Server proximity check

          friend.found = true;
          friend.foundBy = player.name;
          player.rescuedCount += 1;

          const allFound = room.friends.every((f) => f.found);
          if (allFound && !room.victory) {
            room.victory = true;
            room.completedAt = Date.now();
          }

          broadcast(room, {
            type: 'friend:rescued',
            friend: { ...friend },
            rescuerName: player.name,
            victory: room.victory,
            completedAt: room.completedAt,
          });
          broadcast(room, { type: 'player:updated', player: { ...player } });
          break;
        }

        case 'cage:rescue': {
          const target = room.players.get(String(msg.targetId));
          if (!target || !target.isCaptured) return;
          target.isCaptured = false;
          broadcast(room, {
            type: 'cage:rescued',
            targetId: target.id,
            rescuerName: player.name,
          });
          broadcast(room, { type: 'player:updated', player: { ...target } });
          break;
        }

        case 'player:signal': {
          const text = String(msg.text || '').trim().slice(0, 160);
          if (!text) return;
          const now = Date.now();
          player.signalText = text;
          player.signalAt = now;
          const signalMsg: ChatSignalMessage = {
            id: crypto.randomUUID(),
            senderName: player.name,
            senderColor: player.color,
            text,
            timestamp: now,
          };
          broadcast(room, {
            type: 'player:signal',
            message: signalMsg,
            playerId: session.playerId,
          });
          break;
        }

        case 'voice:status': {
          player.micOn = Boolean(msg.micOn);
          broadcast(room, { type: 'player:updated', player: { ...player } }, session.playerId);
          break;
        }

        case 'voice:signal': {
          const targetId = String(msg.targetId || '');
          const targetClient = room.clients.get(targetId);
          if (!targetClient) return;
          sendJson(targetClient.ws, {
            type: 'voice:signal',
            fromId: session.playerId,
            signalType: msg.signalType,
            data: msg.data,
          });
          break;
        }

        case 'room:reset': {
          room.friends = INITIAL_FRIENDS.map((f) => ({ ...f, found: false }));
          room.victory = false;
          room.startedAt = Date.now();
          room.completedAt = null;
          room.boats.clear();
          for (const b of INITIAL_BOATS) {
            room.boats.set(b.id, { ...b });
          }
          let idx = 0;
          for (const p of room.players.values()) {
            const ang = (idx % 6) * 1.05;
            p.x = 20 + Math.cos(ang) * 2.6;
            p.y = 0;
            p.z = 22 + Math.sin(ang) * 2.6;
            p.inBoat = false;
            p.boatId = null;
            p.health = 100;
            p.rescuedCount = 0;
            p.posture = 'stand';
            p.isGhost = false;
            idx += 1;
          }
          broadcast(room, { type: 'room:reset', state: snapshotRoom(room) });
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(session);
    });

    ws.on('error', () => {
      leaveCurrentRoom(session);
    });
  });

  // Heartbeat keepalive & stale room cleanup
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const session of room.clients.values()) {
        if (!session.alive) {
          session.ws.terminate();
          leaveCurrentRoom(session);
          continue;
        }
        session.alive = false;
        session.ws.ping();
      }
    }
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (room.clients.size === 0 && now - room.lastActiveAt > 10 * 60 * 1000) {
        rooms.delete(code);
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  // Frontend serving: Vite middleware in dev, dist/ static in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Jungle Rescue 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
