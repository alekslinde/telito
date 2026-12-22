/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

// Design tokens for accessibility, inclusive of everyone:
// - min touch target 72x72 (exceeds WCAG 2.2 AA 44px + AAA preference)
// - base font 22, titles 28-34, allows OS scaling to 200%
// - contrast ratio >= 7:1 (AAA). Pure black/white + yellow focus.
// - no thin fonts, no low-opacity text, no time-based gestures.
//
// No react-native import here on purpose: the contrast claims below are
// checked by `npm test`, which loads this file in plain Node.

export const Colors = {
  light: {
    background: '#FFFFFF',
    surface: '#F2F2F2',
    text: '#000000',
    primary: '#005A00', // dark green on white = 7.5:1
    primaryText: '#FFFFFF',
    danger: '#B00000', // 7:1 on white
    dangerText: '#FFFFFF',
    placeholder: '#4A4A4A', // example text inside inputs, 7.9:1 on surface
    focus: '#FFD600', // focus ring
    border: '#000000',
  },
  dark: {
    background: '#000000',
    surface: '#1A1A1A',
    text: '#FFFFFF',
    primary: '#4ADE80', // light green on black >10:1
    primaryText: '#000000',
    danger: '#FF6B6B',
    dangerText: '#000000', // white on this red is under 3:1; black is 7.5:1
    placeholder: '#B0B0B0', // 8:1 on surface
    focus: '#FFD600',
    border: '#FFFFFF',
  },
} as const;

export const Sizes = {
  minTouch: 72,
  bigButtonHeight: 84,
  fontBase: 22,
  fontTitle: 30,
  fontHuge: 36,
  radius: 16,
  gap: 12,
};

// Ring shown while a control has keyboard / switch focus. An outline, not a
// border, so nothing on screen shifts when it appears. Pair it with
// `outlineColor: Colors[scheme].focus`.
export const sharedStyles = {
  focusRing: {
    outlineWidth: 4,
    outlineStyle: 'solid',
  },
} as const;
