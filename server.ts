import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { DEFAULT_RULES, EMPTY_INPUT } from './src/game/constants';
import { createWorldState, stepWorld } from './src/game/engine';
import type {
  ClientWsMessage,
  GameRulesConfig,
  LobbyPlayerInfo,
  MonsterId,
  PlayerInput,
  RoomStatePayload,
  ServerWsMessage,
  WorldState,
} from './src/game/types';

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface GameRoom {
  code: string;
  hostId: string;
  stageIndex: number;
  rules: GameRulesConfig;
  phase: 'lobby' | 'playing' | 'paused' | 'victory' | 'gameover';
  players: Map<string, LobbyPlayerInfo>;
  inputs: Record<string, PlayerInput>;
  world: WorldState | null;
  tickInterval: ReturnType<typeof setInterval> | null;
  lastTickMs: number;
}

const PORT = Number(process.env.PORT || 3000);
const rooms = new Map<string, GameRoom>();
const clients = new Map<string, ConnectedClient>();
let clientCounter = 1;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function sendMsg(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sanitizeRules(input?: Partial<GameRulesConfig>): GameRulesConfig {
  const matchType =
    input?.matchType === 'blitz' || input?.matchType === 'grudge' ? input.matchType : 'tour';
  const difficulty =
    input?.difficulty === 'easy' || input?.difficulty === 'hard' ? input.difficulty : 'medium';
  const damageFriends = matchType === 'grudge' ? true : Boolean(input?.damageFriends);
  const buildingTheme =
    input?.buildingTheme === 'brick' ||
    input?.buildingTheme === 'glass' ||
    input?.buildingTheme === 'neon' ||
    input?.buildingTheme === 'titanium' ||
    input?.buildingTheme === 'sandstone'
      ? input.buildingTheme
      : 'city';
  const buildingHeight =
    input?.buildingHeight === 'lowrise' || input?.buildingHeight === 'skyscrapers'
      ? input.buildingHeight
      : 'standard';
  return { matchType, difficulty, damageFriends, buildingTheme, buildingHeight };
}

function broadcastRoomState(room: GameRoom): void {
  const payload: RoomStatePayload = {
    roomCode: room.code,
    hostId: room.hostId,
    stageIndex: room.stageIndex,
    rules: room.rules,
    phase: room.phase,
    players: Array.from(room.players.values()).sort((a, b) => a.slot - b.slot),
  };
  for (const player of room.players.values()) {
    const c = clients.get(player.clientId);
    if (c) sendMsg(c.ws, { type: 'room_state', room: payload });
  }
}

function broadcastWorldSnapshot(room: GameRoom): void {
  if (!room.world) return;
  for (const player of room.players.values()) {
    const c = clients.get(player.clientId);
    if (c) sendMsg(c.ws, { type: 'world_snapshot', world: room.world });
  }
}

function stopRoomLoop(room: GameRoom): void {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
}

function startRoomMatch(room: GameRoom, carryScores?: Record<string, number>): void {
  stopRoomLoop(room);
  const seeds = Array.from(room.players.values())
    .sort((a, b) => a.slot - b.slot)
    .map((p) => ({
      id: p.clientId,
      slot: p.slot,
      name: p.name,
      monsterId: p.monsterId,
      modelStyle: p.modelStyle ?? 'classic',
      customColor: p.customColor,
    }));

  room.world = createWorldState(room.stageIndex, seeds, carryScores, room.rules);
  room.phase = 'playing';
  room.lastTickMs = Date.now();
  broadcastRoomState(room);
  broadcastWorldSnapshot(room);

  room.tickInterval = setInterval(() => {
    if (!room.world || room.phase !== 'playing') return;
    const now = Date.now();
    const dt = Math.min(0.05, (now - room.lastTickMs) / 1000);
    room.lastTickMs = now;

    stepWorld(room.world, room.inputs, dt);

    // Clear one-shot edge triggers after server step consumes them
    for (const id of Object.keys(room.inputs)) {
      const inp = room.inputs[id];
      inp.jumpPressed = false;
      inp.attackPressed = false;
      inp.specialPressed = false;
    }

    if (room.world.status === 'victory') {
      room.phase = 'victory';
      stopRoomLoop(room);
      broadcastRoomState(room);
    } else if (room.world.status === 'gameover') {
      room.phase = 'gameover';
      stopRoomLoop(room);
      broadcastRoomState(room);
    }
    broadcastWorldSnapshot(room);
  }, 1000 / 30);
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  delete room.inputs[client.id];

  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    return;
  }

  // Reassign slots and host if needed
  const remaining = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
  remaining.forEach((p, idx) => {
    p.slot = idx;
  });
  if (room.hostId === client.id) {
    room.hostId = remaining[0].clientId;
  }
  broadcastRoomState(room);
}

async function bootstrap(): Promise<void> {
  const app = express();
  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({
      roomCode: room.code,
      playerCount: room.players.size,
      phase: room.phase,
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `c_${clientCounter++}`;
    const client: ConnectedClient = { id: clientId, ws, roomCode: null };
    clients.set(clientId, client);
    sendMsg(ws, { type: 'welcome', clientId });

    ws.on('message', (raw) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'create_room') {
        removeClientFromRoom(client);
        const code = generateRoomCode();
        const room: GameRoom = {
          code,
          hostId: clientId,
          stageIndex: Math.max(0, Math.min(3, msg.stageIndex || 0)),
          rules: sanitizeRules(msg.rules ?? DEFAULT_RULES),
          phase: 'lobby',
          players: new Map(),
          inputs: {},
          world: null,
          tickInterval: null,
          lastTickMs: Date.now(),
        };
        room.players.set(clientId, {
          clientId,
          name: (msg.name || 'Player 1').slice(0, 14),
          monsterId: msg.monsterId || 'george',
          modelStyle: msg.modelStyle ?? 'classic',
          customColor: msg.customColor,
          slot: 0,
          ready: true,
        });
        room.inputs[clientId] = { ...EMPTY_INPUT };
        rooms.set(code, room);
        client.roomCode = code;
        broadcastRoomState(room);
      } else if (msg.type === 'join_room') {
        const code = (msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'error', message: `Room ${code} not found.` });
          return;
        }
        if (room.players.size >= 3) {
          sendMsg(ws, { type: 'error', message: 'Room is full (max 3 monsters).' });
          return;
        }
        removeClientFromRoom(client);
        const slot = room.players.size;
        const safeMonster: MonsterId = msg.monsterId || 'lizzie';
        room.players.set(clientId, {
          clientId,
          name: (msg.name || `Player ${slot + 1}`).slice(0, 14),
          monsterId: safeMonster,
          modelStyle: msg.modelStyle ?? 'classic',
          customColor: msg.customColor,
          slot,
          ready: true,
        });
        room.inputs[clientId] = { ...EMPTY_INPUT };
        client.roomCode = code;
        broadcastRoomState(room);
        if (room.phase === 'playing' && room.world) {
          // Drop-in join if match already running!
          startRoomMatch(room);
        }
      } else if (msg.type === 'update_lobby') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(clientId);
        if (!player) return;
        if (msg.monsterId) player.monsterId = msg.monsterId;
        if (msg.modelStyle) player.modelStyle = msg.modelStyle;
        if (msg.customColor !== undefined) player.customColor = msg.customColor || undefined;
        if (typeof msg.ready === 'boolean') player.ready = msg.ready;
        if (typeof msg.stageIndex === 'number' && room.hostId === clientId) {
          room.stageIndex = Math.max(0, Math.min(3, msg.stageIndex));
        }
        if (msg.rules && room.hostId === clientId) {
          room.rules = sanitizeRules({ ...room.rules, ...msg.rules });
        }
        broadcastRoomState(room);
      } else if (msg.type === 'start_match') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.hostId !== clientId) return;
        startRoomMatch(room);
      } else if (msg.type === 'input') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || !room.inputs[clientId]) return;
        const prev = room.inputs[clientId];
        room.inputs[clientId] = {
          ...msg.input,
          // Preserve edge-pressed flags until next server tick consumes them
          jumpPressed: prev.jumpPressed || msg.input.jumpPressed,
          attackPressed: prev.attackPressed || msg.input.attackPressed,
          specialPressed: prev.specialPressed || msg.input.specialPressed,
        };
      } else if (msg.type === 'pause_toggle') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        if (room.phase === 'playing') {
          room.phase = 'paused';
          broadcastRoomState(room);
        } else if (room.phase === 'paused') {
          room.phase = 'playing';
          room.lastTickMs = Date.now();
          broadcastRoomState(room);
        }
      } else if (msg.type === 'restart_stage') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.hostId !== clientId) return;
        if (typeof msg.stageIndex === 'number') {
          room.stageIndex = Math.max(0, Math.min(3, msg.stageIndex));
        }
        const carryScores: Record<string, number> = {};
        if (room.world && msg.stageIndex !== undefined && msg.stageIndex > 0) {
          for (const p of room.world.players) {
            carryScores[p.id] = p.score;
          }
        }
        startRoomMatch(room, Object.keys(carryScores).length > 0 ? carryScores : undefined);
      } else if (msg.type === 'leave_room') {
        removeClientFromRoom(client);
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
      clients.delete(clientId);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
