/**
 * CharacterManager.js
 * Manages the target Japanese phrase 数学的解析 (Mathematical Analysis),
 * progression state, and saved vector geometry for each completed character.
 *
 * Drawing geometry is kept strictly separate from UI state:
 * Each saved character stores:
 *   - charDef: { char, reading, meaning }
 *   - strokes: Array<Array<{x, y}>> (anchor points per disconnected contour)
 *   - paths: Array<string> (generated cubic Bézier SVG path `d` strings)
 *   - segmentsCount: number
 *   - similarity: number | null (0..100)
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});

  const PHRASE_CHARACTERS = [
    { char: '数', reading: 'су', meaning: 'число / математика' },
    { char: '学', reading: 'ґаку', meaning: 'навчання / наука' },
    { char: '的', reading: 'текі', meaning: 'прикметниковий суфікс (-ний)' },
    { char: '解', reading: 'кай', meaning: 'розв’язання / розбір' },
    { char: '析', reading: 'секі', meaning: 'поділ / аналіз' },
  ];

  class CharacterManager {
    constructor(characters = PHRASE_CHARACTERS) {
      this.characters = characters.map((c) => ({ ...c }));
      this.reset();
    }

    reset() {
      this.currentIndex = 0;
      this.completed = new Array(this.characters.length).fill(null);
    }

    get totalCount() {
      return this.characters.length;
    }

    get phrase() {
      return this.characters.map((c) => c.char).join('');
    }

    getCurrentCharacter() {
      return this.characters[this.currentIndex] || null;
    }

    getNextCharacter() {
      return this.characters[this.currentIndex + 1] || null;
    }

    isLastCharacter() {
      return this.currentIndex >= this.characters.length - 1;
    }

    isComplete() {
      return this.completed.every((entry) => entry !== null);
    }

    /**
     * Save vector geometry for the current character and return the saved record.
     */
    saveCurrentCharacter(strokes, similarity = null) {
      const BezierEngine = NS.BezierEngine;
      const cleanStrokes = strokes
        .filter((pts) => pts && pts.length > 0)
        .map((pts) => pts.map((p) => ({ x: p.x, y: p.y })));

      const paths = cleanStrokes.map((pts) => BezierEngine.anchorsToSvgPath(pts));
      const analysis = BezierEngine.analyzeStrokes(cleanStrokes);

      const record = {
        index: this.currentIndex,
        charDef: this.characters[this.currentIndex],
        strokes: cleanStrokes,
        paths,
        pointsCount: cleanStrokes.reduce((acc, s) => acc + s.length, 0),
        segmentsCount: analysis.totalSegments,
        arcLength: analysis.totalLength,
        similarity,
      };

      this.completed[this.currentIndex] = record;
      return record;
    }

    advance() {
      if (this.currentIndex < this.characters.length - 1) {
        this.currentIndex += 1;
        return true;
      }
      return false;
    }

    getCompletedCharacters() {
      return this.completed.filter(Boolean);
    }

    getAverageSimilarity() {
      const scored = this.completed.filter(
        (c) => c && typeof c.similarity === 'number'
      );
      if (scored.length === 0) return null;
      const sum = scored.reduce((acc, c) => acc + c.similarity, 0);
      return Math.round(sum / scored.length);
    }
  }

  NS.CharacterManager = CharacterManager;
  NS.PHRASE_CHARACTERS = PHRASE_CHARACTERS;
})(window);
