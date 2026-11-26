import { GROUND_Y, MONSTER_ROSTER } from './constants';
import { getBuildingRoofY, getCellWorldRect } from './engine';
import type { Building, Civilian, Enemy, MonsterId, Pickup, PlayerState, SimEvent, WorldState } from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  kind: 'chunk' | 'spark' | 'smoke' | 'ring';
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
}

const MAX_PARTICLES = 480;
const MAX_TEXTS = 40;

export class WorldRenderer {
  private particles: Particle[];
  private particleCursor = 0;
  private texts: FloatingText[];
  private textCursor = 0;
  public cameraX = 0;
  public trauma = 0;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
      gravity: 600,
      kind: 'chunk',
    }));

    this.texts = Array.from({ length: MAX_TEXTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -50,
      life: 0,
      maxLife: 1,
      text: '',
      color: '#ffffff',
      scale: 1,
    }));
  }

  public resetEffects(): void {
    for (const p of this.particles) p.active = false;
    for (const t of this.texts) t.active = false;
    this.trauma = 0;
  }

  public emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    gravity: number,
    kind: Particle['kind']
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.color = color;
    p.gravity = gravity;
    p.kind = kind;
  }

  public emitText(x: number, y: number, text: string, color: string, scale = 1): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % MAX_TEXTS;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -65;
    t.life = 0.85;
    t.maxLife = 0.85;
    t.text = text;
    t.color = color;
    t.scale = scale;
  }

  public consumeEvents(events: SimEvent[]): number {
    let hitstopRequested = 0;
    for (const ev of events) {
      if (ev.text) {
        const isBig =
          ev.type === 'building_collapse' ||
          ev.type === 'special_cast' ||
          ev.type === 'stomp_land' ||
          ev.type === 'cage_rescue' ||
          ev.type === 'stage_clear';
        this.emitText(ev.x, ev.y - 16, ev.text, ev.color ?? '#fde047', isBig ? 1.35 : 1);
      }

      switch (ev.type) {
        case 'punch_hit':
          this.trauma = Math.min(1, this.trauma + 0.18);
          for (let i = 0; i < 6; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 240,
              -80 - Math.random() * 140,
              4 + Math.random() * 4,
              0.38,
              ev.color ?? '#cbd5e1',
              700,
              'chunk'
            );
          }
          break;
        case 'building_hit':
          this.trauma = Math.min(1, this.trauma + 0.32);
          hitstopRequested = Math.max(hitstopRequested, 0.032);
          for (let i = 0; i < 12; i += 1) {
            const isGlass = i % 3 === 0;
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 320,
              -120 - Math.random() * 200,
              isGlass ? 5 : 7,
              0.55,
              isGlass ? '#bae6fd' : ev.color ?? '#94a3b8',
              820,
              isGlass ? 'spark' : 'chunk'
            );
          }
          this.emitParticle(ev.x, ev.y, 0, -25, 22, 0.45, 'rgba(226,232,240,0.45)', -20, 'smoke');
          break;
        case 'building_collapse':
          this.trauma = Math.min(1, this.trauma + 0.78);
          hitstopRequested = Math.max(hitstopRequested, 0.07);
          for (let i = 0; i < 28; i += 1) {
            this.emitParticle(
              ev.x + (Math.random() - 0.5) * 120,
              ev.y + (Math.random() - 0.5) * 140,
              (Math.random() - 0.5) * 280,
              -60 - Math.random() * 220,
              24 + Math.random() * 22,
              0.95,
              i % 2 === 0 ? 'rgba(203,213,225,0.55)' : 'rgba(148,163,184,0.5)',
              -30,
              'smoke'
            );
          }
          for (let i = 0; i < 18; i += 1) {
            this.emitParticle(
              ev.x + (Math.random() - 0.5) * 110,
              ev.y + (Math.random() - 0.5) * 80,
              (Math.random() - 0.5) * 380,
              -160 - Math.random() * 260,
              7 + Math.random() * 6,
              0.75,
              ev.color ?? '#f59e0b',
              920,
              'chunk'
            );
          }
          break;
        case 'stomp_land':
          this.trauma = Math.min(1, this.trauma + 0.55);
          hitstopRequested = Math.max(hitstopRequested, 0.045);
          this.emitParticle(ev.x, ev.y - 6, 0, 0, 18, 0.35, ev.color ?? '#f59e0b', 0, 'ring');
          for (let i = 0; i < 16; i += 1) {
            this.emitParticle(
              ev.x + (Math.random() - 0.5) * 60,
              ev.y - 4,
              (Math.random() - 0.5) * 420,
              -140 - Math.random() * 220,
              6,
              0.5,
              '#e2e8f0',
              860,
              'chunk'
            );
          }
          break;
        case 'special_cast':
          this.trauma = Math.min(1, this.trauma + 0.85);
          hitstopRequested = Math.max(hitstopRequested, 0.065);
          this.emitParticle(ev.x, ev.y, 0, 0, 34, 0.45, ev.color ?? '#38bdf8', 0, 'ring');
          for (let i = 0; i < 24; i += 1) {
            this.emitParticle(
              ev.x + (Math.random() - 0.5) * 140,
              ev.y + (Math.random() - 0.5) * 90,
              (Math.random() - 0.5) * 520,
              (Math.random() - 0.5) * 360,
              7,
              0.55,
              ev.color ?? '#facc15',
              120,
              'spark'
            );
          }
          break;
        case 'enemy_ko':
          this.trauma = Math.min(1, this.trauma + 0.45);
          hitstopRequested = Math.max(hitstopRequested, 0.04);
          this.emitParticle(ev.x, ev.y, 0, 0, 20, 0.32, '#fb923c', 0, 'ring');
          for (let i = 0; i < 18; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 380,
              -90 - Math.random() * 240,
              5 + Math.random() * 5,
              0.52,
              i % 2 === 0 ? '#fb923c' : '#fde047',
              520,
              'spark'
            );
          }
          break;
        case 'player_hurt':
          this.trauma = Math.min(1, this.trauma + 0.42);
          hitstopRequested = Math.max(hitstopRequested, 0.035);
          for (let i = 0; i < 10; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 280,
              -100 - Math.random() * 140,
              5,
              0.42,
              '#ef4444',
              420,
              'spark'
            );
          }
          break;
        case 'pickup':
          for (let i = 0; i < 8; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 160,
              -120 - Math.random() * 90,
              4,
              0.4,
              '#4ade80',
              180,
              'spark'
            );
          }
          break;
        case 'cage_rescue':
          this.trauma = Math.min(1, this.trauma + 0.35);
          hitstopRequested = Math.max(hitstopRequested, 0.035);
          this.emitParticle(ev.x, ev.y, 0, 0, 24, 0.4, '#22d3ee', 0, 'ring');
          for (let i = 0; i < 16; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 280,
              -140 - Math.random() * 140,
              5,
              0.5,
              i % 2 === 0 ? '#22d3ee' : '#fde047',
              240,
              'spark'
            );
          }
          break;
        case 'technician_chomp':
          for (let i = 0; i < 6; i += 1) {
            this.emitParticle(
              ev.x,
              ev.y,
              (Math.random() - 0.5) * 140,
              -90 - Math.random() * 80,
              4,
              0.32,
              i % 2 === 0 ? '#4ade80' : '#f8fafc',
              320,
              'chunk'
            );
          }
          break;
      }
    }
    return hitstopRequested;
  }

  public stepEffects(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'ring') {
        p.size += 360 * dt;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
  }

  private cachedSkyCityId: string | null = null;
  private cachedSkyGroundY = 0;
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedBeamGrad: CanvasGradient | null = null;

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    canvasW: number,
    canvasH: number,
    options: { isTitleTour: boolean; localFocusPlayerId?: string; timeSec: number }
  ): void {
    // Fit world height cleanly while allowing horizontal camera pan across 1760px arena
    const scale = canvasH / world.height;
    const viewWorldW = canvasW / scale;
    const maxCamX = Math.max(0, world.width - viewWorldW);

    let targetCamX = maxCamX * 0.5;
    if (options.isTitleTour) {
      targetCamX = maxCamX * (0.5 + 0.45 * Math.sin(options.timeSec * 0.22));
    } else if (world.players.length > 0) {
      const focus =
        (options.localFocusPlayerId &&
          world.players.find((p) => p.id === options.localFocusPlayerId && p.alive)) ||
        world.players.find((p) => p.alive) ||
        world.players[0];
      targetCamX = Math.max(0, Math.min(maxCamX, focus.x - viewWorldW * 0.5));
    }
    this.cameraX += (targetCamX - this.cameraX) * 0.12;

    const shakeMag = this.trauma * this.trauma * 16;
    const shakeX = shakeMag > 0.2 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

    ctx.save();
    ctx.scale(scale, scale);

    // 1. Sky gradient (cached per city)
    if (
      !this.cachedSkyGrad ||
      this.cachedSkyCityId !== world.city.id ||
      this.cachedSkyGroundY !== world.groundY
    ) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, world.groundY);
      skyGrad.addColorStop(0, world.city.skyTop);
      skyGrad.addColorStop(0.55, world.city.skyMid);
      skyGrad.addColorStop(1, world.city.skyHorizon);
      this.cachedSkyGrad = skyGrad;
      this.cachedSkyCityId = world.city.id;
      this.cachedSkyGroundY = world.groundY;
    }
    if (!this.cachedBeamGrad) {
      const beamGrad = ctx.createLinearGradient(0, 0, 0, -560);
      beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.14)');
      beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      this.cachedBeamGrad = beamGrad;
    }

    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, viewWorldW + 4, world.height);

    // Subtle sun / moon disk in calm sky
    ctx.fillStyle = 'rgba(255, 243, 214, 0.14)';
    ctx.beginPath();
    ctx.arc(viewWorldW * 0.72 - this.cameraX * 0.08, 165, 68, 0, Math.PI * 2);
    ctx.fill();

    // Sweeping searchlights
    ctx.fillStyle = this.cachedBeamGrad;
    for (let i = 0; i < 3; i += 1) {
      const baseX = (i * 520 + 240) - this.cameraX * 0.25;
      const angle = -0.35 + Math.sin(options.timeSec * (0.7 + i * 0.2) + i) * 0.35;
      ctx.save();
      ctx.translate(baseX, world.groundY);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-90, -560);
      ctx.lineTo(90, -560);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Parallax far & mid skylines
    this.drawParallaxSkyline(ctx, viewWorldW, world.groundY, this.cameraX * 0.2, world.city.skylineFar, 120, 95);
    this.drawParallaxSkyline(ctx, viewWorldW, world.groundY, this.cameraX * 0.42, world.city.skylineMid, 80, 145);

    // World space transform with camera + shake
    ctx.save();
    ctx.translate(-this.cameraX + shakeX, shakeY);

    // 3. Street & Sidewalk
    ctx.fillStyle = '#3b4254';
    ctx.fillRect(0, GROUND_Y - 12, world.width, 14);
    ctx.fillStyle = world.city.streetColor;
    ctx.fillRect(0, GROUND_Y, world.width, world.height - GROUND_Y);

    // Road lane dashes
    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
    for (let rx = 20; rx < world.width; rx += 90) {
      ctx.fillRect(rx, GROUND_Y + 42, 46, 6);
    }

    // 4. Destructible Buildings
    for (const b of world.buildings) {
      this.drawBuilding(ctx, b, options.timeSec);
    }

    // 5. Pickups
    for (const pk of world.pickups) {
      this.drawPickup(ctx, pk);
    }

    // 5b. Fleeing Civilians & Lab Technicians
    for (const civ of world.civilians) {
      this.drawCivilian(ctx, civ);
    }

    // 6. Enemies
    for (const en of world.enemies) {
      this.drawEnemy(ctx, en, options.timeSec);
    }

    // 7. Players (Kaiju!)
    for (const p of world.players) {
      this.drawPlayer(ctx, p, options.timeSec, options.isTitleTour);
    }

    // 8. Projectiles
    for (const pr of world.projectiles) {
      ctx.save();
      if (pr.kind === 'beam') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(pr.x - 8, pr.y - 24, 16, 48);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pr.x - 3, pr.y - 24, 6, 48);
      } else {
        ctx.fillStyle = pr.kind === 'rocket' ? '#f97316' : '#facc15';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 9. Pooled Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }

    // 10. Floating Comic Impact Texts
    for (const t of this.texts) {
      if (!t.active) continue;
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(18 * t.scale)}px "Antonio", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090b12';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawParallaxSkyline(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    groundY: number,
    offsetX: number,
    color: string,
    seedStep: number,
    baseH: number
  ): void {
    ctx.fillStyle = color;
    const startIdx = Math.floor(offsetX / seedStep) - 1;
    const count = Math.ceil(viewW / seedStep) + 3;
    for (let i = startIdx; i < startIdx + count; i += 1) {
      const h = baseH + ((Math.abs(Math.sin(i * 19.31)) * 190) | 0);
      const w = seedStep - 6;
      const sx = i * seedStep - offsetX;
      ctx.fillRect(sx, groundY - h, w, h);
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: Building, timeSec: number): void {
    if (b.collapsed) {
      // Rubble pile at street level
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(b.x - 10, GROUND_Y);
      ctx.lineTo(b.x + b.width * 0.28, GROUND_Y - 22);
      ctx.lineTo(b.x + b.width * 0.55, GROUND_Y - 14);
      ctx.lineTo(b.x + b.width * 0.78, GROUND_Y - 26);
      ctx.lineTo(b.x + b.width + 10, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      return;
    }

    const roofY = getBuildingRoofY(b);

    // Rooftop antenna / cornice tailored to architectural style
    if (b.style === 'sandstone') {
      ctx.fillStyle = '#473a32';
      ctx.beginPath();
      ctx.moveTo(b.x - 6, roofY);
      ctx.lineTo(b.x + b.width * 0.5, roofY - 22);
      ctx.lineTo(b.x + b.width + 6, roofY);
      ctx.closePath();
      ctx.fill();
    } else if (b.style === 'glass') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(b.x - 2, roofY - 8, b.width + 4, 8);
      ctx.fillStyle = b.accentColor;
      ctx.fillRect(b.x + b.width * 0.5 - 3, roofY - 52, 6, 44);
    } else if (b.style === 'titanium') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(b.x - 5, roofY - 12, b.width + 10, 12);
      ctx.fillStyle = b.accentColor;
      ctx.fillRect(b.x + 8, roofY - 22, 12, 10);
      ctx.fillRect(b.x + b.width - 20, roofY - 22, 12, 10);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(b.x - 4, roofY - 10, b.width + 8, 10);
      ctx.fillStyle = b.accentColor;
      ctx.fillRect(b.x + b.width * 0.5 - 2, roofY - 36, 4, 26);
    }

    if (b.signText && !b.collapsing) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(b.x + 14, roofY - 28, b.width - 28, 18);
      ctx.strokeStyle = b.accentColor;
      ctx.lineWidth = b.style === 'neon' ? 2.5 : 2;
      ctx.strokeRect(b.x + 14, roofY - 28, b.width - 28, 18);
      ctx.fillStyle = b.accentColor;
      ctx.font = '700 11px "Antonio", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.signText, b.x + b.width * 0.5, roofY - 15);
    }

    for (const cell of b.cells) {
      const rect = getCellWorldRect(b, cell);
      if (rect.y > GROUND_Y) continue;

      if (cell.destroyed) {
        // Dark hollowed steel frame interior
        ctx.fillStyle = '#0f131f';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
        // Exposed rebar cross
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.beginPath();
        ctx.moveTo(rect.x + 4, rect.y + 4);
        ctx.lineTo(rect.x + rect.w - 4, rect.y + rect.h - 4);
        ctx.stroke();
        continue;
      }

      // Intact facade cell
      ctx.fillStyle = cell.hitFlashTimer > 0 ? '#ffffff' : b.baseColor;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      // Architectural facade surface texture
      if (cell.hitFlashTimer <= 0) {
        if (b.style === 'brick') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          ctx.fillRect(rect.x + 2, rect.y + 12, rect.w - 4, 2);
          ctx.fillRect(rect.x + 2, rect.y + 28, rect.w - 4, 2);
        } else if (b.style === 'titanium') {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(rect.x + 3, rect.y + 3, 3, 3);
          ctx.fillRect(rect.x + rect.w - 6, rect.y + 3, 3, 3);
          ctx.fillRect(rect.x + 3, rect.y + rect.h - 6, 3, 3);
          ctx.fillRect(rect.x + rect.w - 6, rect.y + rect.h - 6, 3, 3);
        } else if (b.style === 'neon') {
          ctx.strokeStyle = b.accentColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
        } else if (b.style === 'sandstone') {
          ctx.fillStyle = 'rgba(255, 245, 220, 0.12)';
          ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, 5);
        }
      }

      ctx.strokeStyle = '#0b0f19';
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      // Window frame
      const winPad = b.style === 'glass' ? 5 : 8;
      ctx.fillStyle = cell.content === 'trap' && Math.sin(timeSec * 16) > 0
        ? '#facc15'
        : b.style === 'glass'
          ? '#1e3a5f'
          : '#111827';
      ctx.fillRect(rect.x + winPad, rect.y + winPad, rect.w - winPad * 2, rect.h - winPad * 2);

      if (b.style === 'glass' && cell.content === 'empty') {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
        ctx.beginPath();
        ctx.moveTo(rect.x + winPad, rect.y + winPad + 14);
        ctx.lineTo(rect.x + winPad + 16, rect.y + winPad);
        ctx.lineTo(rect.x + winPad + 24, rect.y + winPad);
        ctx.lineTo(rect.x + winPad, rect.y + winPad + 22);
        ctx.closePath();
        ctx.fill();
      }

      // Subtle window highlight or interior silhouette
      if (cell.content === 'cage') {
        // Glowing Cyan Containment Pod + vertical steel bars
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 8);
        ctx.fillStyle = `rgba(34, 211, 238, ${0.42 * pulse})`;
        ctx.fillRect(rect.x + 10, rect.y + 10, rect.w - 20, rect.h - 20);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2;
        for (let bx = rect.x + 14; bx <= rect.x + rect.w - 14; bx += 7) {
          ctx.beginPath();
          ctx.moveTo(bx, rect.y + 8);
          ctx.lineTo(bx, rect.y + rect.h - 8);
          ctx.stroke();
        }
      } else if (cell.content === 'burger' || cell.content === 'steak') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
        ctx.fillRect(rect.x + 12, rect.y + 14, rect.w - 24, rect.h - 24);
      } else if (cell.content === 'rage') {
        ctx.fillStyle = 'rgba(163, 230, 53, 0.4)';
        ctx.fillRect(rect.x + 14, rect.y + 12, rect.w - 28, rect.h - 22);
      } else if (cell.content === 'trap') {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rect.x + 18, rect.y + 10);
        ctx.lineTo(rect.x + 14, rect.y + 22);
        ctx.lineTo(rect.x + 24, rect.y + 22);
        ctx.lineTo(rect.x + 20, rect.y + 34);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(rect.x + winPad + 3, rect.y + winPad + 3, 6, rect.h - winPad * 2 - 8);
      }

      // Structural cracks when damaged
      if (cell.hp < cell.maxHp * 0.75) {
        ctx.strokeStyle = '#090b12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rect.x + 6, rect.y + 6);
        ctx.lineTo(rect.x + rect.w * 0.5, rect.y + rect.h * 0.55);
        ctx.lineTo(rect.x + rect.w - 8, rect.y + rect.h - 10);
        ctx.stroke();
      }
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: Pickup): void {
    const bobY = pk.y + Math.sin(pk.bobPhase) * 4;
    ctx.save();
    ctx.translate(pk.x, bobY);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();

    if (pk.kind === 'burger' || pk.kind === 'steak') {
      ctx.fillStyle = pk.kind === 'burger' ? '#f59e0b' : '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -2, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-9, -2, 18, 3);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-9, 1, 18, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-8, 5, 16, 4);
    } else if (pk.kind === 'rage') {
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(-7, -10, 14, 20);
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -10, 14, 20);
    } else if (pk.kind === 'ally_cage') {
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-9, -11, 18, 22);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -11, 18, 22);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-2, -3, 4, 6);
    } else {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCivilian(ctx: CanvasRenderingContext2D, civ: Civilian): void {
    ctx.save();
    ctx.translate(civ.x, civ.y);
    ctx.scale(civ.facing, 1);

    const wave = Math.sin(civ.panicPhase) * 4;
    const isTech = civ.kind === 'technician';

    // Legs
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5, -10, 4, 10);
    ctx.fillRect(1, -10, 4, 10);

    // Coat / Torso
    ctx.fillStyle = isTech ? '#f8fafc' : '#38bdf8';
    ctx.fillRect(-6, -24, 12, 14);
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-6, -24, 12, 14);

    // Panicking raised arms
    ctx.strokeStyle = isTech ? '#f8fafc' : '#fde68a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, -21);
    ctx.lineTo(-11, -29 + wave);
    ctx.moveTo(6, -21);
    ctx.lineTo(11, -29 - wave);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -29, 5, 0, Math.PI * 2);
    ctx.fill();
    if (isTech) {
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(0, -31, 5, 3);
    }

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, en: Enemy, timeSec: number): void {
    ctx.save();
    ctx.translate(en.x, en.y);
    if (en.state === 'dying') {
      ctx.rotate(en.spinAngle);
    }

    const isTelegraph = en.state === 'telegraph' && Math.floor(timeSec * 20) % 2 === 0;
    const flash = en.hitFlashTimer > 0;

    if (en.kind === 'tank') {
      ctx.scale(en.facing, 1);
      // Treads
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(-30, -14, 60, 14);
      // Hull
      ctx.fillStyle = flash ? '#ffffff' : isTelegraph ? '#f97316' : '#4d7c0f';
      ctx.fillRect(-24, -28, 48, 15);
      // Turret & barrel
      ctx.fillStyle = flash ? '#ffffff' : '#365314';
      ctx.fillRect(-12, -38, 24, 12);
      ctx.fillRect(10, -35, 24, 5);
    } else if (en.kind === 'chopper') {
      ctx.scale(en.facing, 1);
      // Rotor blur
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      const rotorW = 36 + Math.sin(timeSec * 55) * 14;
      ctx.beginPath();
      ctx.moveTo(-rotorW, -32);
      ctx.lineTo(rotorW, -32);
      ctx.stroke();
      // Fuselage
      ctx.fillStyle = flash ? '#ffffff' : isTelegraph ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.ellipse(0, -16, 26, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tail boom
      ctx.fillRect(-38, -20, 18, 6);
      // Cockpit glass
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(14, -17, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (en.kind === 'trooper') {
      ctx.scale(en.facing, 1);
      ctx.fillStyle = flash ? '#ffffff' : '#1e3a8a';
      ctx.fillRect(-8, -28, 16, 20);
      ctx.fillStyle = flash ? '#ffffff' : isTelegraph ? '#facc15' : '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -33, 6, 0, Math.PI * 2);
      ctx.fill();
      // RPG launcher
      ctx.fillStyle = '#475569';
      ctx.fillRect(-4, -26, 22, 5);
    } else if (en.kind === 'ufo') {
      ctx.fillStyle = flash ? '#ffffff' : isTelegraph ? '#f43f5e' : '#64748b';
      ctx.beginPath();
      ctx.ellipse(0, -12, 34, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -18, 15, Math.PI, 0);
      ctx.fill();
      if (en.state === 'telegraph') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-28, GROUND_Y - en.y);
        ctx.lineTo(28, GROUND_Y - en.y);
        ctx.lineTo(10, -2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Telegraph warning indicator
    if (en.state === 'telegraph') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -en.height - 14, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.font = '700 12px "Antonio", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -en.height - 10);
    }

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    timeSec: number,
    isTitleTour: boolean
  ): void {
    if (!p.alive) return;
    const def = MONSTER_ROSTER[p.monsterId];
    const flash = p.hitFlashTimer > 0;
    const blink = p.invulnTimer > 0 && Math.floor(timeSec * 18) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (blink) ctx.globalAlpha = 0.55;

    // Ground shadow
    if (p.onGround) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Special aura / shockwave beam
    if (p.specialFxTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.specialFxTimer * 2);
      ctx.fillStyle = def.accentColor;
      ctx.beginPath();
      ctx.ellipse(p.facing * 95, -46, 120, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.scale(p.facing * p.scaleX, p.scaleY);

    const stride = p.climbingBuildingId
      ? Math.sin(p.gaitPhase * 1.4) * 8
      : p.onGround
        ? Math.sin(p.gaitPhase) * 9
        : 5;

    const modelStyle = p.modelStyle ?? 'classic';
    const baseColor = p.customColor || def.primaryColor;
    const primary = flash
      ? '#ffffff'
      : modelStyle === 'neon'
        ? '#0f172a'
        : baseColor;
    const secondary = flash
      ? '#ffffff'
      : modelStyle === 'mecha'
        ? '#cbd5e1'
        : def.secondaryColor;
    const accent = flash
      ? '#ffffff'
      : modelStyle === 'neon' && p.customColor
        ? p.customColor
        : def.accentColor;
    const outlineColor = modelStyle === 'neon' ? accent : '#090b12';

    // Tail / dorsal wing for Lizzie, Ralph, Curtis, Ruby
    if (p.monsterId === 'lizzie' || p.monsterId === 'ralph') {
      ctx.fillStyle = primary;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-16, -24);
      ctx.lineTo(-46, -15 + stride * 0.5);
      ctx.lineTo(-18, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.monsterId === 'curtis') {
      ctx.fillStyle = secondary;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, -62);
      ctx.lineTo(-38, -32 + stride * 0.4);
      ctx.lineTo(-18, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.monsterId === 'ruby') {
      ctx.fillStyle = primary;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-16, -28);
      ctx.lineTo(-42, -16 + stride * 0.4);
      ctx.lineTo(-36, -6);
      ctx.lineTo(-16, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Back arm
    ctx.fillStyle = primary;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = modelStyle === 'pixel' ? 2 : 3;
    this.fillStrokeRect(ctx, -28, -54 + stride * 0.3, 12, 16);

    // Legs & clawed feet
    this.fillStrokeRect(ctx, -19 + stride * 0.5, -28, 14, 28);
    this.fillStrokeRect(ctx, 5 - stride * 0.5, -28, 14, 28);
    ctx.fillStyle = secondary;
    ctx.fillRect(-5 + stride * 0.5, -6, 5, 6);
    ctx.fillRect(19 - stride * 0.5, -6, 5, 6);

    // Muscular / Armored / Pixel Torso
    ctx.fillStyle = primary;
    this.fillStrokeRect(ctx, -24, -65, 48, 41);

    if (modelStyle === 'mecha') {
      // Shoulder pauldrons + chest reactor core
      ctx.fillStyle = secondary;
      this.fillStrokeRect(ctx, -28, -68, 14, 12);
      this.fillStrokeRect(ctx, 14, -68, 14, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-13, -58, 26, 26);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -45, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (modelStyle === 'pixel') {
      // Stepped 8-bit chest grid
      ctx.fillStyle = secondary;
      ctx.fillRect(-12, -58, 24, 24);
      ctx.fillStyle = primary;
      ctx.fillRect(-4, -50, 8, 8);
    } else if (modelStyle === 'neon') {
      // Luminous bio-circuit chest markings
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-14, -58, 28, 26);
      ctx.beginPath();
      ctx.moveTo(-8, -52);
      ctx.lineTo(0, -42);
      ctx.lineTo(8, -52);
      ctx.stroke();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3;
    } else {
      // Chest belly plate
      ctx.fillStyle = secondary;
      ctx.fillRect(-13, -58, 26, 28);
    }

    // Head silhouette per kaiju
    ctx.fillStyle = primary;
    ctx.strokeStyle = outlineColor;
    if (p.monsterId === 'lizzie') {
      this.fillStrokeRect(ctx, -15, -89, 36, 25);
      ctx.fillStyle = accent;
      for (let sp = 0; sp < 3; sp += 1) {
        ctx.beginPath();
        ctx.moveTo(-18, -82 + sp * 14);
        ctx.lineTo(-30, -76 + sp * 14);
        ctx.lineTo(-18, -70 + sp * 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(8, -70, 4, 4);
      ctx.fillRect(14, -70, 4, 4);
    } else if (p.monsterId === 'ralph') {
      this.fillStrokeRect(ctx, -16, -89, 32, 25);
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-14, -89);
      ctx.lineTo(-10, -103);
      ctx.lineTo(-2, -89);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, -89);
      ctx.lineTo(7, -103);
      ctx.lineTo(13, -89);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(6, -70, 4, 4);
      ctx.fillRect(12, -70, 4, 4);
    } else if (p.monsterId === 'boris') {
      this.fillStrokeRect(ctx, -18, -92, 36, 27);
      ctx.fillStyle = secondary;
      ctx.fillRect(-10, -71, 20, 4);
    } else if (p.monsterId === 'curtis') {
      this.fillStrokeRect(ctx, -16, -88, 34, 24);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(8, -88);
      ctx.lineTo(24, -104);
      ctx.lineTo(18, -86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.fillRect(-10, -72, 22, 5);
    } else if (p.monsterId === 'ruby') {
      this.fillStrokeRect(ctx, -17, -88, 34, 24);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-6, -88);
      ctx.lineTo(-16, -104);
      ctx.moveTo(8, -88);
      ctx.lineTo(20, -104);
      ctx.stroke();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3;
      ctx.fillStyle = secondary;
      ctx.fillRect(-6, -72, 20, 5);
    } else {
      this.fillStrokeRect(ctx, -18, -90, 36, 26);
      ctx.fillStyle = secondary;
      ctx.fillRect(-9, -81, 24, 15);
      ctx.fillStyle = '#090b12';
      ctx.fillRect(2, -71, 12, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, -71, 3, 2);
      ctx.fillRect(9, -71, 3, 2);
    }

    // Eyes tailored by modelStyle / monster
    if (modelStyle === 'mecha') {
      // Glowing cyber visor strip
      ctx.fillStyle = '#090b12';
      ctx.fillRect(-4, -84, 20, 7);
      ctx.fillStyle = accent;
      ctx.fillRect(0, -82, 15, 3);
    } else if (p.monsterId === 'boris') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(4, -80, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(6, -80, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.monsterId === 'curtis' || modelStyle === 'neon') {
      ctx.fillStyle = accent;
      ctx.fillRect(2, -84, 11, 6);
      ctx.fillStyle = '#090b12';
      ctx.fillRect(8, -83, 3, 4);
    } else {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(3, -83, 9, 5);
      ctx.fillStyle = '#090b12';
      ctx.fillRect(8, -82, 3, 3);
    }

    // Punching arm + claws + comic smear arc
    const punching = p.attackPhase === 'active';
    const windup = p.attackPhase === 'windup';
    const armX = punching ? 24 : windup ? -14 : 12;
    const armY = punching ? -56 : -51 - stride * 0.4;
    ctx.fillStyle = primary;
    ctx.strokeStyle = outlineColor;
    if (p.monsterId === 'ruby') {
      this.fillStrokeRect(ctx, armX, armY - 2, punching ? 30 : 20, 20);
      ctx.fillStyle = accent;
      ctx.fillRect(armX + (punching ? 24 : 14), armY, 8, 5);
      ctx.fillRect(armX + (punching ? 24 : 14), armY + 11, 8, 5);
    } else {
      this.fillStrokeRect(ctx, armX, armY, punching ? 28 : 16, 16);
      ctx.fillStyle = secondary;
      ctx.fillRect(armX + (punching ? 24 : 12), armY + 2, 5, 4);
      ctx.fillRect(armX + (punching ? 24 : 12), armY + 9, 5, 4);
    }

    if (punching) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(48, -48, 20, -0.9, 0.9);
      ctx.stroke();
    }

    ctx.restore();

    // Overhead P1 / P2 / P3 tag (hidden on title tour)
    if (!isTitleTour) {
      ctx.save();
      ctx.font = '700 12px "Antonio", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090b12';
      const label = `P${p.slot + 1}`;
      ctx.strokeText(label, p.x, p.y - 104);
      ctx.fillStyle = def.accentColor;
      ctx.fillText(label, p.x, p.y - 104);
      ctx.restore();
    }
  }

  public renderCharacterPreview(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    w: number,
    h: number,
    timeSec: number
  ): void {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, h - 22, w, 22);
    const previewPlayer: PlayerState = {
      ...player,
      x: w * 0.48,
      y: h - 22,
      facing: 1,
      onGround: true,
      gaitPhase: timeSec * 4,
      scaleX: 1,
      scaleY: 1,
      alive: true,
      invulnTimer: 0,
      hitFlashTimer: 0,
      specialFxTimer: 0,
    };
    this.drawPlayer(ctx, previewPlayer, timeSec, true);
  }

  private fillStrokeRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  }
}

export function drawMonsterPortraitSvgData(id: MonsterId): {
  bg: string;
  accent: string;
  label: string;
} {
  const def = MONSTER_ROSTER[id];
  return {
    bg: def.primaryColor,
    accent: def.accentColor,
    label: def.name,
  };
}
