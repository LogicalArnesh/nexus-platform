import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NEXUS — AI-Powered Organizational Operating System",
    template: "%s | NEXUS",
  },
  description:
    "One platform. Infinite possibilities. AI agents, smart QR passes, event management, digital IDs, certificates and workflow automation for schools, colleges, businesses and organizers.",
  keywords: [
    "event management",
    "QR passes",
    "AI agents",
    "SaaS",
    "multi-tenant",
    "digital ID",
    "certificates",
    "automation",
    "schools",
    "colleges",
  ],
  authors: [{ name: "LogicalArnesh" }],
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://nexus-platform.vercel.app",
    siteName: "NEXUS",
    title: "NEXUS — AI-Powered Organizational Operating System",
    description:
      "AI + Events + Smart Passes. The intelligent operating system for organizations.",
  },
  twitter: {
    card: "summary_large_image",
    title: "NEXUS Platform",
    description: "AI-powered organizational operating system",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased bg-nexus-bg text-white`}>
        {children}
      </body>
    </html>
  );
}
