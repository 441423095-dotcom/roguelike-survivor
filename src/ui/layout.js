// The panel can be any shape, so every scene derives its geometry from the
// current game size instead of assuming one. The arena is the whole screen now:
// movement is a floating stick wherever the thumb lands, and the only fixed
// control is the flash button tucked into the bottom-right corner.

export function computeLayout(width, height) {
  // Text has to read comfortably on a phone, so the whole UI is built a little
  // larger than the raw panel ratio and the floor is raised to keep small
  // screens legible. The height sets a ceiling of its own: on a wide, short
  // panel (an unfolded foldable, a tablet on its side) a scale driven by the
  // width alone made every row taller than the room there was, so the rows are
  // measured against the height as well.
  const byWidth = (Math.min(width, height) / 420) * 1.1;
  const byHeight = (height / 760) * 1.1;
  const uiScale = Phaser.Math.Clamp(Math.min(byWidth, byHeight), 0.72, 1.6);
  const pad = Math.round(18 + 4 * Phaser.Math.Clamp(width / 420, 0.8, 1.4));

  const dashRadius = Phaser.Math.Clamp(height * 0.088, 34, 58);
  const inset = dashRadius + 26;
  const dashY = height - inset - 8;

  return {
    width,
    height,
    uiScale,
    pad,
    // A thin margin only: the canvas already sits below the browser's own bars,
    // so the old notch-sized gap only pushed the HUD down and shrank the arena.
    topInset: Math.max(6, Math.round(height * 0.012)),
    fieldHeight: height,
    field: new Phaser.Geom.Rectangle(0, 0, width, height),
    // Only the ring drawn under a moving thumb uses this.
    joystick: {
      x: width / 2,
      y: height / 2,
      radius: Phaser.Math.Clamp(height * 0.085, 36, 56)
    },
    dash: {
      x: width - inset,
      y: dashY,
      radius: dashRadius
    }
  };
}

/// Where the top HUD sits and, more importantly, the y below which the fight
/// may happen. Everything is derived from one place so the strip, the clock and
/// the movement floor can never disagree.
///
/// The strip, the clock under it and their gaps are kept tight so the HUD takes
/// as little of the panel as it can and the arena gets the rest.
export function hudGeometry(L) {
  const stripTop = L.topInset;
  const stripH = Math.round(40 * L.uiScale);
  const stripBottom = stripTop + stripH;

  const timerH = Math.round(24 * L.uiScale);
  const timerY = stripBottom + 4;
  const safeTop = timerY + timerH + 4;

  return {
    stripTop,
    stripH,
    stripBottom,
    timerH,
    timerY,
    safeTop
  };
}
