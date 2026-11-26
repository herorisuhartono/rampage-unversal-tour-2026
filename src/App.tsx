import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ModelCustomizerModal } from './components/ModelCustomizerModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { gameAudio } from './game/audio';
import { DEFAULT_RULES, EMPTY_INPUT, MONSTER_ROSTER } from './game/constants';
import { createWorldState, stepWorld } from './game/engine';
import { CITIES } from './game/levels';
import { WorldRenderer } from './game/renderer';
import type {
  ClientWsMessage,
  GameMode,
  GamePhase,
  GameRulesConfig,
  MatchType,
  MonsterId,
  MonsterModelStyle,
  PlayerInput,
  PlayerState,
  RoomStatePayload,
  RunSummary,
  ServerWsMessage,
  WorldState,
} from './game/types';

const BEST_SCORE_KEY = 'monster_crash_best_score';
const HIGHEST_STAGE_KEY = 'monster_crash_highest_stage';

function readStoredInt(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredInt(key: string, val: number): void {
  try {
    window.localStorage.setItem(key, String(Math.round(val)));
  } catch {
    // Ignore storage quota issues
  }
}

function clonePlayersForHud(players: PlayerState[]): PlayerState[] {
  return players.map((p) => ({ ...p }));
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);

  const [mode, setMode] = useState<GameMode>('solo');
  const [phase, setPhase] = useState<GamePhase>('title');
  const [rules, setRules] = useState<GameRulesConfig>(DEFAULT_RULES);
  const [p1Monster, setP1Monster] = useState<MonsterId>('george');
  const [p1ModelStyle, setP1ModelStyle] = useState<MonsterModelStyle>('classic');
  const [p1CustomColor, setP1CustomColor] = useState('');
  const [p2Monster, setP2Monster] = useState<MonsterId>('lizzie');
  const [p2ModelStyle, setP2ModelStyle] = useState<MonsterModelStyle>('classic');
  const [p2CustomColor, setP2CustomColor] = useState('');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [highestReachedStage, setHighestReachedStage] = useState(() =>
    readStoredInt(HIGHEST_STAGE_KEY, 0)
  );
  const [muted, setMuted] = useState(false);

  // HUD synced snapshots (throttled, never 60Hz React renders)
  const [hudPlayers, setHudPlayers] = useState<PlayerState[]>([]);
  const [hudDestructionPct, setHudDestructionPct] = useState(0);
  const [hudCityName, setHudCityName] = useState(CITIES[0].name);
  const [hudStageIdx, setHudStageIdx] = useState(0);
  const [hudMatchType, setHudMatchType] = useState<MatchType>('tour');
  const [hudTimeRemaining, setHudTimeRemaining] = useState<number | null>(null);
  const [hudNewsTimer, setHudNewsTimer] = useState(0);
  const [hudNewsHeadline, setHudNewsHeadline] = useState(CITIES[0].newsHeadline);
  const [hudNewsBody, setHudNewsBody] = useState(CITIES[0].newsBody);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  // Online multiplayer state
  const [onlineName, setOnlineName] = useState('KaijuOne');
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [localClientId, setLocalClientId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // Mutable simulation refs so rAF loop never triggers React re-mounts
  const modeRef = useRef<GameMode>(mode);
  const phaseRef = useRef<GamePhase>(phase);
  const rulesRef = useRef<GameRulesConfig>(rules);
  const stageIndexRef = useRef<number>(stageIndex);
  const p1MonsterRef = useRef<MonsterId>(p1Monster);
  const p1ModelStyleRef = useRef<MonsterModelStyle>(p1ModelStyle);
  const p1CustomColorRef = useRef<string>(p1CustomColor);
  const p2MonsterRef = useRef<MonsterId>(p2Monster);
  const p2ModelStyleRef = useRef<MonsterModelStyle>(p2ModelStyle);
  const p2CustomColorRef = useRef<string>(p2CustomColor);
  const roomStateRef = useRef<RoomStatePayload | null>(roomState);
  const localClientIdRef = useRef<string | null>(localClientId);
  const bestScoreRef = useRef<number>(readStoredInt(BEST_SCORE_KEY, 0));

  modeRef.current = mode;
  phaseRef.current = phase;
  rulesRef.current = rules;
  stageIndexRef.current = stageIndex;
  p1MonsterRef.current = p1Monster;
  p1ModelStyleRef.current = p1ModelStyle;
  p1CustomColorRef.current = p1CustomColor;
  p2MonsterRef.current = p2Monster;
  p2ModelStyleRef.current = p2ModelStyle;
  p2CustomColorRef.current = p2CustomColor;
  roomStateRef.current = roomState;
  localClientIdRef.current = localClientId;

  const worldRef = useRef<WorldState>(
    createWorldState(0, [
      { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'george' },
      { id: 'p2', slot: 1, name: 'Player 2', monsterId: 'lizzie' },
    ])
  );
  const heldKeysRef = useRef<Set<string>>(new Set());
  const justPressedRef = useRef<Set<string>>(new Set());
  const mouseAttackQueuedRef = useRef(false);
  const hitstopTimerRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const lastHudSignatureRef = useRef('');
  const lastOnlineInputSentMsRef = useRef(0);
  const endBeatTimerRef = useRef<number | null>(null);

  // Keep body[data-state] synced with state machine
  useEffect(() => {
    const mapped =
      phase === 'victory' || phase === 'gameover'
        ? 'gameover'
        : phase;
    document.body.dataset.state = mapped;
  }, [phase]);

  const sendWs = useCallback((msg: ClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const syncHudFromWorld = useCallback((w: WorldState, force = false) => {
    const blitzSec = w.timeRemaining !== null ? Math.ceil(w.timeRemaining) : -1;
    const newsActive = w.newsTimer > 0 ? 1 : 0;
    const sig = `${w.stageIndex}|${w.rules.matchType}|${blitzSec}|${newsActive}|${w.destructionPct}|${w.players
      .map((p) => `${p.id}:${Math.round(p.hp)}:${Math.round(p.rage)}:${Math.round(p.score)}:${p.combo}:${p.alive}:${Math.ceil(p.respawnTimer)}`)
      .join(',')}`;
    if (!force && sig === lastHudSignatureRef.current) return;
    lastHudSignatureRef.current = sig;
    setHudPlayers(clonePlayersForHud(w.players));
    setHudDestructionPct(w.destructionPct);
    setHudCityName(w.city.name);
    setHudStageIdx(w.stageIndex);
    setHudMatchType(w.rules.matchType);
    setHudTimeRemaining(w.timeRemaining);
    setHudNewsTimer(w.newsTimer);
    setHudNewsHeadline(w.city.newsHeadline);
    setHudNewsBody(w.city.newsBody);
  }, []);

  const finalizeRunSummary = useCallback((w: WorldState, status: 'victory' | 'gameover') => {
    const totalScore = w.players.reduce((sum, p) => sum + p.score, 0);
    if (totalScore > bestScoreRef.current) {
      bestScoreRef.current = totalScore;
      writeStoredInt(BEST_SCORE_KEY, totalScore);
    }
    if (status === 'victory' && w.rules.matchType !== 'grudge') {
      const unlocked = Math.min(CITIES.length - 1, w.stageIndex + 1);
      setHighestReachedStage((prev) => {
        const next = Math.max(prev, unlocked);
        writeStoredInt(HIGHEST_STAGE_KEY, next);
        return next;
      });
    }
    const winnerPlayer = w.winnerPlayerId
      ? w.players.find((p) => p.id === w.winnerPlayerId)
      : undefined;
    const winnerName = winnerPlayer
      ? `${winnerPlayer.name} (${MONSTER_ROSTER[winnerPlayer.monsterId].name})`
      : undefined;

    setSummary({
      status,
      matchType: w.rules.matchType,
      stageIndex: w.stageIndex,
      cityName: w.city.name,
      destructionPct: w.destructionPct,
      clearTime: w.elapsedTime,
      totalScore,
      bestScore: bestScoreRef.current,
      buildingsSmashed: w.players.reduce((s, p) => s + p.buildingsSmashed, 0),
      enemiesDefeated: w.players.reduce((s, p) => s + p.enemiesDefeated, 0),
      winnerName,
      playerScores: w.players.map((p) => ({
        id: p.id,
        name: p.name,
        monsterId: p.monsterId,
        score: p.score,
        hp: p.hp,
        maxHp: p.maxHp,
      })),
    });
  }, []);

  const startLocalSession = useCallback(
    (targetStageIdx: number, carryScores?: Record<string, number>) => {
      if (endBeatTimerRef.current !== null) {
        window.clearTimeout(endBeatTimerRef.current);
        endBeatTimerRef.current = null;
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      heldKeysRef.current.clear();
      justPressedRef.current.clear();
      mouseAttackQueuedRef.current = false;
      hitstopTimerRef.current = 0;

      const seeds =
        modeRef.current === 'local2p'
          ? [
              {
                id: 'p1',
                slot: 0,
                name: 'Player 1',
                monsterId: p1MonsterRef.current,
                modelStyle: p1ModelStyleRef.current,
                customColor: p1CustomColorRef.current || undefined,
              },
              {
                id: 'p2',
                slot: 1,
                name: 'Player 2',
                monsterId: p2MonsterRef.current,
                modelStyle: p2ModelStyleRef.current,
                customColor: p2CustomColorRef.current || undefined,
              },
            ]
          : [
              {
                id: 'p1',
                slot: 0,
                name: 'Player 1',
                monsterId: p1MonsterRef.current,
                modelStyle: p1ModelStyleRef.current,
                customColor: p1CustomColorRef.current || undefined,
              },
            ];

      setShowCustomizer(false);
      const nextWorld = createWorldState(targetStageIdx, seeds, carryScores, rulesRef.current);
      worldRef.current = nextWorld;
      rendererRef.current?.resetEffects();
      setStageIndex(nextWorld.stageIndex);
      setSummary(null);
      syncHudFromWorld(nextWorld, true);
      setPhase('playing');
      document.body.dataset.state = 'playing';
      canvasRef.current?.focus();
    },
    [syncHudFromWorld]
  );

  const handleToggleMute = useCallback(() => {
    const next = gameAudio.toggleMute();
    setMuted(next);
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (modeRef.current === 'online' && roomStateRef.current) {
      sendWs({ type: 'pause_toggle' });
      return;
    }
    setPhase((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, [sendWs]);

  const handleRestartStage = useCallback(() => {
    if (modeRef.current === 'online' && roomStateRef.current) {
      sendWs({ type: 'restart_stage', stageIndex: stageIndexRef.current });
      return;
    }
    startLocalSession(stageIndexRef.current);
  }, [sendWs, startLocalSession]);

  const handleNextStage = useCallback(() => {
    const nextIdx = Math.min(CITIES.length - 1, stageIndexRef.current + 1);
    if (modeRef.current === 'online' && roomStateRef.current) {
      sendWs({ type: 'restart_stage', stageIndex: nextIdx });
      return;
    }
    const carry: Record<string, number> = {};
    for (const p of worldRef.current.players) {
      carry[p.id] = p.score;
    }
    startLocalSession(nextIdx, carry);
  }, [sendWs, startLocalSession]);

  const handleReturnTitle = useCallback(() => {
    if (endBeatTimerRef.current !== null) {
      window.clearTimeout(endBeatTimerRef.current);
      endBeatTimerRef.current = null;
    }
    if (modeRef.current === 'online' && roomStateRef.current) {
      sendWs({ type: 'leave_room' });
      setRoomState(null);
    }
    const demoWorld = createWorldState(
      stageIndexRef.current,
      [
        {
          id: 'p1',
          slot: 0,
          name: 'Player 1',
          monsterId: p1MonsterRef.current,
          modelStyle: p1ModelStyleRef.current,
          customColor: p1CustomColorRef.current || undefined,
        },
        {
          id: 'p2',
          slot: 1,
          name: 'Player 2',
          monsterId: p2MonsterRef.current,
          modelStyle: p2ModelStyleRef.current,
          customColor: p2CustomColorRef.current || undefined,
        },
      ],
      undefined,
      rulesRef.current
    );
    worldRef.current = demoWorld;
    rendererRef.current?.resetEffects();
    setSummary(null);
    setPhase('title');
    document.body.dataset.state = 'title';
  }, [sendWs]);

  // Connect WebSocket lazily when user switches to Online Co-op
  useEffect(() => {
    if (mode !== 'online') {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setOnlineConnected(false);
      setRoomState(null);
      setOnlineError(null);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setOnlineConnected(true);
      setOnlineError(null);
    };

    ws.onclose = () => {
      setOnlineConnected(false);
    };

    ws.onerror = () => {
      setOnlineError('Connection lost. Retrying or switch back to local play.');
    };

    ws.onmessage = (ev) => {
      let msg: ServerWsMessage;
      try {
        msg = JSON.parse(ev.data as string) as ServerWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'welcome') {
        setLocalClientId(msg.clientId);
      } else if (msg.type === 'error') {
        setOnlineError(msg.message);
      } else if (msg.type === 'room_state') {
        setOnlineError(null);
        setRoomState(msg.room);
        setStageIndex(msg.room.stageIndex);
        if (msg.room.rules) {
          setRules(msg.room.rules);
        }
        if (msg.room.phase === 'playing') {
          setSummary(null);
          setPhase('playing');
          document.body.dataset.state = 'playing';
        } else if (msg.room.phase === 'paused') {
          setPhase('paused');
        } else if (msg.room.phase === 'victory') {
          finalizeRunSummary(worldRef.current, 'victory');
          setPhase('victory');
        } else if (msg.room.phase === 'gameover') {
          finalizeRunSummary(worldRef.current, 'gameover');
          setPhase('gameover');
        } else {
          setPhase('title');
        }
      } else if (msg.type === 'world_snapshot') {
        worldRef.current = msg.world;
        const renderer = rendererRef.current;
        if (renderer && msg.world.events.length > 0) {
          const hs = renderer.consumeEvents(msg.world.events);
          if (hs > 0) hitstopTimerRef.current = Math.max(hitstopTimerRef.current, hs);
          for (const sev of msg.world.events) {
            gameAudio.playEvent(sev);
          }
        }
        syncHudFromWorld(msg.world);
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [mode, finalizeRunSummary, syncHudFromWorld]);

  // ?autostart=1 support for instant jump into gameplay
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startLocalSession(0);
    }
  }, [startLocalSession]);

  // Unified Input Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (inInput) return;

      const code = e.code;
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (!e.repeat) {
        justPressedRef.current.add(code);

        if (phaseRef.current === 'title' && modeRef.current !== 'online') {
          if (code === 'Enter' || code === 'Space') {
            startLocalSession(stageIndexRef.current);
            return;
          }
        }

        if (code === 'Escape' || code === 'KeyP') {
          if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
            handlePauseToggle();
            return;
          }
        }

        if (code === 'KeyM' && phaseRef.current === 'playing') {
          handleToggleMute();
          return;
        }

        if (code === 'KeyR' && phaseRef.current === 'playing') {
          handleRestartStage();
          return;
        }
      }

      heldKeysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.code);
    };

    const clearAllInputs = () => {
      heldKeysRef.current.clear();
      justPressedRef.current.clear();
      mouseAttackQueuedRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', clearAllInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllInputs);
      document.removeEventListener('visibilitychange', clearAllInputs);
    };
  }, [handlePauseToggle, handleRestartStage, handleToggleMute, startLocalSession]);

  // Isolated Canvas Mount + 60fps Game Loop
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const renderer = new WorldRenderer();
    rendererRef.current = renderer;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = navigator.webdriver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let timerId: number | null = null;
    let disposed = false;
    let lastTs = performance.now();

    const buildP1Input = (allowArrows: boolean): PlayerInput => {
      const held = heldKeysRef.current;
      const just = justPressedRef.current;
      const mouseAtk = mouseAttackQueuedRef.current;
      mouseAttackQueuedRef.current = false;

      return {
        left: held.has('KeyA') || (allowArrows && held.has('ArrowLeft')),
        right: held.has('KeyD') || (allowArrows && held.has('ArrowRight')),
        up: held.has('KeyW') || (allowArrows && held.has('ArrowUp')),
        down: held.has('KeyS') || (allowArrows && held.has('ArrowDown')),
        jumpPressed: just.has('Space'),
        jumpHeld: held.has('Space'),
        attackPressed: just.has('KeyF') || just.has('KeyJ') || just.has('KeyZ') || mouseAtk,
        specialPressed:
          just.has('KeyG') ||
          just.has('KeyK') ||
          just.has('KeyX') ||
          just.has('ShiftLeft'),
      };
    };

    const buildP2Input = (): PlayerInput => {
      const held = heldKeysRef.current;
      const just = justPressedRef.current;
      return {
        left: held.has('ArrowLeft'),
        right: held.has('ArrowRight'),
        up: held.has('ArrowUp'),
        down: held.has('ArrowDown'),
        jumpPressed: just.has('Enter') || just.has('Numpad0'),
        jumpHeld: held.has('Enter') || held.has('Numpad0'),
        attackPressed: just.has('KeyN') || just.has('Period') || just.has('Numpad1'),
        specialPressed: just.has('Slash') || just.has('ShiftRight') || just.has('Numpad2'),
      };
    };

    const tick = (now: number) => {
      if (disposed) return;
      const elapsedMs = now - lastTs;
      if (elapsedMs < 14) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = window.requestAnimationFrame(tick);
        }, Math.max(1, 16 - elapsedMs));
        return;
      }

      const rawDt = elapsedMs / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);

      const curPhase = phaseRef.current;
      const curMode = modeRef.current;
      const world = worldRef.current;

      // Always step visual particles & camera shake smoothly
      renderer.stepEffects(dt);

      if (curPhase === 'title') {
        // Live world camera tour: keep buildings intact & gently animate enemies
        stepWorld(world, {}, dt * 0.65);
        // Prevent title tour players from dying or ending
        world.status = 'playing';
        for (const p of world.players) {
          p.hp = p.maxHp;
          p.alive = true;
        }
      } else if (curPhase === 'playing') {
        if (curMode === 'online') {
          const p1Input = buildP1Input(true);
          const hasEdge =
            p1Input.jumpPressed || p1Input.attackPressed || p1Input.specialPressed;
          if (hasEdge || now - lastOnlineInputSentMsRef.current >= 32) {
            lastOnlineInputSentMsRef.current = now;
            sendWs({ type: 'input', input: p1Input });
          }
        } else {
          if (hitstopTimerRef.current > 0) {
            hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - dt);
          } else {
            const inputs: Record<string, PlayerInput> =
              curMode === 'local2p'
                ? {
                    p1: buildP1Input(false),
                    p2: buildP2Input(),
                  }
                : {
                    p1: buildP1Input(true),
                  };

            stepWorld(world, inputs, dt);

            if (world.events.length > 0) {
              const hs = renderer.consumeEvents(world.events);
              if (hs > 0) hitstopTimerRef.current = Math.max(hitstopTimerRef.current, hs);
              for (const ev of world.events) {
                gameAudio.playEvent(ev);
              }
            }

            syncHudFromWorld(world);

            if (world.status === 'victory' || world.status === 'gameover') {
              const endState = world.status;
              if (endBeatTimerRef.current === null) {
                const delayMs = endState === 'victory' ? 500 : 450;
                endBeatTimerRef.current = window.setTimeout(() => {
                  endBeatTimerRef.current = null;
                  finalizeRunSummary(worldRef.current, endState);
                  setPhase(endState);
                }, delayMs);
              }
            }
          }
        }
      }

      // Consume one-shot edge presses at end of frame
      justPressedRef.current.clear();

      const drawStart = performance.now();
      const rect = container.getBoundingClientRect();
      renderer.render(ctx, world, rect.width, rect.height, {
        isTitleTour: curPhase === 'title',
        localFocusPlayerId:
          curMode === 'online' ? localClientIdRef.current ?? undefined : 'p1',
        timeSec: now / 1000,
      });
      const drawMs = performance.now() - drawStart;

      if (navigator.webdriver || drawMs > 8) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = window.requestAnimationFrame(tick);
        }, navigator.webdriver ? 55 : Math.min(24, drawMs));
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      ro.disconnect();
    };
  }, [finalizeRunSummary, sendWs, syncHudFromWorld]);

  const isOnlineGuest = Boolean(
    mode === 'online' && roomState && localClientId && roomState.hostId !== localClientId
  );

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0e17]">
      {/* Isolated Canvas Mount */}
      <div ref={containerRef} className="fixed inset-0 z-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          onMouseDown={() => {
            if (phaseRef.current === 'playing') {
              mouseAttackQueuedRef.current = true;
            }
          }}
          className="block w-full h-full outline-none"
        />
      </div>

      {/* Title Screen Shell */}
      {phase === 'title' && (
        <TitleOverlay
          mode={mode}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            setOnlineError(null);
          }}
          rules={rules}
          onRulesChange={(nextRules) => {
            setRules(nextRules);
            worldRef.current = createWorldState(
              stageIndexRef.current,
              [
                {
                  id: 'p1',
                  slot: 0,
                  name: 'Player 1',
                  monsterId: p1MonsterRef.current,
                  modelStyle: p1ModelStyleRef.current,
                  customColor: p1CustomColorRef.current || undefined,
                },
                {
                  id: 'p2',
                  slot: 1,
                  name: 'Player 2',
                  monsterId: p2MonsterRef.current,
                  modelStyle: p2ModelStyleRef.current,
                  customColor: p2CustomColorRef.current || undefined,
                },
              ],
              undefined,
              nextRules
            );
          }}
          p1Monster={p1Monster}
          onP1MonsterChange={(id) => {
            setP1Monster(id);
            if (worldRef.current.players[0]) {
              worldRef.current.players[0].monsterId = id;
            }
          }}
          p2Monster={p2Monster}
          onP2MonsterChange={(id) => {
            setP2Monster(id);
            if (worldRef.current.players[1]) {
              worldRef.current.players[1].monsterId = id;
            }
          }}
          stageIndex={stageIndex}
          highestReachedStage={highestReachedStage}
          onStageChange={(idx) => {
            setStageIndex(idx);
            worldRef.current = createWorldState(
              idx,
              [
                {
                  id: 'p1',
                  slot: 0,
                  name: 'Player 1',
                  monsterId: p1MonsterRef.current,
                  modelStyle: p1ModelStyleRef.current,
                  customColor: p1CustomColorRef.current || undefined,
                },
                {
                  id: 'p2',
                  slot: 1,
                  name: 'Player 2',
                  monsterId: p2MonsterRef.current,
                  modelStyle: p2ModelStyleRef.current,
                  customColor: p2CustomColorRef.current || undefined,
                },
              ],
              undefined,
              rulesRef.current
            );
          }}
          onStartLocal={() => startLocalSession(stageIndex)}
          onlineName={onlineName}
          onOnlineNameChange={setOnlineName}
          onlineConnected={onlineConnected}
          roomState={roomState}
          localClientId={localClientId}
          onlineError={onlineError}
          onCreateRoom={() =>
            sendWs({
              type: 'create_room',
              name: onlineName || 'Player 1',
              monsterId: p1Monster,
              modelStyle: p1ModelStyle,
              customColor: p1CustomColor || undefined,
              stageIndex,
              rules,
            })
          }
          onJoinRoom={(code) =>
            sendWs({
              type: 'join_room',
              roomCode: code,
              name: onlineName || 'Player',
              monsterId: p1Monster,
              modelStyle: p1ModelStyle,
              customColor: p1CustomColor || undefined,
            })
          }
          onUpdateOnlineMonster={(id) => {
            setP1Monster(id);
            sendWs({ type: 'update_lobby', monsterId: id });
          }}
          onUpdateOnlineStage={(idx) => {
            setStageIndex(idx);
            sendWs({ type: 'update_lobby', stageIndex: idx });
          }}
          onUpdateOnlineRules={(nextRules) => {
            setRules(nextRules);
            sendWs({ type: 'update_lobby', rules: nextRules });
          }}
          onStartOnlineMatch={() => sendWs({ type: 'start_match' })}
          onLeaveRoom={() => {
            sendWs({ type: 'leave_room' });
            setRoomState(null);
          }}
          onOpenCustomizer={() => setShowCustomizer(true)}
        />
      )}

      {/* Monster & Building Model Customizer */}
      {phase === 'title' && showCustomizer && (
        <ModelCustomizerModal
          mode={mode}
          p1Monster={p1Monster}
          p1ModelStyle={p1ModelStyle}
          p1CustomColor={p1CustomColor}
          onP1ModelChange={(style, color) => {
            setP1ModelStyle(style);
            setP1CustomColor(color);
            if (worldRef.current.players[0]) {
              worldRef.current.players[0].modelStyle = style;
              worldRef.current.players[0].customColor = color || undefined;
            }
            if (mode === 'online' && roomState) {
              sendWs({
                type: 'update_lobby',
                modelStyle: style,
                customColor: color,
              });
            }
          }}
          p2Monster={p2Monster}
          p2ModelStyle={p2ModelStyle}
          p2CustomColor={p2CustomColor}
          onP2ModelChange={(style, color) => {
            setP2ModelStyle(style);
            setP2CustomColor(color);
            if (worldRef.current.players[1]) {
              worldRef.current.players[1].modelStyle = style;
              worldRef.current.players[1].customColor = color || undefined;
            }
          }}
          buildingTheme={mode === 'online' && roomState ? roomState.rules.buildingTheme : rules.buildingTheme}
          buildingHeight={mode === 'online' && roomState ? roomState.rules.buildingHeight : rules.buildingHeight}
          canEditBuildings={
            mode !== 'online' || !roomState || Boolean(localClientId && roomState.hostId === localClientId)
          }
          onBuildingModelChange={(theme, height) => {
            const baseRules = mode === 'online' && roomState ? roomState.rules : rules;
            const nextRules: GameRulesConfig = {
              ...baseRules,
              buildingTheme: theme,
              buildingHeight: height,
            };
            setRules(nextRules);
            worldRef.current = createWorldState(
              stageIndexRef.current,
              [
                {
                  id: 'p1',
                  slot: 0,
                  name: 'Player 1',
                  monsterId: p1MonsterRef.current,
                  modelStyle: p1ModelStyleRef.current,
                  customColor: p1CustomColorRef.current || undefined,
                },
                {
                  id: 'p2',
                  slot: 1,
                  name: 'Player 2',
                  monsterId: p2MonsterRef.current,
                  modelStyle: p2ModelStyleRef.current,
                  customColor: p2CustomColorRef.current || undefined,
                },
              ],
              undefined,
              nextRules
            );
            if (mode === 'online' && roomState) {
              sendWs({ type: 'update_lobby', rules: nextRules });
            }
          }}
          onClose={() => setShowCustomizer(false)}
        />
      )}

      {/* Low-Occlusion Gameplay HUD */}
      {phase !== 'title' && (
        <GameHud
          players={hudPlayers}
          cityName={hudCityName}
          stageIndex={hudStageIdx}
          destructionPct={hudDestructionPct}
          matchType={hudMatchType}
          timeRemaining={hudTimeRemaining}
          newsTimer={hudNewsTimer}
          newsHeadline={hudNewsHeadline}
          newsBody={hudNewsBody}
          onDismissNews={() => {
            worldRef.current.newsTimer = 0;
            setHudNewsTimer(0);
          }}
          roomCode={roomState?.roomCode ?? null}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onRestart={handleRestartStage}
        />
      )}

      {/* Pause / Victory / Game Over Modals */}
      {(phase === 'paused' || phase === 'victory' || phase === 'gameover') && (
        <StatusModal
          phase={phase}
          summary={summary}
          isOnlineGuest={isOnlineGuest}
          onResume={handlePauseToggle}
          onRestart={handleRestartStage}
          onNextStage={handleNextStage}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
