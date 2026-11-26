import { useEffect, useRef, useState } from 'react';
import {
  BUILDING_HEIGHT_OPTIONS,
  BUILDING_MODEL_OPTIONS,
  MONSTER_COLOR_SWATCHES,
  MONSTER_MODEL_OPTIONS,
  MONSTER_ROSTER,
} from '../game/constants';
import { createPlayer } from '../game/engine';
import { WorldRenderer } from '../game/renderer';
import type {
  BuildingHeightPreset,
  BuildingModelTheme,
  GameMode,
  MonsterId,
  MonsterModelStyle,
} from '../game/types';

interface ModelCustomizerModalProps {
  mode: GameMode;
  p1Monster: MonsterId;
  p1ModelStyle: MonsterModelStyle;
  p1CustomColor: string;
  onP1ModelChange: (style: MonsterModelStyle, color: string) => void;
  p2Monster: MonsterId;
  p2ModelStyle: MonsterModelStyle;
  p2CustomColor: string;
  onP2ModelChange: (style: MonsterModelStyle, color: string) => void;
  buildingTheme: BuildingModelTheme;
  buildingHeight: BuildingHeightPreset;
  canEditBuildings: boolean;
  onBuildingModelChange: (theme: BuildingModelTheme, height: BuildingHeightPreset) => void;
  onClose: () => void;
}

export function ModelCustomizerModal({
  mode,
  p1Monster,
  p1ModelStyle,
  p1CustomColor,
  onP1ModelChange,
  p2Monster,
  p2ModelStyle,
  p2CustomColor,
  onP2ModelChange,
  buildingTheme,
  buildingHeight,
  canEditBuildings,
  onBuildingModelChange,
  onClose,
}: ModelCustomizerModalProps) {
  const [editingSlot, setEditingSlot] = useState<'p1' | 'p2'>('p1');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);

  const activeMonster = editingSlot === 'p2' && mode === 'local2p' ? p2Monster : p1Monster;
  const activeStyle = editingSlot === 'p2' && mode === 'local2p' ? p2ModelStyle : p1ModelStyle;
  const activeColor = editingSlot === 'p2' && mode === 'local2p' ? p2CustomColor : p1CustomColor;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new WorldRenderer();
    }
    const renderer = rendererRef.current;
    const previewSeed = createPlayer(
      {
        id: 'preview',
        slot: 0,
        name: 'Preview',
        monsterId: activeMonster,
        modelStyle: activeStyle,
        customColor: activeColor || undefined,
      },
      1
    );

    const drawFrame = (ts: number) => {
      renderer.renderCharacterPreview(ctx, previewSeed, canvas.width, canvas.height, ts / 1000);
    };

    drawFrame(performance.now());
    if (navigator.webdriver) {
      return;
    }

    let rafId = 0;
    const loop = (ts: number) => {
      drawFrame(ts);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeMonster, activeStyle, activeColor]);

  const updateMonsterSelection = (style: MonsterModelStyle, color: string) => {
    if (editingSlot === 'p2' && mode === 'local2p') {
      onP2ModelChange(style, color);
    } else {
      onP1ModelChange(style, color);
    }
  };

  const activeDef = MONSTER_ROSTER[activeMonster];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070911]/80">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customizer-title"
        className="w-full max-w-2xl rounded-xl bg-[#111626] border-2 border-[#323c59] p-5 shadow-[0_12px_0_#06080f] text-white"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#262f47] pb-3">
          <div>
            <h2
              id="customizer-title"
              className="font-display text-2xl font-bold tracking-wide text-amber-300 uppercase"
            >
              Monster & Building Models
            </h2>
            <p className="text-xs text-slate-300">
              Switch monster chassis, color finish, and city architecture styles.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            Done
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Monster Model Customizer */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Monster Model · {activeDef.name}
              </h3>
              {mode === 'local2p' && (
                <div className="inline-flex gap-1 p-0.5 rounded bg-[#181f33] border border-[#2a3450]">
                  <button
                    type="button"
                    onClick={() => setEditingSlot('p1')}
                    className={`px-2 py-0.5 text-xs font-semibold rounded cursor-pointer ${
                      editingSlot === 'p1'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    P1
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSlot('p2')}
                    className={`px-2 py-0.5 text-xs font-semibold rounded cursor-pointer ${
                      editingSlot === 'p2'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    P2
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <canvas
                ref={previewCanvasRef}
                width={136}
                height={132}
                data-testid="monster-preview-canvas"
                className="rounded-lg border border-[#2c354f] shrink-0"
              />
              <div className="grid grid-cols-1 gap-1.5 flex-1">
                {MONSTER_MODEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateMonsterSelection(opt.id, activeColor)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      activeStyle === opt.id
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-[#151b2d] border-[#262f47] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-bold whitespace-nowrap">{opt.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{opt.detail}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-300 mb-1.5">Color Finish</div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {MONSTER_COLOR_SWATCHES.map((sw) => {
                  const selected = activeColor === sw.color;
                  return (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() => updateMonsterSelection(activeStyle, sw.color)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-[#151b2d] text-slate-200 border-[#262f47] hover:border-slate-500'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-black/40 inline-block"
                        style={{
                          backgroundColor: sw.color || activeDef.primaryColor,
                        }}
                      />
                      {sw.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Building Model Customizer */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Building Model
              </h3>
              {!canEditBuildings && (
                <span className="text-[11px] text-amber-300">Host controls city style</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {BUILDING_MODEL_OPTIONS.map((bOpt) => {
                const selected = buildingTheme === bOpt.id;
                return (
                  <button
                    key={bOpt.id}
                    type="button"
                    disabled={!canEditBuildings}
                    onClick={() => onBuildingModelChange(bOpt.id, buildingHeight)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      selected
                        ? 'bg-cyan-400/15 border-cyan-400 text-white cursor-pointer'
                        : 'bg-[#151b2d] border-[#262f47] text-slate-300 hover:border-slate-500 cursor-pointer disabled:opacity-50'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded border border-black/40 shrink-0"
                      style={{
                        backgroundColor: bOpt.baseColor,
                        boxShadow: `inset 0 -4px 0 ${bOpt.accentColor}`,
                      }}
                    />
                    <span className="text-xs font-bold whitespace-nowrap truncate">
                      {bOpt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-300 mb-1.5">Skyline Scale</div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {BUILDING_HEIGHT_OPTIONS.map((hOpt) => {
                  const selected = buildingHeight === hOpt.id;
                  return (
                    <button
                      key={hOpt.id}
                      type="button"
                      disabled={!canEditBuildings}
                      onClick={() => onBuildingModelChange(buildingTheme, hOpt.id)}
                      className={`px-3 py-1 rounded border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300 cursor-pointer'
                          : 'bg-[#151b2d] text-slate-300 border-[#262f47] hover:border-slate-500 cursor-pointer disabled:opacity-50'
                      }`}
                    >
                      {hOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
