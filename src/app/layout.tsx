import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pentagon POS — Mobile Admin",
  description: "Mobile-first pricelist, orders, and staff management for Pentagon POS",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0053E2",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-wm-bg text-wm-ink">
        {children}
      </body>
    </html>
  );
}
