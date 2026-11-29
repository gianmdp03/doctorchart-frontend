import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';

const leaves = [
  { x: 0.73, phase: 0.2, depth: 0.8, speed: 0.014, tumble: 0.33, roll: -0.5 },
  { x: 0.89, phase: 0.52, depth: 1.5, speed: 0.011, tumble: -0.25, roll: 0.8 },
  { x: 0.82, phase: 0.78, depth: 1.1, speed: 0.017, tumble: 0.29, roll: 1.5 },
  { x: 0.96, phase: 0.32, depth: 0.5, speed: 0.013, tumble: -0.4, roll: -0.8 },
  { x: 0.67, phase: 0.92, depth: 1.9, speed: 0.009, tumble: 0.22, roll: 0.3 },
];

// The last point extends the center vein into a stem. All points share one leaf plane.
const leafOutline = [
  [0, -1],
  [0.22, -0.81],
  [0.4, -0.47],
  [0.46, -0.08],
  [0.32, 0.43],
  [0, 1],
  [-0.29, 0.46],
  [-0.45, 0.03],
  [-0.35, -0.44],
  [-0.18, -0.78],
  [0, 1.27],
];

@Component({
  selector: 'app-dashboard-atmosphere',
  template: '<canvas #canvas aria-hidden="true"></canvas>',
  styleUrl: './dashboard-atmosphere.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class DashboardAtmosphereComponent {
  readonly paused = input(false);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  private context: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private frame = 0;
  private elapsed = 0;
  private lastFrame = 0;
  private visible = false;
  private reducedMotion = false;
  private destroyed = false;
  private readonly projected = new Float32Array(leafOutline.length * 2);

  constructor() {
    effect(() => {
      this.paused();
      this.zone.runOutsideAngular(() => this.updatePlayback());
    });
    afterNextRender(() => this.zone.runOutsideAngular(() => this.initialize()));
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      if (this.frame) cancelAnimationFrame(this.frame);
    });
  }

  private initialize(): void {
    // DOM-only test runners retain the composed CSS background.
    if (typeof CanvasRenderingContext2D === 'undefined') return;
    const canvas = this.canvasRef().nativeElement;
    this.context = canvas.getContext('2d', { alpha: true });
    if (!this.context) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = motion.matches;
    const onMotion = () => {
      this.reducedMotion = motion.matches;
      this.updatePlayback();
    };
    const onVisibility = () => this.updatePlayback();
    motion.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onVisibility);

    const resize = new ResizeObserver(([entry]) => {
      this.width = entry.contentRect.width;
      this.height = entry.contentRect.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(this.width * ratio);
      canvas.height = Math.round(this.height * ratio);
      this.context?.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.draw();
      this.updatePlayback();
    });
    resize.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.updatePlayback();
    });
    intersection.observe(canvas);

    this.destroyRef.onDestroy(() => {
      resize.disconnect();
      intersection.disconnect();
      motion.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onVisibility);
      this.context = null;
    });
  }

  private updatePlayback(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastFrame = 0;
    if (this.destroyed || !this.context) return;
    if (this.paused() || this.reducedMotion || !this.visible || document.hidden) return;
    if (this.width && this.height) this.frame = requestAnimationFrame(this.animate);
  }

  private readonly animate = (timestamp: number): void => {
    if (this.destroyed) return;
    // Thirty painted frames per second keep the slow drift inexpensive.
    if (!this.lastFrame || timestamp - this.lastFrame >= 32) {
      const delta = this.lastFrame ? Math.min((timestamp - this.lastFrame) / 1000, 0.05) : 0;
      this.elapsed += delta;
      this.lastFrame = timestamp;
      this.draw();
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  private draw(): void {
    const ctx = this.context;
    const width = this.width;
    const height = this.height;
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';

    for (let index = 0; index < 7; index++) {
      const phase = index * 1.31;
      const sway = Math.sin(this.elapsed * 0.08 + phase) * width * 0.018;
      const x = width * (0.46 + index * 0.085) + sway;
      const foldWidth = width * (0.05 + (index % 3) * 0.012);
      const fold = ctx.createLinearGradient(x - foldWidth, 0, x + foldWidth, 0);
      fold.addColorStop(0, 'rgba(68, 140, 125, 0)');
      fold.addColorStop(0.38, 'rgba(79, 158, 138, .022)');
      fold.addColorStop(0.6, 'rgba(100, 185, 159, .065)');
      fold.addColorStop(1, 'rgba(68, 140, 125, 0)');
      ctx.fillStyle = fold;
      ctx.beginPath();
      ctx.moveTo(x - foldWidth, 0);
      ctx.bezierCurveTo(
        x + foldWidth * 0.25,
        height * 0.3,
        x - foldWidth * 1.2,
        height * 0.65,
        x - foldWidth * 0.25,
        height,
      );
      ctx.lineTo(x + foldWidth, height);
      ctx.bezierCurveTo(
        x + foldWidth * 0.3,
        height * 0.6,
        x + foldWidth * 1.4,
        height * 0.25,
        x + foldWidth * 0.4,
        0,
      );
      ctx.closePath();
      ctx.fill();
    }

    // Fade the fold tops, then concentrate the light at the lower right.
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, height);
    fade.addColorStop(0, 'rgba(0, 0, 0, .12)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';
    const bloom = ctx.createRadialGradient(
      width * 0.94,
      height * 1.1,
      0,
      width * 0.94,
      height * 1.1,
      width * 0.48,
    );
    bloom.addColorStop(0, 'rgba(93, 174, 138, .13)');
    bloom.addColorStop(0.4, 'rgba(64, 139, 119, .05)');
    bloom.addColorStop(1, 'rgba(64, 139, 119, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'source-over';
    for (const leaf of leaves) this.drawLeaf(ctx, leaf);
  }

  private drawLeaf(ctx: CanvasRenderingContext2D, leaf: (typeof leaves)[number]): void {
    const cycle = (leaf.phase + this.elapsed * leaf.speed) % 1;
    const angle = leaf.phase * 6 + this.elapsed * leaf.tumble;
    const yaw = Math.cos(angle);
    const sinYaw = Math.sin(angle);
    const roll = leaf.roll + Math.sin(this.elapsed * 0.13 + leaf.phase) * 0.35;
    const cosine = Math.cos(roll);
    const sine = Math.sin(roll);
    const x = this.width * leaf.x - Math.cos(angle) * 15 + Math.sin(this.elapsed * 0.1) * 8;
    const y = -25 + cycle * (this.height + 50);
    const scale = Math.min(17, this.width * 0.018) / (1 + leaf.depth * 0.35);
    const alpha = Math.min(1, cycle * 10, (1 - cycle) * 10) * 0.22;

    for (let index = 0; index < leafOutline.length; index++) {
      const [localX, localY] = leafOutline[index];
      const rotatedX = localX * yaw;
      const depth = localX * sinYaw;
      const perspective = 4 / (4 + depth * 0.25);
      this.projected[index * 2] = x + (rotatedX * cosine - localY * sine) * scale * perspective;
      this.projected[index * 2 + 1] = y + (rotatedX * sine + localY * cosine) * scale * perspective;
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = yaw >= 0 ? '#83bba0' : '#acc7b1';
    ctx.beginPath();
    ctx.moveTo(this.projected[0], this.projected[1]);
    for (let index = 1; index < 10; index++)
      ctx.lineTo(this.projected[index * 2], this.projected[index * 2 + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c6d9c9';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(this.projected[0], this.projected[1]);
    ctx.lineTo(this.projected[20], this.projected[21]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
