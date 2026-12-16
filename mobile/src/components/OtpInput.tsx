import { forwardRef, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput as RNTextInput, View } from 'react-native';
import { Text } from './BrandText';
import { OTP_LENGTH, codeDigits, pastedCode } from '../otp';
import { Palette, useStyles, useTheme } from '../theme';

// Six boxes for the 6-digit email code. One invisible text field lies over the boxes and takes the typing, so the
// phone's number pad, "Paste" (long press) and the keyboard's code suggestion (textContentType oneTimeCode /
// autoComplete sms-otp) all work; the boxes only show its digits. Pasting "123 456" or a whole line with the code in
// it keeps just the code. onComplete runs as soon as six digits are in, so a pasted code is checked straight away.

export type OtpInputHandle = { focus: () => void };

type Props = {
  /** The digits typed so far (no gaps: one field feeds the boxes left to right). */
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  /** Read by screen readers as the field's name. */
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
};

export const OtpInput = forwardRef<OtpInputHandle, Props>(function OtpInput({ value, onChange, onComplete, label, disabled, invalid, autoFocus }, ref) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof RNTextInput>>(null);
  const [focused, setFocused] = useState(false);
  const digits = codeDigits(value);

  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }));

  const change = (text: string) => {
    // While a code is being checked the field keeps the cursor (so it can go back to the first box) but takes no input.
    if (disabled) return;
    const next = pastedCode(text) ?? codeDigits(text);
    if (next === digits) return;
    onChange(next);
    if (next.length === OTP_LENGTH) onComplete?.(next);
  };

  const active = Math.min(digits.length, OTP_LENGTH - 1);
  return (
    <Pressable onPress={() => input.current?.focus()} disabled={disabled} accessible={false} style={styles.wrap}>
      <View style={styles.row} pointerEvents="none">
        {Array.from({ length: OTP_LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.box,
              focused && i === active && { borderColor: colors.text, borderWidth: 2 },
              invalid && { borderColor: colors.terracottaDark },
              disabled && { opacity: 0.6 },
            ]}
          >
            <Text style={styles.digit}>{digits[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <RNTextInput
        ref={input}
        value={digits}
        onChangeText={change}
        autoFocus={autoFocus}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        autoCorrect={false}
        caretHidden
        contextMenuHidden={false}
        selectionColor="transparent"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        accessibilityHint={`Enter the ${OTP_LENGTH}-digit code from the email, or paste it.`}
        accessibilityState={{ disabled: !!disabled }}
        style={styles.hidden}
      />
    </Pressable>
  );
});

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { position: 'relative' },
    row: { flexDirection: 'row', gap: 8 },
    box: {
      flex: 1,
      height: 56,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: c.muted,
      backgroundColor: c.bgSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    digit: { fontSize: 26, fontWeight: '800', color: c.text },
    // Covers the boxes so a tap or long press lands on the field; its own text is invisible.
    hidden: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 1, opacity: Platform.OS === 'web' ? 0.01 : 1 },
  });
