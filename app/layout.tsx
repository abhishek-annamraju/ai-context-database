import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import { VisitBeacon } from "@/components/VisitBeacon";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "AI Context Database",
  description: "A memory for what business data means.",
  icons: { icon: "/images/logo.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body className="min-h-screen font-sans antialiased">{children}<VisitBeacon /></body>
    </html>
  );
}
