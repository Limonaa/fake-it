/* Rows of a QWERTY keyboard, used to pick a believable wrong key next to the right one. */
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/**
 * Returns the keys around `key` on a QWERTY keyboard (same row and the rows
 * directly above and below), or an empty list for keys outside the layout.
 */
export function neighborKeys(key: string): string[] {
  const lower = key.toLowerCase();
  const row = ROWS.findIndex(keys => keys.includes(lower));
  if (row === -1) {
    return [];
  }

  const column = ROWS[row].indexOf(lower);
  const neighbors: string[] = [];
  for (let r = row - 1; r <= row + 1; r++) {
    const keys = ROWS[r];
    if (!keys) {
      continue;
    }
    // Rows are staggered, so the key below-left and above-right are also neighbors.
    for (let c = column - 1; c <= column + 1; c++) {
      const candidate = keys[c];
      if (candidate && candidate !== lower) {
        neighbors.push(candidate);
      }
    }
  }
  return neighbors;
}

/**
 * Returns a wrong character that a person aiming for `char` could plausibly
 * hit instead, with the same letter case, or undefined if `char` is not a
 * letter or digit. `random` must return a number in [0, 1).
 */
export function typoFor(char: string, random: () => number = Math.random): string | undefined {
  const neighbors = neighborKeys(char);
  if (neighbors.length === 0) {
    return undefined;
  }
  const typo = neighbors[Math.floor(random() * neighbors.length)];
  return char === char.toUpperCase() && char !== char.toLowerCase() ? typo.toUpperCase() : typo;
}
