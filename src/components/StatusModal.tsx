import { CITIES } from '../game/levels';
import type { GamePhase, RunSummary } from '../game/types';

interface StatusModalProps {
  phase: Extract<GamePhase, 'paused' | 'victory' | 'gameover'>;
  summary: RunSummary | null;
  isOnlineGuest?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  phase,
  summary,
  isOnlineGuest = false,
  onResume,
  onRestart,
  onNextStage,
  onReturnTitle,
}: StatusModalProps) {
  const hasNextCity = summary ? summary.stageIndex < CITIES.length - 1 : false;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#070911]/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-modal-title"
        className="w-full max-w-md rounded-xl bg-[#111626] border-2 border-[#323c59] p-6 shadow-[0_12px_0_#06080f] text-white"
      >
        {phase === 'paused' && (
          <>
            <h2
              id="status-modal-title"
              className="font-display text-4xl font-bold tracking-wide text-amber-300 text-center"
            >
              RAMPAGE PAUSED
            </h2>
            <p className="mt-1 text-sm text-slate-300 text-center">
              Catch your breath before tearing down the rest of the skyline.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold tracking-wider uppercase cursor-pointer"
              >
                Resume
              </button>
              {!isOnlineGuest && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full py-2.5 px-5 rounded-lg bg-[#1b2238] hover:bg-[#242d49] text-white font-semibold border border-[#323c59] cursor-pointer"
                >
                  Restart City
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2.5 px-5 rounded-lg bg-transparent hover:bg-white/5 text-slate-300 font-semibold border border-[#2a324a] cursor-pointer"
              >
                Back to Title
              </button>
            </div>
          </>
        )}

        {phase === 'victory' && summary && (
          <>
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-400 text-center">
              {summary.matchType === 'grudge'
                ? 'Grudge Match Champion'
                : summary.matchType === 'blitz'
                  ? '60s Blitz Complete'
                  : 'City Demolished'}
            </div>
            <h2
              id="status-modal-title"
              className="mt-1 font-display text-4xl font-bold tracking-wide text-amber-300 text-center"
            >
              {summary.matchType === 'grudge'
                ? `${(summary.winnerName || 'MONSTER').toUpperCase()} WINS!`
                : summary.matchType === 'blitz'
                  ? `${Math.round(summary.destructionPct)}% DESTROYED`
                  : `${summary.cityName.toUpperCase()} CLEARED`}
            </h2>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">Score</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
                  {Math.round(summary.totalScore)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">
                  {summary.matchType === 'blitz' ? 'Destroyed' : 'Clear Time'}
                </div>
                <div className="mt-1 font-mono-num text-xl font-bold text-white">
                  {summary.matchType === 'blitz'
                    ? `${Math.round(summary.destructionPct)}%`
                    : `${Math.round(summary.clearTime)}s`}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">Best</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-emerald-300">
                  {Math.round(summary.bestScore)}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {!isOnlineGuest && hasNextCity && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextStage}
                  className="w-full py-3 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold tracking-wider uppercase cursor-pointer"
                >
                  Next City Tour
                </button>
              )}
              {!isOnlineGuest && (
                <button
                  type="button"
                  data-start={!hasNextCity ? 'true' : undefined}
                  onClick={onRestart}
                  className={`w-full py-2.5 px-5 rounded-lg font-semibold cursor-pointer ${
                    !hasNextCity
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold uppercase'
                      : 'bg-[#1b2238] hover:bg-[#242d49] text-white border border-[#323c59]'
                  }`}
                >
                  {hasNextCity ? 'Replay City' : 'Play Again'}
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2.5 px-5 rounded-lg bg-transparent hover:bg-white/5 text-slate-300 font-semibold border border-[#2a324a] cursor-pointer"
              >
                Back to Title
              </button>
            </div>
          </>
        )}

        {phase === 'gameover' && summary && (
          <>
            <div className="text-xs font-semibold uppercase tracking-widest text-rose-400 text-center">
              Kaiju Defeated
            </div>
            <h2
              id="status-modal-title"
              className="mt-1 font-display text-4xl font-bold tracking-wide text-white text-center"
            >
              GAME OVER
            </h2>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">Destroyed</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
                  {Math.round(summary.destructionPct)}%
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">Score</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-white">
                  {Math.round(summary.totalScore)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#181f33] border border-[#2b344f] text-center">
                <div className="text-[11px] uppercase text-slate-400">Best</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-emerald-300">
                  {Math.round(summary.bestScore)}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {!isOnlineGuest && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="w-full py-3 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold tracking-wider uppercase cursor-pointer"
                >
                  Try Again
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2.5 px-5 rounded-lg bg-transparent hover:bg-white/5 text-slate-300 font-semibold border border-[#2a324a] cursor-pointer"
              >
                Back to Title
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
