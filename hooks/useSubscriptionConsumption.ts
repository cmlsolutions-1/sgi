"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useAuthStore } from "@/store/auth.store"
import { getCompanyConsumption } from "@/services/subscriptionService"
import type { CompanyConsumption } from "@/lib/subscriptions/model"

export function useSubscriptionConsumption(enabled: boolean) {
  const companyId = useAuthStore(s => s.company?.id), token = useAuthStore(s => s.accessToken)
  const [state, setState] = useState<{ companyId?: string; token: string | null; data?: CompanyConsumption; error?: string }>({ token: null })
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    if (!enabled || !companyId || !token) return
    const request = ++sequence.current
    try {
      const data = await getCompanyConsumption(companyId)
      const session = useAuthStore.getState()
      if (request === sequence.current && session.company?.id === companyId && session.accessToken === token) setState({ companyId, token, data })
    } catch (error) {
      if (request === sequence.current) setState(current => ({ companyId, token, data: current.companyId === companyId && current.token === token ? current.data : undefined, error: error instanceof Error ? error.message : "No se pudo consultar el consumo" }))
    }
  }, [enabled, companyId, token])
  useEffect(() => {
    void refresh()
    const focus = () => { void refresh() }
    const timer = setInterval(focus, 60_000)
    window.addEventListener("focus", focus)
    return () => { sequence.current++; clearInterval(timer); window.removeEventListener("focus", focus) }
  }, [refresh])
  const current = state.companyId === companyId && state.token === token
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, ready: current, refresh }
}
