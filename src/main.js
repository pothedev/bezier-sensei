/**
 * main.js
 * Entry point that wires together BezierEngine, CharacterManager, Canvas,
 * MathPanel, SimilarityEvaluator, ExportManager, and GameUI.
 */
(function (global) {
  'use strict';

  function bootstrap() {
    const NS = global.BezierSensei;

    const characterManager = new NS.CharacterManager();
    const similarityEvaluator = new NS.SimilarityEvaluator();
    const exportManager = new NS.ExportManager();

    let gameUI = null;

    const canvas = new NS.Canvas({
      svg: document.getElementById('drawing-svg'),
      referenceEl: document.getElementById('reference-char'),
      completedLayer: document.getElementById('layer-completed-strokes'),
      activeLayer: document.getElementById('layer-active-stroke'),
      mathLayer: document.getElementById('layer-math-overlay'),
      anchorsLayer: document.getElementById('layer-anchors'),
      onChange: (state) => {
        if (gameUI) {
          gameUI.onCanvasChange(state);
        }
      },
    });

    const mathPanel = new NS.MathPanel({
      panelEl: document.getElementById('math-panel'),
      toggleBtn: document.getElementById('btn-math-toggle'),
      closeBtn: document.getElementById('btn-math-close'),
      chkHandles: document.getElementById('chk-handles'),
      chkTangents: document.getElementById('chk-tangents'),
      chkCurvature: document.getElementById('chk-curvature'),
      tSlider: document.getElementById('math-t-slider'),
      tValEl: document.getElementById('math-t-val'),
      segCountEl: document.getElementById('math-seg-count'),
      continuityEl: document.getElementById('math-continuity'),
      maxCurvEl: document.getElementById('math-max-curv'),
      arcLenEl: document.getElementById('math-arc-len'),
      sampleReadoutEl: document.getElementById('math-sample-readout'),
      canvas,
    });

    gameUI = new NS.GameUI({
      characterManager,
      canvas,
      mathPanel,
      similarityEvaluator,
      exportManager,
    });

    // Expose instance for debugging/inspection
    NS.app = {
      characterManager,
      canvas,
      mathPanel,
      similarityEvaluator,
      exportManager,
      gameUI,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
