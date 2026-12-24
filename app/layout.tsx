import type { Metadata } from "next";
import { Geist, Geist_Mono, Oxanium } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const oxanium = Oxanium({
  variable: "--font-heading",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Chartroom — Star Citizen overlay",
  description:
    "A personal Star Citizen 5.0 companion with a starmap, blueprint drop odds, optional ship telemetry, and a while-flying overlay.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${oxanium.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#070b10] font-sans text-[#e7eef3]">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
