import type { Metadata } from "next";
import { Google_Sans, Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });
const googleSans = Google_Sans({ variable: "--font-google-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "BaseCamp", template: "%s · BaseCamp" },
  description: "Requests and approvals for SRM IST Tiruchirappalli",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${googleSans.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
