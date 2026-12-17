# 曲線 — Bézier Sensei

An interactive browser-based game created as a creative project for a university **Mathematical Analysis (Calculus)** course, demonstrating real-world applications of parametric **cubic Bézier curves** in digital typography and vector graphics.

**Play online:** https://pothedev.github.io/bezier-sensei

## Story

One day, **Pan Petro** decides to travel to Japan to find out how mathematical analysis is solved there. Before he can go, however, he must learn how to write the phrase **"mathematical analysis"** in Japanese — **数学的解析** (*Sūgakuteki Kaiseki*) — using Bézier curves. You play as Pan Petro: help him master this art so he can make his journey to Japan!

## How It Works

- Trace each of the five kanji (**数**, **学**, **的**, **解**, **析**) by placing anchor points on the canvas.
- Smooth cubic Bézier curves are generated in real time via centripetal Catmull–Rom interpolation ($C^1$ continuity across segments).
- Create multiple disconnected strokes per character, undo or clear at any time, and inspect live mathematical properties — parametric evaluation $B(t)$, tangent vectors $B'(t)$, second derivatives $B''(t)$, and curvature $\kappa(t)$ — in **Math Mode**.
- Complete all five characters to view your vector calligraphy and export it as clean **SVG** or **PNG**.

## Running Locally

No build step or dependencies required — just open `index.html` in any modern browser.
