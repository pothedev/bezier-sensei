/**
 * ExportManager.js
 * Builds clean, standalone SVG markup from the player's generated cubic Bézier paths
 * (strictly excluding reference characters, anchor points, grids, and UI controls)
 * and handles downloading as SVG or high-resolution PNG.
 */
(function (global) {
  'use strict';

  const NS = (global.BezierSensei = global.BezierSensei || {});
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const CELL_SIZE = 600;
  const CELL_GAP = 24;
  const PADDING = 48;

  function escapeAttr(str) {
    return String(str).replace(/"/g, '&quot;');
  }

  class ExportManager {
    /**
     * Build a clean, standalone SVG string of the entire completed phrase.
     * Contains ONLY the warm paper backdrop (optional) and the player's vector paths.
     */
    buildPhraseSvgString(completedCharacters, options = {}) {
      const includeBackground = options.includeBackground !== false;
      const count = Math.max(1, completedCharacters.length);
      const totalWidth = PADDING * 2 + count * CELL_SIZE + (count - 1) * CELL_GAP;
      const totalHeight = PADDING * 2 + CELL_SIZE;

      const groups = completedCharacters
        .map((record, i) => {
          const offsetX = PADDING + i * (CELL_SIZE + CELL_GAP);
          const offsetY = PADDING;
          const pathsMarkup = (record.paths || [])
            .filter(Boolean)
            .map(
              (d) =>
                `      <path d="${escapeAttr(d)}" fill="none" stroke="#1b1917" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" />`
            )
            .join('\n');

          return `    <g transform="translate(${offsetX}, ${offsetY})" data-character="${escapeAttr(record.charDef.char)}">\n${pathsMarkup}\n    </g>`;
        })
        .join('\n');

      const bgRect = includeBackground
        ? `  <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#fffdf8" />\n`
        : '';

      return (
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<svg xmlns="${SVG_NS}" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}">\n` +
        `  <title>曲線 — Сенсей Безьє: 数学的解析</title>\n` +
        bgRect +
        `  <g id="bezier-sensei-artwork">\n` +
        `${groups}\n` +
        `  </g>\n` +
        `</svg>\n`
      );
    }

    /**
     * Create a live DOM <svg> element for rendering a single character on the results screen.
     */
    buildSingleCharacterSvgElement(record, showReference = false) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${CELL_SIZE} ${CELL_SIZE}`);
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `Векторний малюнок ієрогліфа ${record.charDef.char}`);

      if (showReference) {
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', '300');
        text.setAttribute('y', '255');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('class', 'reference-kanji');
        text.setAttribute('lang', 'ja');
        text.textContent = record.charDef.char;
        svg.appendChild(text);
      }

      for (const d of record.paths || []) {
        if (!d) continue;
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#1b1917');
        path.setAttribute('stroke-width', '16');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(path);
      }

      return svg;
    }

    /**
     * Download the completed artwork as a clean .svg file.
     */
    exportSvg(completedCharacters, filename = 'bezier-sensei-sugakuteki-kaiseki.svg') {
      const svgString = this.buildPhraseSvgString(completedCharacters, {
        includeBackground: true,
      });
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      this._triggerDownload(blob, filename);
    }

    /**
     * Render the clean SVG to a crisp PNG via an offscreen canvas and download it.
     */
    exportPng(completedCharacters, filename = 'bezier-sensei-sugakuteki-kaiseki.png') {
      return new Promise((resolve, reject) => {
        const svgString = this.buildPhraseSvgString(completedCharacters, {
          includeBackground: true,
        });

        const count = Math.max(1, completedCharacters.length);
        const svgW = PADDING * 2 + count * CELL_SIZE + (count - 1) * CELL_GAP;
        const svgH = PADDING * 2 + CELL_SIZE;

        // Export at clean, crisp print-friendly resolution (~2400px wide)
        const targetWidth = 2400;
        const targetHeight = Math.round((svgH / svgW) * targetWidth);

        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();

        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fffdf8';
            ctx.fillRect(0, 0, targetWidth, targetHeight);
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            URL.revokeObjectURL(url);

            if (canvas.toBlob) {
              canvas.toBlob((pngBlob) => {
                if (!pngBlob) {
                  reject(new Error('Failed to encode PNG'));
                  return;
                }
                this._triggerDownload(pngBlob, filename);
                resolve();
              }, 'image/png');
            } else {
              const dataUrl = canvas.toDataURL('image/png');
              this._triggerDataUrlDownload(dataUrl, filename);
              resolve();
            }
          } catch (err) {
            URL.revokeObjectURL(url);
            reject(err);
          }
        };

        img.onerror = (err) => {
          URL.revokeObjectURL(url);
          reject(err);
        };

        img.src = url;
      });
    }

    _triggerDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    _triggerDataUrlDownload(dataUrl, filename) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  NS.ExportManager = ExportManager;
})(window);
