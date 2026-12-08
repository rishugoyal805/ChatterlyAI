import React from "react";
import "./globals.css";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import ThemeInitializer from "@/components/ThemeInitializer";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "ChatterlyAI - Chat Together, Think Smarter",
  description:
    "Join thousands of people who are revolutionizing their working experience with collaborative AI assistance with friends.",
  icons: {
    icon: "/favicon.ico",
  },
  verification: {
    google: "Tw09hzfEP_noVIYeF008VqHNPbL-MdVLkUevFXKOpxs",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('chatterly_theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}`,
          }}
        />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <ThemeInitializer />
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
