import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PageAnalytics } from "./analytics";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SolWatch",
  description:
    "AI agent tracking Solana protocol announcements, delivering curated voice alerts with verifiable on-chain proof.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" translate="no" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PageAnalytics />
      </body>
    </html>
  );
}
