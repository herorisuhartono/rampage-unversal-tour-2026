import { Volume2, VolumeX, Pause, RotateCcw, X } from 'lucide-react';
import { MONSTER_ROSTER } from '../game/constants';
import { computeComboMultiplier } from '../game/rules';
import type { MatchType, PlayerState } from '../game/types';
import { MonsterBadgeSvg } from './MonsterBadgeSvg';

interface GameHudProps {
  players: PlayerState[];
  cityName: string;
  stageIndex: number;
  destructionPct: number;
  matchType: MatchType;
  timeRemaining: number | null;
  newsTimer: number;
  newsHeadline: string;
  newsBody: string;
  onDismissNews: () => void;
  roomCode?: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

export function GameHud({
  players,
  cityName,
  stageIndex,
  destructionPct,
  matchType,
  timeRemaining,
  newsTimer,
  newsHeadline,
  newsBody,
  onDismissNews,
  roomCode,
  muted,
  onToggleMute,
  onPause,
  onRestart,
}: GameHudProps) {
  const blitzSeconds = timeRemaining !== null ? Math.max(0, Math.ceil(timeRemaining)) : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Clusters — keeps >= 85% central viewport unobstructed */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Player Status Clusters */}
        <div className="flex flex-wrap items-start gap-3">
          {players.map((p) => {
            const def = MONSTER_ROSTER[p.monsterId];
            const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)));
            const ghostPct = Math.max(0, Math.min(100, Math.round((p.ghostHp / p.maxHp) * 100)));
            const ragePct = Math.max(0, Math.min(100, Math.round(p.rage)));
            const isLowHp = p.alive && hpPct <= 25;
            const comboMult = computeComboMultiplier(p.combo);

            return (
              <div
                key={p.id}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#0b0f1b]/88 border border-[#2c354f] shadow-[0_3px_0_#06080f]"
              >
                <MonsterBadgeSvg monsterId={p.monsterId} size={38} />
                <div className="min-w-[146px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold tracking-wide text-white">
                      P{p.slot + 1} · {def.name}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      {p.combo >= 3 && (
                        <span className="font-mono-num text-[11px] font-bold text-cyan-300">
                          x{comboMult}
                        </span>
                      )}
                      <span className="font-mono-num text-sm font-bold text-amber-300">
                        {Math.round(p.score)}
                      </span>
                    </div>
                  </div>

                  {/* HP Bar with delayed trailing ghost damage bar */}
                  <div className="mt-1 relative h-3 w-full rounded bg-[#182035] overflow-hidden border border-[#090b12]">
                    <div
                      className="absolute inset-y-0 left-0 bg-amber-300/75 transition-all duration-150"
                      style={{ width: `${ghostPct}%` }}
                    />
                    <div
                      className={`absolute inset-y-0 left-0 transition-all duration-75 ${
                        isLowHp ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono-num">
                    <span className={isLowHp ? 'text-rose-300 font-bold' : 'text-slate-300'}>
                      {p.alive
                        ? `HP ${Math.round(p.hp)}/${p.maxHp}`
                        : p.respawnTimer > 0
                          ? `REVIVE ${Math.ceil(p.respawnTimer)}s`
                          : 'KO'}
                    </span>
                    <span
                      className={
                        ragePct >= 100
                          ? 'text-cyan-300 font-bold'
                          : 'text-slate-400'
                      }
                    >
                      {ragePct >= 100 ? 'SUPER [K]' : `RAGE ${ragePct}%`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Top-Right: City Destruction Meter / Blitz Timer + Utility Icon Buttons */}
        <div className="flex items-start gap-3">
          {blitzSeconds !== null && (
            <div className="px-3.5 py-2 rounded-lg bg-[#0b0f1b]/88 border border-[#2c354f] shadow-[0_3px_0_#06080f] text-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                Blitz
              </div>
              <div
                data-testid="blitz-timer"
                className={`font-display text-2xl font-bold leading-none mt-0.5 tabular-nums ${
                  blitzSeconds <= 10 ? 'text-rose-400' : 'text-white'
                }`}
              >
                {blitzSeconds}s
              </div>
            </div>
          )}

          <div className="px-3.5 py-2 rounded-lg bg-[#0b0f1b]/88 border border-[#2c354f] shadow-[0_3px_0_#06080f] text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Stage {stageIndex + 1} · {cityName}
              {matchType === 'grudge' ? ' · GRUDGE' : ''}
              {roomCode ? ` · Room ${roomCode}` : ''}
            </div>
            <div className="flex items-baseline justify-end gap-2 mt-0.5">
              <span className="text-[11px] font-semibold uppercase text-amber-300">
                Destroyed
              </span>
              <span
                data-testid="destruction-pct"
                className="font-display text-2xl font-bold leading-none text-white tabular-nums"
              >
                {Math.round(destructionPct)}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-36 rounded bg-[#182035] overflow-hidden border border-[#090b12]">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round(destructionPct))}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio [M]' : 'Mute audio [M]'}
              title={muted ? 'Unmute [M]' : 'Mute [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#0b0f1b]/90 border border-[#2c354f] text-slate-200 hover:text-amber-300 hover:border-amber-400 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game [P]"
              title="Pause [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#0b0f1b]/90 border border-[#2c354f] text-slate-200 hover:text-amber-300 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <Pause className="w-5 h-5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart stage [R]"
              title="Restart [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#0b0f1b]/90 border border-[#2c354f] text-slate-200 hover:text-amber-300 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Non-Blocking Breaking Newsflash Broadcast Bar */}
      {newsTimer > 0 && newsHeadline && (
        <div className="flex justify-center">
          <div
            data-testid="newsflash-banner"
            className="max-w-2xl w-full flex items-center gap-3 px-4 py-2 rounded-lg bg-[#0b0f1b]/92 border border-rose-500/80 shadow-[0_4px_0_#06080f]"
          >
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-display text-xs font-bold tracking-wider uppercase whitespace-nowrap shrink-0">
              NEWSFLASH
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm font-bold tracking-wide text-amber-300 uppercase truncate">
                {newsHeadline}
              </div>
              <div className="text-xs text-slate-200 truncate">{newsBody}</div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Dismiss newsflash"
              onClick={(e) => {
                e.currentTarget.blur();
                onDismissNews();
              }}
              className="pointer-events-auto p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle Low-HP Peripheral Warning Border (non-occluding) */}
      {players.some((p) => p.alive && p.hp <= p.maxHp * 0.25) && (
        <div
          className="fixed inset-0 pointer-events-none border-4 border-rose-500/35"
          aria-hidden="true"
        />
      )}
    </div>
  );
}

