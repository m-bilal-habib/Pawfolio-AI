import { StyleSheet, View } from 'react-native';
import { Text } from './components/BrandText';
import { Palette, useStyles } from './theme';

export const shadow = {
  shadowColor: '#49372D',
  shadowOpacity: 0.1,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

// ---------- MOCK (made-up) data. Later this will come from the backend ----------
export const owner = { name: 'Asma' };

// ---------- Small label: is this record verified by the clinic? ----------
export function TrustLabel({
  verified,
  ownerText = 'Reported by you · not verified',
}: {
  verified: boolean;
  ownerText?: string;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.pill, verified ? styles.pillOk : styles.pillWarn]}>
      <Text style={[styles.pillText, verified ? styles.pillTextOk : styles.pillTextWarn]}>
        {verified ? '✓ Verified by clinic' : ownerText}
      </Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  pillOk: { backgroundColor: colors.sageSoft },
  pillWarn: { backgroundColor: colors.terracottaSoft },
  pillText: { fontSize: 12, fontWeight: '700' },
  pillTextOk: { color: colors.sageDark },
  pillTextWarn: { color: colors.terracottaDark },
});
