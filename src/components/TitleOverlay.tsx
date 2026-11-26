import { useState } from 'react';
import { MONSTER_LIST } from '../game/constants';
import { CITIES } from '../game/levels';
import type {
  Difficulty,
  GameMode,
  GameRulesConfig,
  MatchType,
  MonsterId,
  RoomStatePayload,
} from '../game/types';
import { MonsterBadgeSvg } from './MonsterBadgeSvg';

interface TitleOverlayProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  rules: GameRulesConfig;
  onRulesChange: (rules: GameRulesConfig) => void;
  p1Monster: MonsterId;
  onP1MonsterChange: (id: MonsterId) => void;
  p2Monster: MonsterId;
  onP2MonsterChange: (id: MonsterId) => void;
  stageIndex: number;
  highestReachedStage: number;
  onStageChange: (idx: number) => void;
  onStartLocal: () => void;
  // Online multiplayer props
  onlineName: string;
  onOnlineNameChange: (name: string) => void;
  onlineConnected: boolean;
  roomState: RoomStatePayload | null;
  localClientId: string | null;
  onlineError: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onUpdateOnlineMonster: (id: MonsterId) => void;
  onUpdateOnlineStage: (idx: number) => void;
  onUpdateOnlineRules: (rules: GameRulesConfig) => void;
  onStartOnlineMatch: () => void;
  onLeaveRoom: () => void;
  onOpenCustomizer: () => void;
}

export function TitleOverlay({
  mode,
  onModeChange,
  rules,
  onRulesChange,
  p1Monster,
  onP1MonsterChange,
  p2Monster,
  onP2MonsterChange,
  stageIndex,
  highestReachedStage,
  onStageChange,
  onStartLocal,
  onlineName,
  onOnlineNameChange,
  onlineConnected,
  roomState,
  localClientId,
  onlineError,
  onCreateRoom,
  onJoinRoom,
  onUpdateOnlineMonster,
  onUpdateOnlineStage,
  onUpdateOnlineRules,
  onStartOnlineMatch,
  onLeaveRoom,
  onOpenCustomizer,
}: TitleOverlayProps) {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const isHost = Boolean(roomState && localClientId && roomState.hostId === localClientId);
  const effectiveRules = mode === 'online' && roomState ? roomState.rules : rules;
  const canEditRoomRules = mode !== 'online' || !roomState || isHost;

  const applyRulesUpdate = (patch: Partial<GameRulesConfig>) => {
    const nextMatchType = patch.matchType ?? effectiveRules.matchType;
    const nextDifficulty = patch.difficulty ?? effectiveRules.difficulty;
    const nextDamageFriends =
      nextMatchType === 'grudge'
        ? true
        : patch.damageFriends ?? effectiveRules.damageFriends;
    const next: GameRulesConfig = {
      matchType: nextMatchType,
      difficulty: nextDifficulty,
      damageFriends: nextDamageFriends,
      buildingTheme: patch.buildingTheme ?? effectiveRules.buildingTheme,
      buildingHeight: patch.buildingHeight ?? effectiveRules.buildingHeight,
    };

    if (nextMatchType === 'grudge' && mode === 'solo') {
      onModeChange('local2p');
    }

    if (mode === 'online' && roomState) {
      onUpdateOnlineRules(next);
    } else {
      onRulesChange(next);
    }
  };

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-6 pointer-events-none">
      {/* Upper Calm Negative-Space Lockup + Setup Panel */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        {/* Left/Upper Title Emblem & Primary Start */}
        <div className="w-full max-w-[680px] pointer-events-auto">
          {/* Custom Inline SVG Comic-Kaiju Title Lockup */}
          <svg
            viewBox="0 0 540 132"
            className="w-full max-w-[340px] h-auto"
            role="img"
            aria-label="Monster Crash: Universal Tour"
          >
            {/* Jagged impact burst behind emblem */}
            <polygon
              points="14,34 48,14 94,26 146,8 198,24 258,6 312,24 374,10 434,26 492,14 526,44 508,82 528,112 478,124 410,114 344,128 272,114 206,128 134,114 70,126 16,106 30,72"
              fill="#121728"
              stroke="#f59e0b"
              strokeWidth="4"
            />
            <text
              x="270"
              y="68"
              textAnchor="middle"
              fill="#fef08a"
              stroke="#090b12"
              strokeWidth="8"
              paintOrder="stroke fill"
              fontFamily="Antonio, sans-serif"
              fontWeight="700"
              fontSize="58"
              letterSpacing="2"
            >
              MONSTER CRASH
            </text>
            <rect x="116" y="82" width="308" height="29" rx="4" fill="#ef4444" stroke="#090b12" strokeWidth="3" />
            <text
              x="270"
              y="102"
              textAnchor="middle"
              fill="#ffffff"
              fontFamily="Antonio, sans-serif"
              fontWeight="700"
              fontSize="19"
              letterSpacing="4"
            >
              UNIVERSAL TOUR
            </text>
          </svg>

          {/* Mode Segmented Control */}
          <div className="mt-2.5 inline-flex items-center gap-1 p-1 rounded-lg bg-[#0d111d]/95 border border-[#2c354f]">
            {(
              [
                { id: 'solo', label: '1P Solo' },
                { id: 'local2p', label: '2P Local Co-op' },
                { id: 'online', label: 'Online Co-op' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onModeChange(tab.id);
                  if (tab.id === 'solo' && effectiveRules.matchType === 'grudge') {
                    onRulesChange({
                      ...effectiveRules,
                      matchType: 'tour',
                      damageFriends: false,
                    });
                  }
                }}
                className={`px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === tab.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Monster Selection & Tour Options */}
          <div className="mt-2.5 bg-[#0d111d]/92 border border-[#2c354f] rounded-xl p-3">
            <div className="flex items-center justify-between gap-4 mb-2">
              <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                {mode === 'local2p' ? 'Select Kaiju · P1 & P2' : 'Select Your Kaiju (6 Mutants)'}
              </span>
              <span className="text-xs text-amber-300 font-medium">
                {CITIES[stageIndex].name} · {CITIES[stageIndex].subtitle.split('·')[0].trim()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {MONSTER_LIST.map((m) => {
                const isP1 = p1Monster === m.id;
                const isP2 = mode === 'local2p' && p2Monster === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (mode === 'online' && roomState) {
                        onUpdateOnlineMonster(m.id);
                      } else {
                        onP1MonsterChange(m.id);
                      }
                    }}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isP1
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-[#151b2d] border-[#262f47] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <MonsterBadgeSvg monsterId={m.id} size={30} />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold leading-tight whitespace-nowrap">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-slate-400 whitespace-nowrap">
                        {isP2 ? 'P2 Active' : m.specialName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'local2p' && (
              <div className="mt-2.5 pt-2.5 border-t border-[#262f47] flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-cyan-300 whitespace-nowrap">
                  Player 2 Monster:
                </span>
                <div className="flex items-center gap-1 flex-wrap">
                  {MONSTER_LIST.map((m) => (
                    <button
                      key={`p2_${m.id}`}
                      type="button"
                      onClick={() => onP2MonsterChange(m.id)}
                      className={`px-2 py-0.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        p2Monster === m.id
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                          : 'bg-[#151b2d] text-slate-300 border-[#262f47] hover:border-slate-500'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Match Type, Difficulty & Friendly Fire */}
            <div className="mt-2.5 pt-2.5 border-t border-[#262f47] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                  Match:
                </span>
                {(
                  [
                    { id: 'tour', label: 'Universal Tour' },
                    { id: 'blitz', label: 'Blitz 60s' },
                    { id: 'grudge', label: 'Grudge Match' },
                  ] as Array<{ id: MatchType; label: string }>
                ).map((mt) => (
                  <button
                    key={mt.id}
                    type="button"
                    disabled={!canEditRoomRules}
                    onClick={() => applyRulesUpdate({ matchType: mt.id })}
                    className={`px-2.5 py-0.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                      effectiveRules.matchType === mt.id
                        ? 'bg-rose-500 text-white border-rose-400 cursor-pointer'
                        : 'bg-[#151b2d] text-slate-300 border-[#262f47] hover:border-slate-500 cursor-pointer disabled:opacity-50'
                    }`}
                  >
                    {mt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                  Diff:
                </span>
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    disabled={!canEditRoomRules}
                    onClick={() => applyRulesUpdate({ difficulty: diff })}
                    className={`px-2 py-0.5 text-xs font-semibold uppercase rounded border transition-colors whitespace-nowrap shrink-0 ${
                      effectiveRules.difficulty === diff
                        ? 'bg-emerald-400 text-slate-950 border-emerald-300 cursor-pointer'
                        : 'bg-[#151b2d] text-slate-300 border-[#262f47] hover:border-slate-500 cursor-pointer disabled:opacity-50'
                    }`}
                  >
                    {diff}
                  </button>
                ))}

                {(mode === 'local2p' || mode === 'online') && (
                  <button
                    type="button"
                    disabled={!canEditRoomRules || effectiveRules.matchType === 'grudge'}
                    onClick={() =>
                      applyRulesUpdate({ damageFriends: !effectiveRules.damageFriends })
                    }
                    className={`px-2 py-0.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                      effectiveRules.damageFriends
                        ? 'bg-amber-400/20 text-amber-300 border-amber-400 cursor-pointer'
                        : 'bg-[#151b2d] text-slate-400 border-[#262f47] hover:border-slate-500 cursor-pointer'
                    } disabled:opacity-60`}
                  >
                    Friendly Fire: {effectiveRules.damageFriends ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
            </div>

            {/* Tour City Stage Selector */}
            <div className="mt-2.5 pt-2.5 border-t border-[#262f47] flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                Tour Stop:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {CITIES.map((city, idx) => {
                  const locked = idx > highestReachedStage;
                  const active = stageIndex === idx;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      disabled={locked || (mode === 'online' && Boolean(roomState) && !isHost)}
                      onClick={() => {
                        if (mode === 'online' && roomState) {
                          onUpdateOnlineStage(idx);
                        } else {
                          onStageChange(idx);
                        }
                      }}
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                        locked
                          ? 'bg-[#0f131f] text-slate-600 border-[#1e2538] cursor-not-allowed'
                          : active
                            ? 'bg-amber-400 text-slate-950 border-amber-300 cursor-pointer'
                            : 'bg-[#151b2d] text-slate-300 border-[#262f47] hover:border-slate-500 cursor-pointer'
                      }`}
                    >
                      {idx + 1}. {city.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Online Multiplayer Room Panel OR Primary Start Button */}
          {mode === 'online' ? (
            <div className="mt-3 bg-[#0d111d]/95 border border-[#2c354f] rounded-xl p-3.5">
              {!roomState ? (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="sr-only" htmlFor="player-name-input">
                      Player Name
                    </label>
                    <input
                      id="player-name-input"
                      type="text"
                      maxLength={14}
                      value={onlineName}
                      onChange={(e) => onOnlineNameChange(e.target.value)}
                      placeholder="Monster Name"
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg bg-[#151b2d] border border-[#2c354f] text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={!onlineConnected}
                      onClick={onCreateRoom}
                      className="px-4 py-1.5 text-sm font-bold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Create Room
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <label className="sr-only" htmlFor="room-code-input">
                      Room Code
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      maxLength={4}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="4-Letter Code (e.g. ABCD)"
                      className="flex-1 px-3 py-1.5 text-sm font-mono-num uppercase rounded-lg bg-[#151b2d] border border-[#2c354f] text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={!onlineConnected || joinCodeInput.trim().length < 4}
                      onClick={() => onJoinRoom(joinCodeInput)}
                      className="px-4 py-1.5 text-sm font-bold rounded-lg bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                  {onlineError && (
                    <p className="text-xs font-medium text-rose-400">{onlineError}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-slate-400">Room Code</span>
                      <div className="font-mono-num text-2xl font-bold tracking-widest text-amber-300">
                        {roomState.roomCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1c2338] text-slate-200 hover:bg-rose-500/20 hover:text-rose-200 border border-[#2e3854] cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </div>

                  <div className="space-y-1">
                    {roomState.players.map((pl) => (
                      <div
                        key={pl.clientId}
                        className="flex items-center justify-between px-3 py-1 rounded-lg bg-[#151b2d] border border-[#262f47] text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <MonsterBadgeSvg monsterId={pl.monsterId} size={22} />
                          <span className="font-semibold text-white">{pl.name}</span>
                        </div>
                        <span className="text-xs text-slate-400">
                          P{pl.slot + 1}
                          {pl.clientId === roomState.hostId ? ' · Host' : ''}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={onOpenCustomizer}
                      className="px-3 py-2 text-xs font-bold rounded-lg bg-[#181f33] hover:bg-[#222c47] text-cyan-300 border border-[#323c59] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Customize Models
                    </button>
                    {isHost ? (
                      <button
                        type="button"
                        data-start="true"
                        onClick={onStartOnlineMatch}
                        className="flex-1 py-2.5 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold tracking-wider uppercase shadow-[0_4px_0_#92400e] active:translate-y-0.5 transition-all cursor-pointer"
                      >
                        Start Online Rampage
                      </button>
                    ) : (
                      <div className="flex-1 text-center text-xs font-medium text-slate-300 py-1.5">
                        Waiting for host to launch the city tour...
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                data-start="true"
                onClick={onStartLocal}
                className="py-3 px-8 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl font-bold tracking-wider uppercase shadow-[0_4px_0_#92400e] active:translate-y-0.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Rampage
              </button>
              <button
                type="button"
                data-testid="customize-models-btn"
                onClick={onOpenCustomizer}
                className="py-3 px-5 rounded-lg bg-[#151b2d] hover:bg-[#1e2640] text-cyan-300 border border-[#323c59] font-display text-lg font-bold tracking-wide uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customize Models
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Flat Single-Line Control Hint in Bottom Safe Margin */}
      <div className="text-center text-xs md:text-sm font-semibold text-slate-100 hud-stroke">
        {mode === 'local2p'
          ? 'P1: WASD Move/Climb · Space Jump · F Smash · G Super   |   P2: Arrows Move/Climb · Enter Jump · N Smash · Right Shift Super   |   P Pause'
          : 'WASD / Arrows Move & Climb · Space Jump · F / Z Smash · Down+Attack Stomp · K / X Super · P Pause'}
      </div>
    </div>
  );
}

