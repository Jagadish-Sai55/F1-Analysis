import type { Metadata } from "next";
import { Cinzel, Inter, Meie_Script } from "next/font/google";
import Footer from "./components/Footer";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const meieScript = Meie_Script({
  variable: "--font-meie-script",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "F1 Analysis",
  description: "Beyond the Limit. Into the Data. Formula 1 calendar and lap time prediction.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${cinzel.variable} ${meieScript.variable} h-full antialiased bg-[#070709]`}
    >
      <body className="flex min-h-full flex-col bg-[#070709] text-white font-sans selection:bg-[#E11D0E]/30 selection:text-white">
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
