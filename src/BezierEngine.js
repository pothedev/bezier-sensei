/**
 * BezierEngine.js
 * Pure mathematical engine for cubic Bézier curves:
 * - Centripetal Catmull–Rom spline to cubic Bézier segment conversion
 * - Parametric evaluation B(t)
 * - First derivative B'(t) (tangent / velocity)
 * - Second derivative B''(t) (acceleration)
 * - Curvature κ(t) and normal vectors
 * - Arc length estimation and SVG path serialization
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});

  const EPS = 1e-4;
  const ALPHA = 0.5; // Centripetal Catmull-Rom prevents cusps & self-intersections

  function dist(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return Math.hypot(dx, dy);
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  /**
   * Convert an ordered array of anchor points into an array of cubic Bézier segments.
   * Each segment has shape: { p0, p1, p2, p3 } where each point is { x, y }.
   *
   * Handles edge cases:
   * - 0 or 1 points -> [] (single point is rendered as an ink dot)
   * - 2 points -> 1 cubic segment with 1/3 and 2/3 control points
   * - 3+ points -> Centripetal Catmull–Rom converted to cubic Bézier segments
   */
  function anchorsToCubicSegments(anchors) {
    if (!anchors || anchors.length < 2) {
      return [];
    }

    if (anchors.length === 2) {
      const a = anchors[0];
      const b = anchors[1];
      return [
        {
          p0: { x: a.x, y: a.y },
          p1: { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 },
          p2: { x: a.x + (2 * (b.x - a.x)) / 3, y: a.y + (2 * (b.y - a.y)) / 3 },
          p3: { x: b.x, y: b.y },
        },
      ];
    }

    const n = anchors.length;
    // Reflect virtual phantom endpoints so start/end tangents follow natural stroke direction
    const firstGhost = {
      x: 2 * anchors[0].x - anchors[1].x,
      y: 2 * anchors[0].y - anchors[1].y,
    };
    const lastGhost = {
      x: 2 * anchors[n - 1].x - anchors[n - 2].x,
      y: 2 * anchors[n - 1].y - anchors[n - 2].y,
    };

    const pts = [firstGhost, ...anchors, lastGhost];
    const segments = [];

    for (let i = 1; i < pts.length - 2; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2];

      const d01 = Math.max(Math.pow(dist(p0, p1), ALPHA), EPS);
      const d12 = Math.max(Math.pow(dist(p1, p2), ALPHA), EPS);
      const d23 = Math.max(Math.pow(dist(p2, p3), ALPHA), EPS);

      const d01Sq = d01 * d01;
      const d12Sq = d12 * d12;
      const d23Sq = d23 * d23;

      const denom1 = 3 * d01 * (d01 + d12);
      const denom2 = 3 * d23 * (d23 + d12);

      const c1 = {
        x:
          (d01Sq * p2.x - d12Sq * p0.x + (2 * d01Sq + 3 * d01 * d12 + d12Sq) * p1.x) /
          denom1,
        y:
          (d01Sq * p2.y - d12Sq * p0.y + (2 * d01Sq + 3 * d01 * d12 + d12Sq) * p1.y) /
          denom1,
      };

      const c2 = {
        x:
          (d23Sq * p1.x - d12Sq * p3.x + (2 * d23Sq + 3 * d23 * d12 + d12Sq) * p2.x) /
          denom2,
        y:
          (d23Sq * p1.y - d12Sq * p3.y + (2 * d23Sq + 3 * d23 * d12 + d12Sq) * p2.y) /
          denom2,
      };

      segments.push({
        p0: { x: p1.x, y: p1.y },
        p1: c1,
        p2: c2,
        p3: { x: p2.x, y: p2.y },
      });
    }

    return segments;
  }

  /**
   * Evaluate cubic Bézier curve at parameter t in [0, 1]:
   * B(t) = (1 - t)^3 P0 + 3(1 - t)^2 t P1 + 3(1 - t) t^2 P2 + t^3 P3
   */
  function evaluate(seg, t) {
    const u = 1 - t;
    const u2 = u * u;
    const u3 = u2 * u;
    const t2 = t * t;
    const t3 = t2 * t;

    return {
      x: u3 * seg.p0.x + 3 * u2 * t * seg.p1.x + 3 * u * t2 * seg.p2.x + t3 * seg.p3.x,
      y: u3 * seg.p0.y + 3 * u2 * t * seg.p1.y + 3 * u * t2 * seg.p2.y + t3 * seg.p3.y,
    };
  }

  /**
   * First derivative B'(t) (tangent / velocity vector):
   * B'(t) = 3(1 - t)^2 (P1 - P0) + 6(1 - t)t (P2 - P1) + 3t^2 (P3 - P2)
   */
  function firstDerivative(seg, t) {
    const u = 1 - t;
    const a = 3 * u * u;
    const b = 6 * u * t;
    const c = 3 * t * t;

    return {
      x:
        a * (seg.p1.x - seg.p0.x) +
        b * (seg.p2.x - seg.p1.x) +
        c * (seg.p3.x - seg.p2.x),
      y:
        a * (seg.p1.y - seg.p0.y) +
        b * (seg.p2.y - seg.p1.y) +
        c * (seg.p3.y - seg.p2.y),
    };
  }

  /**
   * Second derivative B''(t) (acceleration vector):
   * B''(t) = 6(1 - t)(P2 - 2P1 + P0) + 6t(P3 - 2P2 + P1)
   */
  function secondDerivative(seg, t) {
    const u = 1 - t;
    const a = 6 * u;
    const b = 6 * t;

    return {
      x:
        a * (seg.p2.x - 2 * seg.p1.x + seg.p0.x) +
        b * (seg.p3.x - 2 * seg.p2.x + seg.p1.x),
      y:
        a * (seg.p2.y - 2 * seg.p1.y + seg.p0.y) +
        b * (seg.p3.y - 2 * seg.p2.y + seg.p1.y),
    };
  }

  /**
   * Signed curvature κ(t) = (x'y'' - y'x'') / (x'^2 + y'^2)^(3/2)
   */
  function signedCurvature(seg, t) {
    const d1 = firstDerivative(seg, t);
    const d2 = secondDerivative(seg, t);
    const speedSq = d1.x * d1.x + d1.y * d1.y;
    if (speedSq < 1e-6) return 0;
    const cross = d1.x * d2.y - d1.y * d2.x;
    return cross / Math.pow(speedSq, 1.5);
  }

  /**
   * Unsigned curvature |κ(t)|
   */
  function curvature(seg, t) {
    return Math.abs(signedCurvature(seg, t));
  }

  /**
   * Unit tangent and unit normal at t
   */
  function frameAt(seg, t) {
    const pos = evaluate(seg, t);
    const d1 = firstDerivative(seg, t);
    const d2 = secondDerivative(seg, t);
    const speed = Math.hypot(d1.x, d1.y) || 1;
    const tangent = { x: d1.x / speed, y: d1.y / speed };
    const normal = { x: -tangent.y, y: tangent.x };
    const kSigned = signedCurvature(seg, t);
    return {
      pos,
      d1,
      d2,
      tangent,
      normal,
      curvature: Math.abs(kSigned),
      signedCurvature: kSigned,
    };
  }

  /**
   * Approximate arc length of a cubic segment by sampling
   */
  function segmentArcLength(seg, steps = 24) {
    let len = 0;
    let prev = evaluate(seg, 0);
    for (let i = 1; i <= steps; i++) {
      const curr = evaluate(seg, i / steps);
      len += dist(prev, curr);
      prev = curr;
    }
    return len;
  }

  /**
   * Build an SVG path `d` string from anchor points using genuine cubic Bézier `C` commands.
   * For a single anchor point, returns a tiny degenerate dot path `M x y L x+0.01 y`
   * so `stroke-linecap: round` renders a crisp calligraphic dot in SVG & PNG export.
   */
  function anchorsToSvgPath(anchors) {
    if (!anchors || anchors.length === 0) return '';
    if (anchors.length === 1) {
      const p = anchors[0];
      return `M ${round2(p.x)} ${round2(p.y)} L ${round2(p.x + 0.01)} ${round2(p.y)}`;
    }
    const segments = anchorsToCubicSegments(anchors);
    return segmentsToSvgPath(segments);
  }

  function segmentsToSvgPath(segments) {
    if (!segments || segments.length === 0) return '';
    const first = segments[0].p0;
    let d = `M ${round2(first.x)} ${round2(first.y)}`;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      d += ` C ${round2(s.p1.x)} ${round2(s.p1.y)}, ${round2(s.p2.x)} ${round2(s.p2.y)}, ${round2(s.p3.x)} ${round2(s.p3.y)}`;
    }
    return d;
  }

  /**
   * Compute summary telemetry across all strokes (each stroke is an array of anchor points)
   */
  function analyzeStrokes(strokes) {
    let totalSegments = 0;
    let totalLength = 0;
    let maxCurv = 0;
    let lastSegment = null;

    for (const anchors of strokes) {
      const segs = anchorsToCubicSegments(anchors);
      totalSegments += segs.length;
      for (const seg of segs) {
        totalLength += segmentArcLength(seg, 16);
        for (let k = 0; k <= 10; k++) {
          const c = curvature(seg, k / 10);
          if (c > maxCurv && Number.isFinite(c)) {
            maxCurv = c;
          }
        }
        lastSegment = seg;
      }
    }

    return {
      totalSegments,
      totalLength,
      maxCurvature: maxCurv,
      lastSegment,
    };
  }

  NS.BezierEngine = {
    anchorsToCubicSegments,
    anchorsToSvgPath,
    segmentsToSvgPath,
    evaluate,
    firstDerivative,
    secondDerivative,
    curvature,
    signedCurvature,
    frameAt,
    segmentArcLength,
    analyzeStrokes,
  };
})(window);
