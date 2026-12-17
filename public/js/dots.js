// Numbers as a dot matrix (the signal-matrix floor): each character is a
// 5 x 7 grid of lit dots. Returns HTML; the number is in aria-label.
const G = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
};

export function dotNumber(str, { d = 4, gap = 1.6, space = 4, cls = '' } = {}) {
  const glyphs = [...String(str)].map(ch => {
    const rows = G[ch];
    if (!rows) return '';
    const cells = rows.flatMap(r => [...r].map(c => `<i${c === '1' ? ' class="on"' : ''}></i>`)).join('');
    return `<span class="dg" style="grid-template-columns:repeat(${rows[0].length},${d}px);grid-auto-rows:${d}px;gap:${gap}px;--d:${d}px">${cells}</span>`;
  }).join('');
  return `<span class="dotnum ${cls}" role="img" aria-label="${String(str)}" style="gap:${space}px">${glyphs}</span>`;
}

// A row of n dots, the first `on` lit: the clue gauge.
export const dotRow = (on, n = 10) => `<span class="dotrow" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>`;
