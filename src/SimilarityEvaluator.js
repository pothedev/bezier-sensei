/**
 * SimilarityEvaluator.js
 * Compares the player's generated cubic Bézier paths against the target reference
 * character by rasterizing both onto small offscreen canvases and computing a
 * position-tolerant silhouette similarity score (0..100).
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});

  const GRID_SIZE = 120;
  const SOURCE_SIZE = 600;
  const SCALE = GRID_SIZE / SOURCE_SIZE;
  const TOLERANCE_RADIUS = 3; // 3px on 120x120 grid (~15px on 600x600 canvas)

  class SimilarityEvaluator {
    constructor() {
      this._refCache = new Map();
      this._canvas = document.createElement('canvas');
      this._canvas.width = GRID_SIZE;
      this._canvas.height = GRID_SIZE;
      this._ctx = this._canvas.getContext('2d', { willReadFrequently: true });

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          this._refCache.clear();
        });
      }
    }

    _getReferenceMask(char) {
      if (this._refCache.has(char)) {
        return this._refCache.get(char);
      }

      const ctx = this._ctx;
      ctx.clearRect(0, 0, GRID_SIZE, GRID_SIZE);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${Math.round(410 * SCALE)}px "Hachi Maru Pop", "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Meiryo", sans-serif`;
      ctx.fillText(char, GRID_SIZE / 2, 255 * SCALE);

      const mask = this._extractBinaryMask(ctx);
      this._refCache.set(char, mask);
      return mask;
    }

    _getPlayerMask(strokes) {
      const Engine = NS.BezierEngine;
      const ctx = this._ctx;
      ctx.clearRect(0, 0, GRID_SIZE, GRID_SIZE);

      ctx.save();
      ctx.scale(SCALE, SCALE);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 22; // Slightly generous stroke width for fair matching
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const stroke of strokes) {
        const d = Engine.anchorsToSvgPath(stroke);
        if (!d) continue;
        try {
          const path2d = new Path2D(d);
          ctx.stroke(path2d);
        } catch (_err) {
          // Fallback if Path2D(d) is unavailable
          const segs = Engine.anchorsToCubicSegments(stroke);
          ctx.beginPath();
          if (segs.length === 0 && stroke.length === 1) {
            ctx.moveTo(stroke[0].x, stroke[0].y);
            ctx.lineTo(stroke[0].x + 0.1, stroke[0].y);
          } else if (segs.length > 0) {
            ctx.moveTo(segs[0].p0.x, segs[0].p0.y);
            for (const s of segs) {
              ctx.bezierCurveTo(s.p1.x, s.p1.y, s.p2.x, s.p2.y, s.p3.x, s.p3.y);
            }
          }
          ctx.stroke();
        }
      }
      ctx.restore();

      return this._extractBinaryMask(ctx);
    }

    _extractBinaryMask(ctx) {
      const data = ctx.getImageData(0, 0, GRID_SIZE, GRID_SIZE).data;
      const mask = new Uint8Array(GRID_SIZE * GRID_SIZE);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        if (data[i + 3] > 32) {
          mask[p] = 1;
        }
      }
      return mask;
    }

    _dilateMask(mask, radius) {
      const out = new Uint8Array(GRID_SIZE * GRID_SIZE);
      for (let y = 0; y < GRID_SIZE; y++) {
        const rowOffset = y * GRID_SIZE;
        for (let x = 0; x < GRID_SIZE; x++) {
          if (!mask[rowOffset + x]) continue;
          const yMin = Math.max(0, y - radius);
          const yMax = Math.min(GRID_SIZE - 1, y + radius);
          const xMin = Math.max(0, x - radius);
          const xMax = Math.min(GRID_SIZE - 1, x + radius);
          for (let ny = yMin; ny <= yMax; ny++) {
            const nRow = ny * GRID_SIZE;
            for (let nx = xMin; nx <= xMax; nx++) {
              out[nRow + nx] = 1;
            }
          }
        }
      }
      return out;
    }

    /**
     * Evaluate similarity between target character and player strokes.
     * Returns { score: 0..100, label: string }
     */
    evaluate(char, strokes) {
      if (!strokes || strokes.length === 0) {
        return { score: 0, label: 'Готово до малювання' };
      }

      const refMask = this._getReferenceMask(char);
      const playerMask = this._getPlayerMask(strokes);

      const refDilated = this._dilateMask(refMask, TOLERANCE_RADIUS);
      const playerDilated = this._dilateMask(playerMask, TOLERANCE_RADIUS);

      let refPixels = 0;
      let refMatched = 0;
      let playerPixels = 0;
      let playerMatched = 0;

      for (let i = 0; i < refMask.length; i++) {
        if (refMask[i]) {
          refPixels++;
          if (playerDilated[i]) refMatched++;
        }
        if (playerMask[i]) {
          playerPixels++;
          if (refDilated[i]) playerMatched++;
        }
      }

      if (refPixels === 0 || playerPixels === 0) {
        return { score: 0, label: 'Продовжуйте малювати!' };
      }

      const recall = refMatched / refPixels;
      const precision = playerMatched / playerPixels;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

      // Gentle normalization curve so good tracings feel encouraging
      const score = Math.min(100, Math.round(Math.pow(f1, 0.85) * 100));
      return {
        score,
        label: this.getEncouragingLabel(score),
      };
    }

    getEncouragingLabel(score) {
      if (score >= 88) return 'Майстерний пензель!';
      if (score >= 74) return 'Витончені криві!';
      if (score >= 58) return 'Гарний баланс!';
      if (score >= 40) return 'Чудовий ритм!';
      return 'Творчий підхід!';
    }
  }

  NS.SimilarityEvaluator = SimilarityEvaluator;
})(window);
