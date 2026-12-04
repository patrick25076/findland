import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://findland.app"),
  title: "FindLand",
  description: "Any AI assistant can book a local business in Finland that only takes bookings by phone, email or a form.",
  // Link previews (WhatsApp, Slack, iMessage) show the wordmark picture on every page, never the bare icon.
  openGraph: { siteName: "FindLand", type: "website", images: [{ url: "/edition/og.jpg", width: 1200, height: 630, alt: "The FindLand wordmark over a night sky with three glass lenses" }] },
  twitter: { card: "summary_large_image", images: ["/edition/og.jpg"] },
  icons: { icon: [{ url: "/favicon.ico?v=2", sizes: "48x48" }, { url: "/edition/assets/favicon-f.svg", type: "image/svg+xml" }], apple: "/edition/assets/touch-icon-wordmark.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
