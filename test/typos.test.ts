import { describe, expect, it } from 'vitest';
import { neighborKeys, typoFor } from '../src/typos';

describe('neighborKeys (fakeIt.typos)', () => {
  it('returns the keys around a letter on a QWERTY keyboard', () => {
    expect(neighborKeys('s').sort()).toEqual(['a', 'c', 'd', 'e', 'q', 'w', 'x', 'z']);
    expect(neighborKeys('p').sort()).toEqual(['0', '9', 'l', 'o']);
  });

  it('includes the digit row for the top letter row', () => {
    expect(neighborKeys('q').sort()).toEqual(['1', '2', 'a', 's', 'w']);
  });

  it('returns the keys around a digit', () => {
    expect(neighborKeys('5').sort()).toEqual(['4', '6', 'r', 't', 'y']);
  });

  it('handles keys at the edge of the bottom row', () => {
    expect(neighborKeys('m').sort()).toEqual(['h', 'j', 'k', 'n']);
  });

  it('ignores the letter case', () => {
    expect(neighborKeys('S')).toEqual(neighborKeys('s'));
  });

  it('never returns the key itself', () => {
    for (const key of 'abcdefghijklmnopqrstuvwxyz0123456789') {
      expect(neighborKeys(key)).not.toContain(key);
      expect(neighborKeys(key).length).toBeGreaterThan(0);
    }
  });

  it('returns nothing for keys outside the layout', () => {
    for (const key of ['(', ' ', '\n', '_', '"', 'ą']) {
      expect(neighborKeys(key)).toEqual([]);
    }
  });
});

describe('typoFor (fakeIt.typos)', () => {
  it('picks a neighboring key using the random number', () => {
    const neighbors = neighborKeys('g');
    expect(typoFor('g', () => 0)).toBe(neighbors[0]);
    expect(typoFor('g', () => 0.9999)).toBe(neighbors[neighbors.length - 1]);
  });

  it('keeps the letter case', () => {
    for (let i = 0; i < 20; i++) {
      const typo = typoFor('G', () => i / 20) ?? '';
      expect(typo).toMatch(/^[A-Z0-9]$/);
      expect(neighborKeys('g')).toContain(typo.toLowerCase());
    }
  });

  it('keeps lowercase letters lowercase', () => {
    for (let i = 0; i < 20; i++) {
      expect(typoFor('h', () => i / 20)).toMatch(/^[a-z0-9]$/);
    }
  });

  it('mistypes digits too', () => {
    expect(neighborKeys('7')).toContain(typoFor('7', () => 0.5));
  });

  it('never mistypes symbols or whitespace', () => {
    for (const char of ['(', ' ', '\n', '_', '"', 'ą', '{', '.']) {
      expect(typoFor(char)).toBeUndefined();
    }
  });

  it('uses Math.random by default', () => {
    const typo = typoFor('k');
    expect(neighborKeys('k')).toContain(typo);
  });
});
