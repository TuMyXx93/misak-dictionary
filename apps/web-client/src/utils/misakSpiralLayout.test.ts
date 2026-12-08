import { describe, expect, it } from 'vitest';
import { computeMisakSpiralLayout } from './misakSpiralLayout';

const VIEWPORTS = [
  {
    name: 'desktop-1440x900',
    width: 1152,
    height: 670,
    profile: 'standard' as const,
    iconOnly: false,
  },
  {
    name: 'desktop-1366x768',
    width: 1152,
    height: 440,
    profile: 'standard' as const,
    iconOnly: false,
  },
  {
    name: 'desktop-1280x720',
    width: 1152,
    height: 390,
    profile: 'standard' as const,
    iconOnly: false,
  },
  {
    name: 'desktop-1024x768',
    width: 960,
    height: 500,
    profile: 'standard' as const,
    iconOnly: false,
  },
  {
    name: 'tablet-768x1024',
    width: 704,
    height: 760,
    profile: 'standard' as const,
    iconOnly: false,
  },
  {
    name: 'mobile-390x844',
    width: 366,
    height: 580,
    profile: 'portrait-compact' as const,
    iconOnly: false,
  },
  {
    name: 'mobile-390x800',
    width: 366,
    height: 500,
    profile: 'portrait-compact' as const,
    iconOnly: false,
  },
  {
    name: 'mobile-375x667',
    width: 351,
    height: 420,
    profile: 'portrait-compact' as const,
    iconOnly: false,
  },
  {
    name: 'mobile-landscape-667x375',
    width: 643,
    height: 220,
    profile: 'landscape-compact' as const,
    iconOnly: true,
  },
  {
    name: 'mobile-landscape-800x360',
    width: 776,
    height: 220,
    profile: 'landscape-compact' as const,
    iconOnly: true,
  },
];

function extractPathVertices(svgPath: string): Array<{ x: number; y: number }> {
  const vertices: Array<{ x: number; y: number }> = [];
  const commandRegex = /([ML])\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g;
  for (const match of svgPath.matchAll(commandRegex)) {
    vertices.push({ x: Number.parseFloat(match[2]), y: Number.parseFloat(match[3]) });
  }
  return vertices;
}

function findNodeVertexIndex(
  vertices: ReadonlyArray<{ x: number; y: number }>,
  xPx: number,
  yPx: number,
): number {
  let bestIndex = -1;
  let bestDist = Infinity;
  for (let i = 0; i < vertices.length; i += 1) {
    const v = vertices[i];
    if (!v) continue;
    const dist = Math.hypot(v.x - xPx, v.y - yPx);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  }
  return bestIndex;
}

describe('computeMisakSpiralLayout (Spec 021 R-007)', () => {
  it('ubica los 6 campos en sentido horario desde el centro Ya hacia Namui nu pirɵ con etiquetas visibles', () => {
    const layout = computeMisakSpiralLayout({
      count: 6,
      width: 1152,
      height: 670,
      profile: 'standard',
    });

    expect(layout.mode).toBe('full-label');
    expect(layout.nodes).toHaveLength(6);
    expect(layout.svgPath.startsWith('M ')).toBe(true);

    const [ya, yaTul, traTul, kauUshamera, tusrmera, namui] = layout.nodes;

    expect(ya.xPct).toBeCloseTo(50, 0);
    expect(ya.yPct).toBeGreaterThanOrEqual(44);
    expect(ya.yPct).toBeLessThanOrEqual(54);
    expect(yaTul.yPct).toBeGreaterThan(ya.yPct + 12);
    expect(traTul.xPct).toBeLessThan(ya.xPct - 15);
    expect(kauUshamera.xPct).toBeLessThan(ya.xPct);
    expect(kauUshamera.yPct).toBeLessThan(ya.yPct - 12);
    expect(tusrmera.xPct).toBeGreaterThan(ya.xPct);
    expect(tusrmera.yPct).toBeLessThan(ya.yPct - 12);
    expect(namui.xPct).toBeGreaterThan(ya.xPct + 20);
  });

  it('conserva etiquetas Namtrik visibles en desktop y móvil vertical, degrada solo en landscape compacto, garantiza 0.0 px de desvío y suaviza excentricidad', () => {
    for (const vp of VIEWPORTS) {
      const layout = computeMisakSpiralLayout({
        count: 6,
        width: vp.width,
        height: vp.height,
        profile: vp.profile,
      });

      if (vp.iconOnly) {
        expect(layout.mode).toBe('icon-only');
      } else {
        expect(layout.mode).not.toBe('icon-only');
      }

      const vertices = extractPathVertices(layout.svgPath);
      expect(vertices.length).toBeGreaterThanOrEqual(30);
      expect(vertices[0]?.x).toBeCloseTo(layout.nodes[0]?.xPx ?? 0, 1);
      expect(vertices[0]?.y).toBeCloseTo(layout.nodes[0]?.yPx ?? 0, 1);
      const lastVertex = vertices[vertices.length - 1];
      const lastNode = layout.nodes[layout.nodes.length - 1];
      expect(lastVertex?.x).toBeCloseTo(lastNode?.xPx ?? 0, 1);
      expect(lastVertex?.y).toBeCloseTo(lastNode?.yPx ?? 0, 1);

      const nodeIndices = layout.nodes.map((node) => {
        expect(node.xPx).toBeGreaterThan(20);
        expect(node.xPx).toBeLessThan(vp.width - 20);
        expect(node.yPx).toBeGreaterThan(20);
        expect(node.yPx).toBeLessThan(vp.height - 20);
        const idx = findNodeVertexIndex(vertices, node.xPx, node.yPx);
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(
          Math.hypot(vertices[idx].x - node.xPx, vertices[idx].y - node.yPx),
        ).toBeLessThanOrEqual(0.02);
        return idx;
      });

      // Salida horaria desde Ya hacia la derecha antes de curvar hacia Ya tul
      const ya = layout.nodes[0];
      const yaTulVertexIdx = nodeIndices[1] ?? 1;
      const arcToYaTul = vertices.slice(0, yaTulVertexIdx + 1);
      const maxXArc0 = Math.max(...arcToYaTul.map((v) => v.x));
      expect(maxXArc0).toBeGreaterThan((ya?.xPx ?? 0) + 15);

      // Curvatura convexa horaria y continua (sin quiebre en V) al atravesar Ya tul
      const vPrev = vertices[yaTulVertexIdx - 1];
      const vAt = vertices[yaTulVertexIdx];
      const vNext = vertices[yaTulVertexIdx + 1];
      expect(vPrev && vAt && vNext).toBeTruthy();
      if (vPrev && vAt && vNext) {
        const v1x = vAt.x - vPrev.x;
        const v1y = vAt.y - vPrev.y;
        const v2x = vNext.x - vAt.x;
        const v2y = vNext.y - vAt.y;
        const cross = v1x * v2y - v1y * v2x;
        const dot = v1x * v2x + v1y * v2y;
        const turnDeg = Math.atan2(cross, dot) * (180 / Math.PI);
        expect(turnDeg).toBeGreaterThan(0);
        expect(turnDeg).toBeLessThan(15);
      }

      // Excentricidad horizontal moderada en escenarios anchos / landscape (rx <= 1.55 * ry)
      if (vp.width / vp.height >= 1.7) {
        const xs = layout.nodes.map((n) => n.xPx);
        const ys = layout.nodes.map((n) => n.yPx);
        const spanX = Math.max(...xs) - Math.min(...xs);
        const spanY = Math.max(...ys) - Math.min(...ys);
        expect(spanX / Math.max(1, spanY)).toBeLessThanOrEqual(2.05);
      }

      for (let i = 0; i < layout.nodes.length; i += 1) {
        for (let j = i + 1; j < layout.nodes.length; j += 1) {
          const dist = Math.hypot(
            layout.nodes[i].xPx - layout.nodes[j].xPx,
            layout.nodes[i].yPx - layout.nodes[j].yPx,
          );
          expect(dist).toBeGreaterThanOrEqual(48);
        }
      }
    }
  });

  it('escala dinámicamente a N = 4, 6 y 8 campos con interpolación exacta en cada centro nodal', () => {
    for (const count of [4, 6, 8]) {
      const layout = computeMisakSpiralLayout({
        count,
        width: 1152,
        height: 670,
        profile: 'standard',
      });

      expect(layout.nodes).toHaveLength(count);
      const unique = new Set(layout.nodes.map((n) => `${n.xPct},${n.yPct}`));
      expect(unique.size).toBe(count);

      const vertices = extractPathVertices(layout.svgPath);
      expect(vertices.length).toBeGreaterThanOrEqual(20);
      expect(vertices[0]?.x).toBeCloseTo(layout.nodes[0]?.xPx ?? 0, 1);
      expect(vertices[0]?.y).toBeCloseTo(layout.nodes[0]?.yPx ?? 0, 1);
      const lastVertex = vertices[vertices.length - 1];
      const lastNode = layout.nodes[layout.nodes.length - 1];
      expect(lastVertex?.x).toBeCloseTo(lastNode?.xPx ?? 0, 1);
      expect(lastVertex?.y).toBeCloseTo(lastNode?.yPx ?? 0, 1);

      layout.nodes.forEach((node) => {
        expect(node.xPct).toBeGreaterThan(4);
        expect(node.xPct).toBeLessThan(96);
        expect(node.yPct).toBeGreaterThan(4);
        expect(node.yPct).toBeLessThan(96);
        const idx = findNodeVertexIndex(vertices, node.xPx, node.yPx);
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(
          Math.hypot(vertices[idx].x - node.xPx, vertices[idx].y - node.yPx),
        ).toBeLessThanOrEqual(0.02);
      });
    }
  });
});
