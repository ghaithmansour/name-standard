import type { Metadata } from "next";
import { Gilda_Display, Marcellus_SC, Montserrat, Public_Sans } from "next/font/google";
import { MetalDefs } from "@/components/hallmark/marks";
import { Notices } from "@/components/shell/Notices";
import { PasscodeDialog } from "@/components/shell/PasscodeDialog";
import "./globals.css";

const gilda = Gilda_Display({ weight: "400", subsets: ["latin"], variable: "--font-gilda", display: "swap" });
const publicSans = Public_Sans({ weight: ["400", "500", "600"], subsets: ["latin"], variable: "--font-public-sans", display: "swap" });
const montserrat = Montserrat({ weight: ["300", "800"], subsets: ["latin"], variable: "--font-montserrat", display: "swap" });
const marcellus = Marcellus_SC({ weight: "400", subsets: ["latin"], variable: "--font-marcellus", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Name Standard", template: "%s · Name Standard" },
  description: "AI device intelligence: standardised evaluation, certification, comparison and procurement for AI PCs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gilda.variable} ${publicSans.variable} ${montserrat.variable} ${marcellus.variable}`}>
      <body>
        <MetalDefs />
        {children}
        <PasscodeDialog />
        <Notices />
      </body>
    </html>
  );
}
