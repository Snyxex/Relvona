import type { Metadata, Viewport } from "next";
import QueryProvider from "@/providers/query-provider";
import "./globals.css";
import "./ux.css";
import "./relvona-application.css";

export const metadata: Metadata = {
  title: {
    default: "Relvona",
    template: "%s · Relvona",
  },
  description:
    "Self-hosted AI customer support, knowledge management and agent operations.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#070b14",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
