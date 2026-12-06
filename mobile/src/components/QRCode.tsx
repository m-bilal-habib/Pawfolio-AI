import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';

/** Draws a QR code with plain Views (works on phone and web). Display only. */
export function QRCode({ value, size = 160, color = '#49372D', bg = '#FFFFFF' }: { value: string; size?: number; color?: string; bg?: string }) {
  const rows = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    const out: { start: number; len: number }[][] = [];
    for (let r = 0; r < n; r++) {
      const runs: { start: number; len: number }[] = [];
      let c = 0;
      while (c < n) {
        if (qr.isDark(r, c)) {
          let e = c;
          while (e < n && qr.isDark(r, e)) e++;
          runs.push({ start: c, len: e - c });
          c = e;
        } else c++;
      }
      out.push(runs);
    }
    return { out, n };
  }, [value]);
  const pad = 8;
  const cell = (size - pad * 2) / rows.n;
  return (
    <View style={{ width: size, height: size, backgroundColor: bg, borderRadius: 14, padding: pad }} accessibilityLabel="QR code" accessible>
      {rows.out.map((runs, r) => (
        <View key={r} style={{ height: cell, width: cell * rows.n }}>
          {runs.map((run) => (
            <View key={run.start} style={{ position: 'absolute', left: run.start * cell, width: run.len * cell + 0.5, height: cell + 0.5, backgroundColor: color }} />
          ))}
        </View>
      ))}
    </View>
  );
}
