import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { SPECIMEN_NOTICE, type CertificateState } from "@/engine/certificate";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtDate } from "@/lib/format";
import type { CertificateView } from "../services/devices";
import { GradeMark, Wordmark } from "./components";
import { C, METAL, s } from "./theme";

const STATE_TEXT: Record<CertificateState, string | null> = {
  valid: null,
  expired: "Expired",
  revoked: "Revoked",
  superseded: "Superseded",
  tampered: "Integrity check failed",
  not_found: "Not found",
};

export function CertificateDocument({ cert, state, qrDataUrl, verifyUrl }: { cert: CertificateView; state: CertificateState; qrDataUrl: string; verifyUrl: string }) {
  const p = cert.payload;
  const metal = METAL[cert.grade];
  const stamp = STATE_TEXT[state];

  return (
    <Document title={`Certificate ${cert.code}`} author="Name Standard" subject="AI device certificate (specimen)">
      <Page size="A4" style={[s.page, { padding: 28 }]}>
        <View style={{ flex: 1, borderWidth: 2, borderColor: C.velvet, padding: 6 }}>
          <View style={{ flex: 1, borderWidth: 0.75, borderColor: C.velvet, paddingHorizontal: 40, paddingVertical: 34, alignItems: "center" }}>
            <Text
              style={{ position: "absolute", top: 330, left: 40, right: 40, textAlign: "center", fontFamily: "Gilda", fontSize: 96, color: "#EEF2F0", transform: "rotate(-28deg)" }}
            >
              SPECIMEN
            </Text>

            <Wordmark size={1.6} />
            <Text style={{ fontFamily: "Gilda", fontSize: 26, lineHeight: 1.25, color: C.velvet, marginTop: 26 }}>Certificate of evaluation</Text>
            <Text style={[s.muted, { marginTop: 4 }]}>
              {p.frameworkCode} v{p.frameworkVersion}, sample criteria
            </Text>

            <View style={{ marginTop: 36, alignItems: "center" }}>
              <GradeMark grade={cert.grade} width={110} />
              <Text style={{ fontFamily: "Gilda", fontSize: 40, lineHeight: 1.2, color: C.ink, marginTop: 10 }}>{GRADE_LABEL[cert.grade]}</Text>
              <View style={{ height: 3, width: 120, backgroundColor: metal.fill, marginTop: 4 }} />
            </View>

            <Text style={{ marginTop: 26, fontSize: 11 }}>awarded to</Text>
            <Text style={{ fontFamily: "Gilda", fontSize: 22, lineHeight: 1.3, textAlign: "center", marginTop: 4 }}>{p.deviceName}</Text>
            <Text style={{ marginTop: 8, fontSize: 11 }}>with an evaluation score of {p.score.toFixed(1)} / 100</Text>

            <View style={{ flexDirection: "row", marginTop: 34, gap: 26, alignItems: "flex-start" }}>
              <View style={{ width: 250 }}>
                {[
                  ["Certificate", cert.code],
                  ["Issued", fmtDate(cert.issuedAt)],
                  ["Valid until", fmtDate(cert.expiresAt)],
                  ["Fingerprint (SHA-256)", cert.fingerprint],
                  ["Framework checksum", p.frameworkChecksum],
                ].map(([k, v]) => (
                  <View key={k} style={{ marginBottom: 5 }}>
                    <Text style={s.label}>{k}</Text>
                    <Text style={{ fontSize: k.startsWith("Fingerprint") || k.startsWith("Framework") ? 6.5 : 10 }}>{v}</Text>
                  </View>
                ))}
              </View>
              <View style={{ alignItems: "center" }}>
                <Image src={qrDataUrl} style={{ width: 96, height: 96 }} />
                <Text style={[s.label, { marginTop: 3, width: 120, textAlign: "center" }]}>Scan to verify, or visit {verifyUrl}</Text>
              </View>
            </View>

            {stamp && (
              <View style={{ position: "absolute", top: 120, right: 46, borderWidth: 2, borderColor: C.copper, paddingHorizontal: 10, paddingVertical: 4, transform: "rotate(12deg)" }}>
                <Text style={{ color: C.copper, fontFamily: "Gilda", fontSize: 16 }}>{stamp}</Text>
              </View>
            )}

            <Text style={{ position: "absolute", bottom: 26, left: 40, right: 40, textAlign: "center", fontSize: 8, color: C.copper }}>{SPECIMEN_NOTICE}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
