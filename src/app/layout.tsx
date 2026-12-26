import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { LiveCanvas } from "@/components/ui/live-canvas";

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
    "One platform. Infinite possibilities. AI agents, smart QR passes, event management, digital IDs, certificates and workflow automation.",
  metadataBase: new URL("https://nexusai-three-mauve.vercel.app"),
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://nexusai-three-mauve.vercel.app",
    siteName: "NEXUS",
    title: "NEXUS — AI-Powered Organizational Operating System",
    description: "AI + Events + Smart Passes. The intelligent OS for organizations.",
  },
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased text-white relative`}>
        <LiveCanvas />
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
