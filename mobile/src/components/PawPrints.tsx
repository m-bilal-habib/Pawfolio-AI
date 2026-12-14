import { StyleSheet } from 'react-native';
import { Text } from './BrandText';
import { Palette, useStyles } from '../theme';

// Very light paw-print decorations in the background.
const prints = [
  { top: 70, right: -8, size: 70, rotate: '20deg' },
  { top: 360, left: -16, size: 58, rotate: '-18deg' },
  { top: 600, right: 20, size: 46, rotate: '12deg' },
];

export function PawPrints() {
  const styles = useStyles(makeStyles);
  return (
    <>
      {prints.map((p, i) => (
        <Text
          key={i}
          pointerEvents="none"
          style={[
            styles.paw,
            { top: p.top, right: p.right, left: p.left, fontSize: p.size, transform: [{ rotate: p.rotate }] },
          ]}
        >
          🐾
        </Text>
      ))}
    </>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  paw: { position: 'absolute', opacity: 0.09 },
});
