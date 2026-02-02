import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Providers } from "@/components/providers"
import "./globals.css"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Lazrak Bp - Simulation ",
  description: "Dashboard de gestion des opportunités et projets",
  generator: "v0.app",
  icons: {
    icon: [
      {
        url: "/images/lazrak-logo-small.png",
        type: "image/png",
        sizes: "32x32",
      },
      {
        url: "/images/lazrak-logo-small.png",
        type: "image/png",
        sizes: "16x16",
      },
    ],
    shortcut: "/images/lazrak-logo-small.png",
    apple: "/images/lazrak-logo-small.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <link
          rel="icon"
          type="image/png"
          href="/images/lazrak-logo-small.png"
          sizes="32x32"
        />
        <link
          rel="shortcut icon"
          type="image/png"
          href="/images/lazrak-logo-small.png"
        />
        <link
          rel="apple-touch-icon"
          href="/images/lazrak-logo-small.png"
        />
      </head>
      <body className={`font-sans antialiased`}>
        <Providers>
          {children}
        </Providers>
        <Analytics />
      </body>
    </html>
  )
}
