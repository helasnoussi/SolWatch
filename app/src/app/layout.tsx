import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import { SITE_DESCRIPTION, SITE_TITLE, siteUrl } from "@/lib/site";
import { PageAnalytics } from "./analytics";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: "SolWatch",
  keywords: ["SolWatch", "Solana", "Solana alerts", "Solana governance", "validator releases", "on-chain proof"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "SolWatch", title: SITE_TITLE, description: SITE_DESCRIPTION, url: "/" },
  twitter: { card: "summary", title: SITE_TITLE, description: SITE_DESCRIPTION },
  // Google Search Console ownership check (HTML tag method), set in Vercel.
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render every page per request, the 404 page included: the CSP nonce that
  // lets Next.js scripts run only exists once there is a request.
  await connection();
  return (
    <html lang="en" translate="no" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PageAnalytics />
      </body>
    </html>
  );
}
