import type { Metadata } from "next";
import { Geist, Spectral } from "next/font/google";
import "./globals.css";

// Type: Spectral (a book serif, matching the ex libris logo) for headings, Geist for everything you read and press.
// Both are free (SIL Open Font License) and served from this site by next/font.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  style: ["normal", "italic"],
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
        className={`${geist.variable} ${spectral.variable} font-sans antialiased`}
      >
        {children}
      </body>
    </html>
  );
}