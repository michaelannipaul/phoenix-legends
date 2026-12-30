import type { Metadata, Viewport } from "next";
import { Orbitron, Rajdhani } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";


import { AuthProvider } from "@/context/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import AuthModal from "@/components/AuthModal";
import GlobalChat from "@/components/GlobalChat";
import StadiumLightsBackground from "@/components/StadiumLightsBackground";
import CodedSplashScreen from "@/components/CodedSplashScreen";
import PageTransition from "@/components/PageTransition";

const orbitron = Orbitron({
  subsets: ["latin"],
  variable: "--font-orbitron",
  display: "swap",
  weight: ["400", "600", "700", "800", "900"],
});

const rajdhani = Rajdhani({
  subsets: ["latin"],
  variable: "--font-rajdhani",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "PHOENIX LEGENDS — Competitive EA Sports FC & eFootball PES Tournaments",
  description:
    "The premier competitive esports arena for EA Sports FC and eFootball PES. Join tournaments, rise through the leaderboards, and claim cash prize pools.",
  keywords: [
    "EA Sports FC 27",
    "Konami eFootball",
    "eFootball PES",
    "Esports Tournament",
    "Gaming Community",
    "Phoenix Legends",
    "Cash Prize Tournaments",
  ],
  authors: [{ name: "Phoenix Legends Esports Federation" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${orbitron.variable} ${rajdhani.variable} dark antialiased scroll-smooth`}
    >
      <body className="min-h-screen bg-transparent text-neutral-100 flex flex-col font-body selection:bg-[#ff5500] selection:text-white relative">
        <CodedSplashScreen />
        <StadiumLightsBackground />
        <AuthProvider>
          <Suspense fallback={<div className="h-16 bg-[#0e0e12]" />}>
            <Navbar />
          </Suspense>
          <main className="flex-1 pt-16 sm:pt-20">
            <PageTransition>
              <Suspense fallback={null}>
                {children}
              </Suspense>
            </PageTransition>
          </main>
          <Footer />
          <AuthModal />
          <GlobalChat />
        </AuthProvider>
      </body>
    </html>
  );
}

