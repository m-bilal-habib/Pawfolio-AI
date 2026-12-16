import type { Metadata } from "next";
import { Inter, Nunito } from "next/font/google";
import "./globals.css";

// Type: Nunito (rounded, friendly, like the hedgehog logo) for headings, Inter for everything you read and press.
// Both are free (SIL Open Font License) and served from this site by next/font. The clinic app uses the same pair.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "Pawfolio AI: Veterinary records, simplified",
  description:
    "One connected record for clinics and pet homes. AI drafts, the veterinarian decides, and every confirmed order becomes a clear care plan at home.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${nunito.variable} font-sans antialiased`}
      >
        {children}
      </body>
    </html>
  );
}