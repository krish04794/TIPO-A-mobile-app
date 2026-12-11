/** Chart palette — validated for the dark surface (dataviz validator: lightness, chroma, contrast pass;
 *  red/green CVD separation is in the 6–8 band, so every level also carries an S/R text label,
 *  and the scatter's two categories also differ by shape). */
export const COLORS = {
  surface: '#0c1120',
  border: '#1c263b',
  grid: 'rgba(148,163,184,0.07)',
  axisLine: 'rgba(148,163,184,0.28)',
  axis: '#8391ab',
  crosshair: 'rgba(148,163,184,0.5)',
  up: '#1e9e9a',
  down: '#f0525a',
  upVol: 'rgba(30,158,154,0.32)',
  downVol: 'rgba(240,82,90,0.32)',
  support: '#1e9e9a',
  resistance: '#f0525a',
  gmp: '#c8900e',
  accent: '#6b8cff',
  ref: '#8391ab',
};
