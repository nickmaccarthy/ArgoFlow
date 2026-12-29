// Argo CD 2.13 and 3.4 compile their Sass themes under these ancestor
// classes. Keep the palette local to the extension, including SVG paint.
export const palettes = {
  light: {
    panel: '#ffffff', text: '#213442', muted: '#445966', border: '#778892', link: '#005f88',
    running: '#00658a', succeeded: '#006447', failed: '#a42339', error: '#75358f',
    pending: '#824900', skipped: '#4c5e69', omitted: '#64517d', unknown: '#425266'
  },
  dark: {
    panel: '#1b2733', text: '#f0f5f8', muted: '#bbcdd7', border: '#8198a7', link: '#80d8ff',
    running: '#65d4ff', succeeded: '#59dfb6', failed: '#ff9aa4', error: '#e7aaff',
    pending: '#ffcb71', skipped: '#b1c1ce', omitted: '#cbbaef', unknown: '#adc3df'
  }
};

function variables(theme: keyof typeof palettes) {
  return Object.entries(palettes[theme]).map(([key, value]) => `--wf-${key}: ${value};`).join('\n');
}

export const THEME_STYLES = `
#workflow-extension, .theme-light #workflow-extension {
  ${variables('light')}
  color-scheme: light;
}
.theme-dark #workflow-extension {
  ${variables('dark')}
  color-scheme: dark;
}
#workflow-extension { background: var(--wf-panel); color: var(--wf-text); line-height: 1.45; }
#workflow-extension a { color: var(--wf-link); }
#workflow-extension h3, #workflow-extension h4, #workflow-extension label { color: inherit; }
#workflow-extension input::placeholder { color: var(--wf-muted); opacity: 1; }
`;
