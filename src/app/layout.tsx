import type { Metadata, Viewport } from "next";
import { Onest, Montserrat_Alternates } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const onest = Onest({
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700", "800", "900"],
  variable: "--font-onest",
  display: "swap",
});

const montserratAlt = Montserrat_Alternates({
  subsets: ["latin", "cyrillic"],
  weight: ["500"],
  variable: "--font-montserrat-alt",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Точка опоры",
  description: "место, где тебя услышат",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`dark ${onest.variable} ${montserratAlt.variable}`}>
      <head>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body className="bg-black text-white font-sans min-h-screen text-[15px] leading-[1.4] selection:bg-[#ff8a1f] selection:text-black">
        {children}
      </body>
    </html>
  );
}
