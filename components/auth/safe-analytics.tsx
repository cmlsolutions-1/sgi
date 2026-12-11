"use client"

import { usePathname } from "next/navigation"
import { Analytics } from "@vercel/analytics/next"

export function SafeAnalytics() {
  const path = usePathname()
  // Recovery URLs carry a one-time credential. Do not mount analytics on them.
  return path === "/reset-password" ? null : <Analytics beforeSend={event => new URL(event.url).pathname === "/reset-password" ? null : event} />
}
