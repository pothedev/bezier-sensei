/**
 * Canvas.js
 * Interactive SVG drawing surface for placing anchor points, rendering live cubic
 * Bézier curves across multiple contours, displaying the faint reference kanji,
 * and drawing optional Math Mode geometric overlays.
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  class Canvas {
    constructor(options) {
      this.svg = options.svg;
      this.referenceEl = options.referenceEl;
      this.completedLayer = options.completedLayer;
      this.activeLayer = options.activeLayer;
      this.mathLayer = options.mathLayer;
      this.anchorsLayer = options.anchorsLayer;
      this.onChange = options.onChange || (() => {});

      this.viewBoxSize = 600;
      this.completedStrokes = [];
      this.activeStroke = [];
      this.isLocked = false;

      this.mathOptions = {
        enabled: false,
        showHandles: true,
        showTangents: true,
        showCurvature: false,
        sampleT: 0.5,
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.svg.addEventListener('pointerdown', (e) => {
        if (this.isLocked) return;
        // Ignore right-click / non-primary mouse buttons
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        const pt = this._clientToSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        this.addPoint(pt);
      });
    }

    _clientToSvgPoint(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;

      if (this.svg.getScreenCTM) {
        const ctm = this.svg.getScreenCTM();
        if (ctm) {
          const pt = this.svg.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const transformed = pt.matrixTransform(ctm.inverse());
          return {
            x: Math.max(8, Math.min(this.viewBoxSize - 8, transformed.x)),
            y: Math.max(8, Math.min(this.viewBoxSize - 8, transformed.y)),
          };
        }
      }

      const x = ((clientX - rect.left) / rect.width) * this.viewBoxSize;
      const y = ((clientY - rect.top) / rect.height) * this.viewBoxSize;
      return {
        x: Math.max(8, Math.min(this.viewBoxSize - 8, x)),
        y: Math.max(8, Math.min(this.viewBoxSize - 8, y)),
      };
    }

    setLocked(locked) {
      this.isLocked = Boolean(locked);
      this.svg.style.cursor = this.isLocked ? 'default' : 'crosshair';
    }

    setReferenceCharacter(char) {
      this.referenceEl.textContent = char || '';
    }

    setMathOptions(partial) {
      Object.assign(this.mathOptions, partial);
      this.render();
    }

    addPoint(pt) {
      // Guard against accidental double-tap at exact same spot
      if (this.activeStroke.length > 0) {
        const last = this.activeStroke[this.activeStroke.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 3) {
          return;
        }
      }
      this.activeStroke.push({ x: pt.x, y: pt.y });
      this.render();
      this._emitChange();
    }

    finishStroke() {
      if (this.activeStroke.length === 0) return false;
      this.completedStrokes.push(this.activeStroke.slice());
      this.activeStroke = [];
      this.render();
      this._emitChange();
      return true;
    }

    undo() {
      if (this.activeStroke.length > 0) {
        this.activeStroke.pop();
      } else if (this.completedStrokes.length > 0) {
        this.activeStroke = this.completedStrokes.pop();
        this.activeStroke.pop();
      } else {
        return false;
      }
      this.render();
      this._emitChange();
      return true;
    }

    clear() {
      this.completedStrokes = [];
      this.activeStroke = [];
      this.render();
      this._emitChange();
    }

    getAllStrokes() {
      const all = this.completedStrokes.map((s) => s.slice());
      if (this.activeStroke.length > 0) {
        all.push(this.activeStroke.slice());
      }
      return all;
    }

    getPointCount() {
      let count = this.activeStroke.length;
      for (const s of this.completedStrokes) count += s.length;
      return count;
    }

    getStrokeCount() {
      return this.completedStrokes.length + (this.activeStroke.length > 0 ? 1 : 0);
    }

    hasGeometry() {
      return this.getPointCount() > 0;
    }

    _emitChange() {
      this.onChange({
        strokes: this.getAllStrokes(),
        completedCount: this.completedStrokes.length,
        activePointCount: this.activeStroke.length,
        totalPoints: this.getPointCount(),
        totalStrokes: this.getStrokeCount(),
      });
    }

    render() {
      const Engine = NS.BezierEngine;
      this.completedLayer.innerHTML = '';
      this.activeLayer.innerHTML = '';
      this.anchorsLayer.innerHTML = '';
      this.mathLayer.innerHTML = '';

      // 1. Render completed contours
      for (const stroke of this.completedStrokes) {
        const d = Engine.anchorsToSvgPath(stroke);
        if (!d) continue;
        this.completedLayer.appendChild(
          createSvgEl('path', {
            d,
            class: 'bezier-path',
          })
        );
        // Show subtle muted anchor dots on completed strokes so the player sees their structure
        for (const p of stroke) {
          this.anchorsLayer.appendChild(
            createSvgEl('circle', {
              cx: p.x,
              cy: p.y,
              r: 3,
              fill: '#fffdf8',
              stroke: '#8b8479',
              'stroke-width': 1.5,
              opacity: 0.75,
            })
          );
        }
      }

      // 2. Render active contour
      if (this.activeStroke.length > 0) {
        const d = Engine.anchorsToSvgPath(this.activeStroke);
        if (d) {
          this.activeLayer.appendChild(
            createSvgEl('path', {
              d,
              class: 'bezier-path bezier-path--active',
            })
          );
        }

        // Subtle connecting polygon between active anchor points
        if (this.activeStroke.length >= 2) {
          const ptsAttr = this.activeStroke.map((p) => `${p.x},${p.y}`).join(' ');
          this.anchorsLayer.appendChild(
            createSvgEl('polyline', {
              points: ptsAttr,
              class: 'control-guide-line',
            })
          );
        }

        // Active anchor point circles
        this.activeStroke.forEach((p, idx) => {
          let cls = 'anchor-point';
          let r = 5.2;
          if (idx === 0) {
            cls += ' anchor-point--first';
            r = 5.8;
          } else if (idx === this.activeStroke.length - 1) {
            cls += ' anchor-point--last';
            r = 6;
          }
          this.anchorsLayer.appendChild(
            createSvgEl('circle', {
              cx: p.x,
              cy: p.y,
              r,
              class: cls,
            })
          );
        });
      }

      // 3. Render Math Mode geometric overlays
      if (this.mathOptions.enabled) {
        this._renderMathOverlay();
      }
    }

    _renderMathOverlay() {
      const Engine = NS.BezierEngine;
      const allStrokes = this.getAllStrokes();
      let lastSeg = null;

      for (const stroke of allStrokes) {
        const segs = Engine.anchorsToCubicSegments(stroke);
        for (const seg of segs) {
          lastSeg = seg;

          // Control handles P0->P1 and P3->P2
          if (this.mathOptions.showHandles) {
            this.mathLayer.appendChild(
              createSvgEl('line', {
                x1: seg.p0.x,
                y1: seg.p0.y,
                x2: seg.p1.x,
                y2: seg.p1.y,
                class: 'math-handle-line',
              })
            );
            this.mathLayer.appendChild(
              createSvgEl('line', {
                x1: seg.p3.x,
                y1: seg.p3.y,
                x2: seg.p2.x,
                y2: seg.p2.y,
                class: 'math-handle-line',
              })
            );
            this.mathLayer.appendChild(
              createSvgEl('circle', {
                cx: seg.p1.x,
                cy: seg.p1.y,
                r: 3.2,
                class: 'math-handle-dot',
              })
            );
            this.mathLayer.appendChild(
              createSvgEl('circle', {
                cx: seg.p2.x,
                cy: seg.p2.y,
                r: 3.2,
                class: 'math-handle-dot',
              })
            );
          }

          // Curvature comb κ(t)
          if (this.mathOptions.showCurvature) {
            const samples = 10;
            for (let i = 1; i < samples; i++) {
              const t = i / samples;
              const f = Engine.frameAt(seg, t);
              const scaled = Math.max(-42, Math.min(42, f.signedCurvature * 1400));
              if (Math.abs(scaled) < 1) continue;
              this.mathLayer.appendChild(
                createSvgEl('line', {
                  x1: f.pos.x,
                  y1: f.pos.y,
                  x2: f.pos.x + f.normal.x * scaled,
                  y2: f.pos.y + f.normal.y * scaled,
                  class: 'math-curvature-tooth',
                })
              );
            }
          }

          // Tangent vector at segment midpoint
          if (this.mathOptions.showTangents) {
            const f = Engine.frameAt(seg, 0.5);
            const len = 28;
            this.mathLayer.appendChild(
              createSvgEl('line', {
                x1: f.pos.x,
                y1: f.pos.y,
                x2: f.pos.x + f.tangent.x * len,
                y2: f.pos.y + f.tangent.y * len,
                class: 'math-tangent-vec',
              })
            );
          }
        }
      }

      // Highlighted sample point B(t) on the most recent cubic segment
      if (lastSeg) {
        const t = this.mathOptions.sampleT;
        const f = Engine.frameAt(lastSeg, t);
        if (this.mathOptions.showTangents) {
          const len = 42;
          this.mathLayer.appendChild(
            createSvgEl('line', {
              x1: f.pos.x,
              y1: f.pos.y,
              x2: f.pos.x + f.tangent.x * len,
              y2: f.pos.y + f.tangent.y * len,
              stroke: '#b83b32',
              'stroke-width': 2.4,
              'stroke-linecap': 'round',
            })
          );
        }
        this.mathLayer.appendChild(
          createSvgEl('circle', {
            cx: f.pos.x,
            cy: f.pos.y,
            r: 5.5,
            class: 'math-sample-dot',
          })
        );
      }
    }
  }

  NS.Canvas = Canvas;
})(window);
