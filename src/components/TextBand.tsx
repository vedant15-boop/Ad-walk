import { useState } from "react";
import { View, Text, StyleSheet } from "react-native";

/**
 * A header or footer: a strip of text (the header is black on white, the footer white on black) taking a set share of the
 * screen height, with the ad playing in the space left between the two.
 *
 * Text is sized from the strip's measured height, then shrunk to fit if the
 * line is too long for the width — one line only, so a long message gets
 * smaller rather than taller.
 */
export function TextBand({ percent, text, light = false }: { percent: number; text: string; light?: boolean }) {
  const [height, setHeight] = useState(0);
  if (percent <= 0) return null;
  return (
    <View
      style={[styles.band, { height: `${percent}%` }, light && styles.bandLight]}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      {height > 0 && !!text && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.3}
          style={[styles.text, { fontSize: Math.round(height * 0.5) }, light && styles.textDark]}
        >
          {text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { width: "100%", backgroundColor: "#000", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  bandLight: { backgroundColor: "#fff" },
  textDark: { color: "#000" },
  text: { width: "100%", color: "#fff", fontWeight: "700", textAlign: "center" },
});
