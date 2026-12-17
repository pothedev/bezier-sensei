/**
 * MathPanel.js
 * Controls the optional Math Mode drawer: toggles geometric overlays on the Canvas
 * (control handles, first-derivative tangents, curvature comb) and displays live
 * parametric telemetry B(t), B'(t), B''(t), κ(t), and arc length.
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});

  class MathPanel {
    constructor(options) {
      this.panelEl = options.panelEl;
      this.toggleBtn = options.toggleBtn;
      this.closeBtn = options.closeBtn;
      this.chkHandles = options.chkHandles;
      this.chkTangents = options.chkTangents;
      this.chkCurvature = options.chkCurvature;
      this.tSlider = options.tSlider;
      this.tValEl = options.tValEl;
      this.segCountEl = options.segCountEl;
      this.continuityEl = options.continuityEl;
      this.maxCurvEl = options.maxCurvEl;
      this.arcLenEl = options.arcLenEl;
      this.sampleReadoutEl = options.sampleReadoutEl;
      this.canvas = options.canvas;

      this.isOpen = false;
      this.lastStrokes = [];

      this._bindEvents();
    }

    _bindEvents() {
      this.toggleBtn.addEventListener('click', () => this.toggle());
      this.closeBtn.addEventListener('click', () => this.setOpen(false));

      const syncOverlayOptions = () => {
        this.canvas.setMathOptions({
          enabled: this.isOpen,
          showHandles: this.chkHandles.checked,
          showTangents: this.chkTangents.checked,
          showCurvature: this.chkCurvature.checked,
          sampleT: parseFloat(this.tSlider.value),
        });
        this.tValEl.textContent = parseFloat(this.tSlider.value).toFixed(2);
        this.update(this.lastStrokes);
      };

      this.chkHandles.addEventListener('change', syncOverlayOptions);
      this.chkTangents.addEventListener('change', syncOverlayOptions);
      this.chkCurvature.addEventListener('change', syncOverlayOptions);
      this.tSlider.addEventListener('input', syncOverlayOptions);
    }

    toggle() {
      this.setOpen(!this.isOpen);
    }

    setOpen(open) {
      this.isOpen = Boolean(open);
      this.panelEl.hidden = !this.isOpen;
      this.toggleBtn.classList.toggle('is-active', this.isOpen);
      this.toggleBtn.setAttribute('aria-expanded', String(this.isOpen));
      this.canvas.setMathOptions({
        enabled: this.isOpen,
        showHandles: this.chkHandles.checked,
        showTangents: this.chkTangents.checked,
        showCurvature: this.chkCurvature.checked,
        sampleT: parseFloat(this.tSlider.value),
      });
      if (this.isOpen) {
        this.update(this.lastStrokes);
      }
    }

    update(strokes) {
      this.lastStrokes = strokes || [];
      if (!this.isOpen) return;

      const Engine = NS.BezierEngine;
      const stats = Engine.analyzeStrokes(this.lastStrokes);

      this.segCountEl.textContent = String(stats.totalSegments);
      this.continuityEl.textContent = stats.totalSegments >= 2 ? 'C¹ гладкість' : stats.totalSegments === 1 ? 'Одна кубічна' : '—';
      this.maxCurvEl.textContent = stats.maxCurvature.toFixed(4);
      this.arcLenEl.textContent = `${Math.round(stats.totalLength)} пкс`;

      if (!stats.lastSegment) {
        this.sampleReadoutEl.textContent = 'Поставте 2+ точки, щоб обчислити B(t), B\'(t), B\'\'(t).';
        return;
      }

      const t = parseFloat(this.tSlider.value);
      const f = Engine.frameAt(stats.lastSegment, t);
      this.sampleReadoutEl.textContent =
        `B(${t.toFixed(2)})  = (${f.pos.x.toFixed(1)}, ${f.pos.y.toFixed(1)})\n` +
        `B'(${t.toFixed(2)}) = (${f.d1.x.toFixed(1)}, ${f.d1.y.toFixed(1)})\n` +
        `B''(${t.toFixed(2)})= (${f.d2.x.toFixed(1)}, ${f.d2.y.toFixed(1)})\n` +
        `κ(${t.toFixed(2)})  = ${f.curvature.toFixed(4)} рад/пкс`;
    }
  }

  NS.MathPanel = MathPanel;
})(window);
