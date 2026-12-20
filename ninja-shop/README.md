# 忍村杂货铺（单文件横屏像素经营游戏）

- 直接打开 `index.html` 即可游玩（横屏 4:3，支持触屏摇杆与键盘方向键）。
- 源码：
  - `src/shell.html`：页面外壳、HUD 与弹窗样式
  - `src/app.js`：全部游戏逻辑（存档、战斗、天赋、店铺、WebAudio 音效与 BGM）
  - `src/assets.json`：内嵌像素素材（营地、人物、武器、Boss 等）
- 音效与 BGM 全部由 WebAudio 代码合成，无外部音频文件；帮助弹窗内可一键静音。
- 素材规则（锁定值 + 参考图）：见 `PIXEL_RULES.md` 与 `ref/`。
