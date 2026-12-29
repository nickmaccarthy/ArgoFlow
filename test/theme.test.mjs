import assert from 'node:assert/strict';
import test from 'node:test';
import {palettes, THEME_STYLES} from '../src/theme.ts';
import {WORKFLOW_PHASES, workflowPhaseColor} from '../src/workflow-resource.ts';

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255);
  return channels.reduce((total, c, i) => total + [0.2126, 0.7152, 0.0722][i] *
    (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), 0);
}

for (const [theme, palette] of Object.entries(palettes)) {
  test(theme + ' theme has readable text, workflow phases, edges and control borders', () => {
    assert.ok(THEME_STYLES.includes('.theme-' + theme + ' #workflow-extension'));
    const bg = luminance(palette.panel);
    for (const [role, color] of Object.entries(palette)) {
      if (role === 'panel') continue;
      const fg = luminance(color);
      const ratio = (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05);
      assert.ok(ratio >= (role === 'border' ? 3 : 4.5), role + ' contrast ' + ratio);
    }
    for (const phase of [...WORKFLOW_PHASES, 'Unknown']) {
      const key = workflowPhaseColor(phase).slice(9, -1);
      assert.ok(palette[key], phase);
    }
  });
}
