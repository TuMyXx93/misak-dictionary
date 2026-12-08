/**
 * Geometría paramétrica de la Espiral de Cosmovisión Misak (Spec 021 R-007 / ADR-0016).
 *
 * Recorrido horario desde el centro hacia afuera basado en el modelo comunitario (`modelo-hero.jpeg`):
 * 0: Ya (centro)
 * 1: Ya tul (abajo, ~6h)
 * 2: Tra tul (izquierda, ~9h)
 * 3: Kau ushamera (arriba-izquierda, ~10:30h)
 * 4: Tusrmera (arriba-derecha, ~1h)
 * 5: Namui nu pirɵ (derecha, ~3h)
 * Interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)`), muestreada cada
 * `~3.5°` atravesando exactamente `P₀..P_{N-1}` (`0.0 px` de desvío) y moderando la excentricidad
 * horizontal (`rx <= 1.55 · ry`) cuando no compromete colisiones.
 */

export type SpiralDisplayMode = 'full-label' | 'compact-label' | 'icon-only';

export type SpiralStageProfile = 'standard' | 'portrait-compact' | 'landscape-compact';

export interface SpiralNodePosition {
  readonly index: number;
  readonly xPct: number;
  readonly yPct: number;
  readonly xPx: number;
  readonly yPx: number;
  readonly angleDeg: number;
}

export interface SpiralLayoutInput {
  readonly count: number;
  readonly width: number;
  readonly height: number;
  readonly profile?: SpiralStageProfile;
}

export interface SpiralLayoutResult {
  readonly mode: SpiralDisplayMode;
  readonly viewBoxWidth: number;
  readonly viewBoxHeight: number;
  readonly nodes: ReadonlyArray<SpiralNodePosition>;
  readonly svgPath: string;
}

interface NodeExtent {
  readonly halfW: number;
  readonly topExtent: number;
  readonly bottomExtent: number;
  readonly gap: number;
}

/** Ángulos en grados (pantalla: 0° = 3h, 90° = 6h, 180° = 9h, 270° = 12h, horario). */
const CANONICAL_ANGLES_DEG: readonly number[] = [0, 90, 180, 234, 302, 356];
const MAX_CANONICAL_ANGLE_DEG = 356;
const RAD_PER_DEG = Math.PI / 180;
const MAX_HORIZONTAL_ASPECT_RATIO = 1.55;
const SAMPLE_STEP_DEG = 3.5;

function resolveAnglesForCount(count: number): number[] {
  const safeCount = Math.max(1, count);
  return Array.from({ length: safeCount }, (_, i) =>
    i < CANONICAL_ANGLES_DEG.length
      ? CANONICAL_ANGLES_DEG[i]
      : MAX_CANONICAL_ANGLE_DEG + (i - CANONICAL_ANGLES_DEG.length + 1) * 54,
  );
}

function estimateNodeExtent(mode: SpiralDisplayMode): NodeExtent {
  if (mode === 'icon-only') {
    return { halfW: 25, topExtent: 25, bottomExtent: 25, gap: 6 };
  }
  if (mode === 'compact-label') {
    return { halfW: 44, topExtent: 25, bottomExtent: 48, gap: 4 };
  }
  return { halfW: 60, topExtent: 25, bottomExtent: 52, gap: 6 };
}

function boxesCollideWithGap(
  nodes: ReadonlyArray<SpiralNodePosition>,
  width: number,
  height: number,
  mode: SpiralDisplayMode,
): boolean {
  const { halfW, topExtent, bottomExtent, gap } = estimateNodeExtent(mode);

  for (const node of nodes) {
    if (
      node.xPx - halfW < 2 ||
      node.xPx + halfW > width - 2 ||
      node.yPx - topExtent < 2 ||
      node.yPx + bottomExtent > height - 2
    ) {
      return true;
    }
  }

  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const overlapX = Math.abs(a.xPx - b.xPx) < halfW * 2 + gap;
      const overlapY =
        a.yPx < b.yPx
          ? b.yPx - a.yPx < bottomExtent + topExtent + gap
          : a.yPx - b.yPx < bottomExtent + topExtent + gap;
      if (overlapX && overlapY) {
        return true;
      }
    }
  }

  return false;
}

function clampEndpointSlope(slope: number, secant: number, minPositiveFraction = 0): number {
  if (Math.abs(secant) < 1e-9) return 0;
  let bounded =
    Math.sign(slope) !== Math.sign(secant)
      ? 0
      : Math.abs(slope) > 3 * Math.abs(secant)
        ? 3 * secant
        : slope;
  if (minPositiveFraction > 0 && secant > 0) {
    bounded = Math.max(bounded, secant * minPositiveFraction);
  }
  return bounded;
}

/**
 * Calcula pendientes `C¹` monótonas (Fritsch-Carlson / PCHIP) para `ρ(θ)`.
 * Garantiza salida positiva en `θ₀ = 0°` (hacia la derecha desde `Ya`) y continuidad `C¹` en los nudos.
 */
function computeMonotoneSlopes(ts: readonly number[], ys: readonly number[]): number[] {
  const n = ts.length;
  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dt = Math.max(1e-6, ts[i + 1] - ts[i]);
    h.push(dt);
    delta.push((ys[i + 1] - ys[i]) / dt);
  }

  const m = new Array<number>(n).fill(0);
  if (n < 2) return m;
  if (n === 2) {
    m[0] = delta[0];
    m[1] = delta[0];
    return m;
  }

  const d0 = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / (h[0] + h[1]);
  m[0] = clampEndpointSlope(d0, delta[0], 0.5);

  const dn =
    ((2 * h[n - 2] + h[n - 3]) * delta[n - 2] - h[n - 2] * delta[n - 3]) / (h[n - 2] + h[n - 3]);
  m[n - 1] = clampEndpointSlope(dn, delta[n - 2]);

  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  // Guarda Fritsch-Carlson para evitar sobrepasos no monótonos entre nudos consecutivos
  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(delta[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const alpha = m[i] / delta[i];
    const beta = m[i + 1] / delta[i];
    const norm = Math.hypot(alpha, beta);
    if (norm > 3) {
      const tau = 3 / norm;
      m[i] = tau * alpha * delta[i];
      m[i + 1] = tau * beta * delta[i];
    }
  }

  return m;
}

function evalCubicHermite(
  t: number,
  t0: number,
  t1: number,
  y0: number,
  y1: number,
  m0: number,
  m1: number,
): number {
  const h = Math.max(1e-6, t1 - t0);
  const s = (t - t0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * y0 +
    (s3 - 2 * s2 + s) * h * m0 +
    (-2 * s3 + 3 * s2) * y1 +
    (s3 - s2) * h * m1
  );
}

/**
 * Construye `svgPath` mediante interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)`),
 * muestreada cada `~3.5°` e incluyendo explícitamente cada vértice exacto `P₀..P_{N-1}` sin cola sobrante.
 */
function buildPolarHermitePath(
  nodes: ReadonlyArray<SpiralNodePosition>,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): string {
  if (nodes.length === 0) return '';
  const first = nodes[0];
  if (!first || nodes.length === 1) {
    return first ? `M ${first.xPx.toFixed(2)} ${first.yPx.toFixed(2)}` : '';
  }

  const thetas: number[] = [0];
  const rhos: number[] = [0];

  for (let k = 1; k < nodes.length; k += 1) {
    const node = nodes[k];
    if (!node) continue;
    const nx = (node.xPx - cx) / rx;
    const ny = (node.yPx - cy) / ry;
    const rho = Math.hypot(nx, ny);
    let theta = Math.atan2(ny, nx);
    const prevTheta = thetas[thetas.length - 1] ?? 0;
    while (theta <= prevTheta + 1e-4) {
      theta += Math.PI * 2;
    }
    thetas.push(theta);
    rhos.push(rho);
  }

  const slopes = computeMonotoneSlopes(thetas, rhos);
  const commands = [`M ${first.xPx.toFixed(2)} ${first.yPx.toFixed(2)}`];

  for (let k = 0; k < nodes.length - 1; k += 1) {
    const nextNode = nodes[k + 1];
    if (!nextNode) continue;
    const t0 = thetas[k] ?? 0;
    const t1 = thetas[k + 1] ?? t0;
    const r0 = rhos[k] ?? 0;
    const r1 = rhos[k + 1] ?? r0;
    const m0 = slopes[k] ?? 0;
    const m1 = slopes[k + 1] ?? 0;
    const spanDeg = (t1 - t0) / RAD_PER_DEG;
    const steps = Math.max(2, Math.ceil(spanDeg / SAMPLE_STEP_DEG));

    for (let s = 1; s < steps; s += 1) {
      const t = t0 + ((t1 - t0) * s) / steps;
      const rho = evalCubicHermite(t, t0, t1, r0, r1, m0, m1);
      const x = cx + rx * rho * Math.cos(t);
      const y = cy + ry * rho * Math.sin(t);
      commands.push(`L ${x.toFixed(2)} ${y.toFixed(2)}`);
    }

    commands.push(`L ${nextNode.xPx.toFixed(2)} ${nextNode.yPx.toFixed(2)}`);
  }

  return commands.join(' ');
}

function computeGeometry(
  count: number,
  width: number,
  height: number,
  mode: SpiralDisplayMode,
): { nodes: SpiralNodePosition[]; svgPath: string } {
  const safeW = Math.max(240, width);
  const safeH = Math.max(180, height);
  const angles = resolveAnglesForCount(count);
  const firstOuterAngle = angles[1] ?? 90;
  const maxAngle = Math.max(
    MAX_CANONICAL_ANGLE_DEG,
    angles[angles.length - 1] ?? MAX_CANONICAL_ANGLE_DEG,
  );
  const { halfW, topExtent, bottomExtent, gap } = estimateNodeExtent(mode);

  const marginX = Math.max(28, halfW + 4);
  const marginTop = Math.max(28, topExtent + 4);
  const marginBottom = Math.max(28, bottomExtent + 4);
  const cx = safeW * 0.5;
  const cy = marginTop + (safeH - marginTop - marginBottom) * 0.5;
  const rawRx = Math.max(40, safeW / 2 - marginX);
  const ry = Math.max(40, (safeH - marginTop - marginBottom) / 2);
  const cappedRx = Math.min(rawRx, Math.max(40, ry * MAX_HORIZONTAL_ASPECT_RATIO));

  // Asegura separación radial limpia entre Ya (0°) y Ya tul (90°) para preservar etiquetas Namtrik sin solapes
  const minClearanceNorm = Math.min(0.88, Math.max(0.56, (topExtent + bottomExtent + gap) / ry));
  const span = Math.max(1, maxAngle - firstOuterAngle);

  const buildNodesForRadius = (rxValue: number): SpiralNodePosition[] =>
    angles.map((angleDeg, index) => {
      const u = Math.max(0, (angleDeg - firstOuterAngle) / span);
      const rNorm = angleDeg <= 0 ? 0 : minClearanceNorm + (1 - minClearanceNorm) * u ** 0.78;
      const rad = angleDeg * RAD_PER_DEG;
      const rawX = angleDeg <= 0 ? cx : cx + rxValue * rNorm * Math.cos(rad);
      const rawY = angleDeg <= 0 ? cy : cy + ry * rNorm * Math.sin(rad);
      const xPx = Number(Math.min(Math.max(rawX, halfW + 4), safeW - halfW - 4).toFixed(2));
      const yPx = Number(
        Math.min(Math.max(rawY, topExtent + 4), safeH - bottomExtent - 4).toFixed(2),
      );
      return {
        index,
        angleDeg,
        xPx,
        yPx,
        xPct: Number(((xPx / safeW) * 100).toFixed(2)),
        yPct: Number(((yPx / safeH) * 100).toFixed(2)),
      };
    });

  let rx = cappedRx;
  let nodes = buildNodesForRadius(cappedRx);
  if (cappedRx < rawRx && mode !== 'icon-only' && boxesCollideWithGap(nodes, safeW, safeH, mode)) {
    const rawNodes = buildNodesForRadius(rawRx);
    if (!boxesCollideWithGap(rawNodes, safeW, safeH, mode)) {
      rx = rawRx;
      nodes = rawNodes;
    }
  }

  return {
    nodes,
    svgPath: buildPolarHermitePath(nodes, cx, cy, rx, ry),
  };
}

/**
 * Calcula las coordenadas porcentuales de la espiral, el trazado polar Hermite `<path>`
 * y el modo visual óptimo preservando etiquetas en escritorio/móvil vertical sin solapamientos.
 */
export function computeMisakSpiralLayout({
  count,
  width,
  height,
  profile,
}: SpiralLayoutInput): SpiralLayoutResult {
  const safeW = Math.max(240, width);
  const safeH = Math.max(180, height);
  const safeCount = Math.max(1, count);

  const candidateModes: SpiralDisplayMode[] =
    profile === 'landscape-compact' || safeH < 280 || safeW < 320
      ? ['icon-only']
      : safeW < 640 || safeH < 360
        ? ['compact-label', 'icon-only']
        : ['full-label', 'compact-label', 'icon-only'];

  for (const mode of candidateModes) {
    const { nodes, svgPath } = computeGeometry(safeCount, safeW, safeH, mode);
    if (mode === 'icon-only' || !boxesCollideWithGap(nodes, safeW, safeH, mode)) {
      return {
        mode,
        viewBoxWidth: Math.round(safeW),
        viewBoxHeight: Math.round(safeH),
        nodes,
        svgPath,
      };
    }
  }

  const fallback = computeGeometry(safeCount, safeW, safeH, 'icon-only');
  return {
    mode: 'icon-only',
    viewBoxWidth: Math.round(safeW),
    viewBoxHeight: Math.round(safeH),
    nodes: fallback.nodes,
    svgPath: fallback.svgPath,
  };
}
