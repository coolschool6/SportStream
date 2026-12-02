import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SportStream+ — Live sports & TV",
  description: "Live sports events, match sources, television channels and your favourites in one place.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SportStream+" },
  icons: {
    apple: "/icons/apple-touch-icon-v2.png",
    icon: "/icons/favicon-v2.png",
    shortcut: "/icons/favicon-v2.png",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ff5a1f" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
