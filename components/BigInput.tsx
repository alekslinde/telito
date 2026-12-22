/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import React, { useState } from 'react';
import { TextInput, TextInputProps, StyleSheet, useColorScheme } from 'react-native';
import { Colors, Sizes, sharedStyles } from '../theme';

// The only text field in the app: one large, high-contrast line of text.
// The label is required because a placeholder disappears as soon as someone
// starts typing, and a screen reader then has nothing to announce.

type Props = Omit<TextInputProps, 'style' | 'placeholderTextColor' | 'accessibilityLabel'> & {
  accessibilityLabel: string;
};

export function BigInput({ onFocus, onBlur, ...rest }: Props) {
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      autoCorrect={false}
      returnKeyType="done"
      {...rest}
      placeholderTextColor={c.placeholder}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        styles.input,
        { color: c.text, borderColor: c.border, backgroundColor: c.surface },
        focused && [sharedStyles.focusRing, { outlineColor: c.focus }],
      ]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    fontSize: 24,
    borderWidth: 3,
    borderRadius: Sizes.radius,
    padding: 16,
    minHeight: Sizes.minTouch,
  },
});
