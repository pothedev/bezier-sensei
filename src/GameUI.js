/**
 * GameUI.js
 * Coordinates screens (Welcome, Drawing, Results), progress indicators,
 * drawing controls, character completion transitions, individual character
 * inspection, and SVG/PNG exports.
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});

  class GameUI {
    constructor(deps) {
      this.characterManager = deps.characterManager;
      this.canvas = deps.canvas;
      this.mathPanel = deps.mathPanel;
      this.similarityEvaluator = deps.similarityEvaluator;
      this.exportManager = deps.exportManager;

      this.selectedInspectIndex = null;
      this._transitionTimer = null;

      this._cacheDom();
      this._bindEvents();
      this._renderProgressPills();
    }

    _cacheDom() {
      this.screens = {
        welcome: document.getElementById('screen-welcome'),
        draw: document.getElementById('screen-draw'),
        results: document.getElementById('screen-results'),
      };

      // Welcome
      this.btnStart = document.getElementById('btn-start');

      // Drawing top bar & HUD
      this.charMetaLabel = document.getElementById('char-meta-label');
      this.progressPills = document.getElementById('progress-pills');
      this.progressCounter = document.getElementById('progress-counter');
      this.strokeStats = document.getElementById('stroke-stats');
      this.liveScorePill = document.getElementById('live-score-pill');

      // Drawing buttons
      this.btnUndo = document.getElementById('btn-undo');
      this.btnClear = document.getElementById('btn-clear');
      this.btnFinishStroke = document.getElementById('btn-finish-stroke');
      this.btnFinishChar = document.getElementById('btn-finish-char');

      // Transition overlay
      this.transitionOverlay = document.getElementById('char-transition');
      this.transitionKanji = document.getElementById('transition-kanji');
      this.transitionTitle = document.getElementById('transition-title');
      this.transitionScore = document.getElementById('transition-score');
      this.transitionNext = document.getElementById('transition-next');

      // Results screen
      this.phraseSvgWrap = document.getElementById('results-phrase-svg-wrap');
      this.overallScoreEl = document.getElementById('results-overall-score');
      this.charCardsGrid = document.getElementById('results-char-cards');
      this.inspectDetail = document.getElementById('inspect-detail');
      this.inspectSvgContainer = document.getElementById('inspect-svg-container');
      this.inspectTitle = document.getElementById('inspect-title');
      this.inspectStats = document.getElementById('inspect-stats');
      this.chkInspectRef = document.getElementById('chk-inspect-ref');
      this.btnInspectClose = document.getElementById('btn-inspect-close');
      this.btnExportSvg = document.getElementById('btn-export-svg');
      this.btnExportPng = document.getElementById('btn-export-png');
      this.btnRestart = document.getElementById('btn-restart');
    }

    _bindEvents() {
      this.btnStart.addEventListener('click', () => this.startGame());

      this.btnUndo.addEventListener('click', () => this.canvas.undo());
      this.btnClear.addEventListener('click', () => this.canvas.clear());
      this.btnFinishStroke.addEventListener('click', () => this.canvas.finishStroke());
      this.btnFinishChar.addEventListener('click', () => this.finishCurrentCharacter());

      this.btnExportSvg.addEventListener('click', () => {
        const completed = this.characterManager.getCompletedCharacters();
        this.exportManager.exportSvg(completed);
      });

      this.btnExportPng.addEventListener('click', () => {
        const completed = this.characterManager.getCompletedCharacters();
        this.btnExportPng.disabled = true;
        this.exportManager
          .exportPng(completed)
          .catch((err) => {
            console.error('PNG export failed:', err);
          })
          .finally(() => {
            this.btnExportPng.disabled = false;
          });
      });

      this.btnRestart.addEventListener('click', () => this.restartGame());

      this.btnInspectClose.addEventListener('click', () => this._closeInspector());
      this.chkInspectRef.addEventListener('change', () => {
        if (this.selectedInspectIndex !== null) {
          this._renderInspectorDetail(this.selectedInspectIndex);
        }
      });

      // Keyboard shortcuts while on drawing screen
      window.addEventListener('keydown', (e) => {
        if (!this.screens.draw.classList.contains('is-active')) return;
        if (this.canvas.isLocked) return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          this.canvas.undo();
        } else if (e.key === ' ' || e.key === 'Enter') {
          if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
            return;
          }
          if (this.canvas.activeStroke.length > 0) {
            e.preventDefault();
            this.canvas.finishStroke();
          }
        }
      });
    }

    showScreen(name) {
      for (const [key, el] of Object.entries(this.screens)) {
        el.classList.toggle('is-active', key === name);
      }
    }

    startGame() {
      this.characterManager.reset();
      this.showScreen('draw');
      this._loadCurrentCharacter();
    }

    restartGame() {
      if (this._transitionTimer) {
        clearTimeout(this._transitionTimer);
        this._transitionTimer = null;
      }
      this._closeInspector();
      this.characterManager.reset();
      this.showScreen('draw');
      this._loadCurrentCharacter();
    }

    _loadCurrentCharacter() {
      const charDef = this.characterManager.getCurrentCharacter();
      if (!charDef) return;

      this.transitionOverlay.hidden = true;
      this.canvas.setLocked(false);
      this.canvas.clear();
      this.canvas.setReferenceCharacter(charDef.char);

      this.charMetaLabel.textContent = `${charDef.char} · ${charDef.reading} (${charDef.meaning})`;
      this.progressCounter.textContent = `${this.characterManager.currentIndex + 1} / ${this.characterManager.totalCount}`;
      this._renderProgressPills();
      this.onCanvasChange({
        strokes: [],
        completedCount: 0,
        activePointCount: 0,
        totalPoints: 0,
        totalStrokes: 0,
      });
    }

    _renderProgressPills() {
      this.progressPills.innerHTML = '';
      this.characterManager.characters.forEach((c, idx) => {
        const pill = document.createElement('span');
        pill.className = 'progress-pill';
        pill.setAttribute('lang', 'ja');
        pill.textContent = c.char;
        if (this.characterManager.completed[idx]) {
          pill.classList.add('is-done');
        } else if (idx === this.characterManager.currentIndex) {
          pill.classList.add('is-current');
        }
        this.progressPills.appendChild(pill);
      });
    }

    onCanvasChange(state) {
      this.strokeStats.textContent = `Штрихів: ${state.totalStrokes} · Точок: ${state.totalPoints}`;

      this.btnUndo.disabled = state.totalPoints === 0;
      this.btnClear.disabled = state.totalPoints === 0;
      this.btnFinishStroke.disabled = state.activePointCount === 0;
      this.btnFinishChar.disabled = state.totalPoints === 0;

      // Update Math Panel live telemetry
      this.mathPanel.update(state.strokes);

      // Gentle optional live similarity pill once at least 3 points exist
      const charDef = this.characterManager.getCurrentCharacter();
      if (charDef && state.totalPoints >= 3) {
        const res = this.similarityEvaluator.evaluate(charDef.char, state.strokes);
        this.liveScorePill.textContent = `Схожість: ${res.score}%`;
        this.liveScorePill.classList.remove('is-hidden');
      } else {
        this.liveScorePill.classList.add('is-hidden');
      }
    }

    finishCurrentCharacter() {
      if (!this.canvas.hasGeometry() || this.canvas.isLocked) return;

      const strokes = this.canvas.getAllStrokes();
      const charDef = this.characterManager.getCurrentCharacter();
      const evalResult = this.similarityEvaluator.evaluate(charDef.char, strokes);

      this.characterManager.saveCurrentCharacter(strokes, evalResult.score);
      this.canvas.setLocked(true);
      this._renderProgressPills();

      const nextChar = this.characterManager.getNextCharacter();
      this.transitionKanji.textContent = charDef.char;
      this.transitionTitle.textContent = evalResult.label;
      this.transitionScore.textContent = `Схожість силуету: ${evalResult.score}%`;
      this.transitionNext.textContent = nextChar
        ? `Наступний ієрогліф: ${nextChar.char} (${nextChar.reading})`
        : 'Усі 5 ієрогліфів готові! Готуємо вашу каліграфію...';

      this.transitionOverlay.hidden = false;

      this._transitionTimer = setTimeout(() => {
        this._transitionTimer = null;
        if (this.characterManager.advance()) {
          this._loadCurrentCharacter();
        } else {
          this.transitionOverlay.hidden = true;
          this.canvas.setLocked(false);
          this._showResultsScreen();
        }
      }, 1150);
    }

    _showResultsScreen() {
      const completed = this.characterManager.getCompletedCharacters();

      // 1. Render complete phrase directly from player's generated cubic Bézier paths
      const svgMarkup = this.exportManager.buildPhraseSvgString(completed, {
        includeBackground: false,
      });
      this.phraseSvgWrap.innerHTML = svgMarkup;

      // 2. Encouraging overall match badge
      const avg = this.characterManager.getAverageSimilarity();
      if (avg !== null) {
        const label = this.similarityEvaluator.getEncouragingLabel(avg);
        this.overallScoreEl.textContent = `Середня схожість: ${avg}% · ${label}`;
      } else {
        this.overallScoreEl.textContent = 'Завершена векторна фраза';
      }

      // 3. Individual character cards
      this.charCardsGrid.innerHTML = '';
      completed.forEach((record, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'char-result-card';
        card.setAttribute('aria-label', `Переглянути ${record.charDef.char}`);

        const thumbSvg = this.exportManager.buildSingleCharacterSvgElement(record, false);
        card.appendChild(thumbSvg);

        const meta = document.createElement('div');
        meta.className = 'char-card-meta';
        meta.innerHTML =
          `<span class="char-card-kanji" lang="ja">${record.charDef.char}</span>` +
          `<span class="char-card-score">${record.similarity !== null ? record.similarity + '%' : '—'}</span>`;
        card.appendChild(meta);

        card.addEventListener('click', () => this._openInspector(idx));
        this.charCardsGrid.appendChild(card);
      });

      this._closeInspector();
      this.showScreen('results');
    }

    _openInspector(index) {
      this.selectedInspectIndex = index;
      const cards = this.charCardsGrid.querySelectorAll('.char-result-card');
      cards.forEach((c, i) => c.classList.toggle('is-selected', i === index));
      this._renderInspectorDetail(index);
      this.inspectDetail.hidden = false;
    }

    _renderInspectorDetail(index) {
      const record = this.characterManager.completed[index];
      if (!record) return;

      this.inspectSvgContainer.innerHTML = '';
      const svgEl = this.exportManager.buildSingleCharacterSvgElement(
        record,
        this.chkInspectRef.checked
      );
      this.inspectSvgContainer.appendChild(svgEl);

      this.inspectTitle.textContent = `${record.charDef.char} (${record.charDef.reading}) — ${record.charDef.meaning}`;
      this.inspectStats.textContent =
        `Контурів: ${record.strokes.length} · ` +
        `Опорних точок: ${record.pointsCount} · ` +
        `Кубічних сегментів Безьє: ${record.segmentsCount} · ` +
        `Схожість: ${record.similarity !== null ? record.similarity + '%' : '—'}`;
    }

    _closeInspector() {
      this.selectedInspectIndex = null;
      this.inspectDetail.hidden = true;
      const cards = this.charCardsGrid.querySelectorAll('.char-result-card');
      cards.forEach((c) => c.classList.remove('is-selected'));
    }
  }

  NS.GameUI = GameUI;
})(window);
