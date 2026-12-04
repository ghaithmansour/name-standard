import path from "node:path";
import { Font, StyleSheet } from "@react-pdf/renderer";
import type { GradeKey } from "@/engine/types";

/** Print palette for the Hallmark direction: white paper, velvet-green ink, flat metal tones. */
export const C = {
  paper: "#FFFFFF",
  velvet: "#123A33",
  velvetSoft: "#E7EEEB",
  ink: "#1D2522",
  muted: "#5B6B66",
  rule: "#C9D4D0",
  copper: "#A85F33",
  pass: "#1F6B4F",
} as const;

export const METAL: Record<GradeKey, { fill: string; light: string; text: string; symbol: string }> = {
  platinum: { fill: "#A9B0B7", light: "#E4E7EA", text: "#22282D", symbol: "Pt" },
  gold: { fill: "#C29A3E", light: "#F3E2B3", text: "#3B2A07", symbol: "Au" },
  silver: { fill: "#B5BBC1", light: "#EDF0F2", text: "#262B30", symbol: "Ag" },
  standard: { fill: "#7D8790", light: "#D5DADF", text: "#FFFFFF", symbol: "St" },
  basic: { fill: "#4A4642", light: "#B9B4AE", text: "#FFFFFF", symbol: "Fe" },
};

let registered = false;

export function registerFonts() {
  if (registered) return;
  const dir = path.join(process.cwd(), "assets", "fonts");
  Font.register({
    family: "PublicSans",
    fonts: [
      { src: path.join(dir, "PublicSans-Regular.ttf"), fontWeight: 400 },
      { src: path.join(dir, "PublicSans-SemiBold.ttf"), fontWeight: 600 },
    ],
  });
  Font.register({ family: "Gilda", src: path.join(dir, "GildaDisplay-Regular.ttf") });
  Font.register({
    family: "Montserrat",
    fonts: [
      { src: path.join(dir, "Montserrat-Light.ttf"), fontWeight: 300 },
      { src: path.join(dir, "Montserrat-ExtraBold.ttf"), fontWeight: 800 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

export const s = StyleSheet.create({
  page: { backgroundColor: C.paper, color: C.ink, fontFamily: "PublicSans", fontSize: 9, paddingTop: 36, paddingBottom: 54, paddingHorizontal: 40 },
  h1: { fontFamily: "Gilda", fontSize: 22, lineHeight: 1.25, color: C.velvet },
  h2: { fontFamily: "Gilda", fontSize: 13, lineHeight: 1.25, color: C.velvet, marginTop: 16, marginBottom: 6 },
  label: { fontSize: 7.5, color: C.muted },
  muted: { color: C.muted },
  strong: { fontWeight: 600 },
  rule: { borderBottomWidth: 0.75, borderBottomColor: C.rule },
  row: { flexDirection: "row" },
  cell: { paddingVertical: 3.5, paddingRight: 6 },
  th: { fontSize: 7.5, color: C.muted, paddingVertical: 4, paddingRight: 6 },
  num: { textAlign: "right" },
  note: { fontSize: 7.5, color: C.muted, marginTop: 4 },
});
