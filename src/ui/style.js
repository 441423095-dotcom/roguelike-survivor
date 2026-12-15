// One palette and one font stack for everything drawn on screen, so the HUD,
// the menus and the arena read as one game.
//
// system-ui first: it resolves to the phone's own interface font (PingFang on
// iOS), which is the crispest sans every device has, with named fallbacks for
// the browsers that do not know the keyword.

export const FONT =
  'system-ui, -apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

export const COLORS = {
  accent: 0xc8402a,
  accentHex: '#c8402a',
  danger: 0xff5a72,
  dangerHex: '#ff5a72',
  gold: 0xffb038,
  goldHex: '#ffb038',
  purple: 0xa884d0,
  panel: 0x2a1d12,
  panelLift: 0x3d2a18,
  ink: '#fff6e0',
  dim: '#d8c9a8'
};
