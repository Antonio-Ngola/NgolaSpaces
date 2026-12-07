import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../services/api'
import type { CurrencyRate } from '../types'

type CurrencyCode = CurrencyRate['currency']

interface CurrencyContextValue {
  currency: CurrencyCode
  currencies: CurrencyRate[]
  error: string
  setCurrency: (currency: CurrencyCode) => void
  formatPrice: (priceCents: number) => string
  refreshRates: () => Promise<void>
}

const currencyLocales: Record<CurrencyCode, string> = {
  AOA: 'pt-AO',
  USD: 'en-US',
  EUR: 'pt-PT',
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

function getStoredCurrency(): CurrencyCode {
  const stored = window.localStorage.getItem('ngolaspaces.currency')
  return stored === 'USD' || stored === 'EUR' ? stored : 'AOA'
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<CurrencyCode>(getStoredCurrency)
  const [rates, setRates] = useState<CurrencyRate[]>([{ currency: 'AOA', rateToAoa: 1 }])
  const [error, setError] = useState('')
  const [ratesLoaded, setRatesLoaded] = useState(false)

  const refreshRates = useCallback(async () => {
    try {
      const { rates: loadedRates } = await api.currencyRates()
      setRates(loadedRates)
      setError('')
      setRatesLoaded(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as taxas de câmbio.')
      setRatesLoaded(true)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api.currencyRates(controller.signal)
      .then(({ rates: loadedRates }) => {
        setRates(loadedRates)
        setError('')
        setRatesLoaded(true)
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as taxas de câmbio.')
        setRatesLoaded(true)
      })
    return () => controller.abort()
  }, [])

  const currencies = useMemo(
    () => rates.filter((rate) => rate.rateToAoa !== null && Number(rate.rateToAoa) > 0),
    [rates],
  )

  useEffect(() => {
    if (!ratesLoaded) return
    if (currencies.some((rate) => rate.currency === currency)) return
    setCurrencyState('AOA')
    window.localStorage.setItem('ngolaspaces.currency', 'AOA')
  }, [currency, currencies, ratesLoaded])

  const value = useMemo<CurrencyContextValue>(() => ({
    currency,
    currencies,
    error,
    refreshRates,
    setCurrency(nextCurrency) {
      if (!currencies.some((rate) => rate.currency === nextCurrency)) {
        throw new Error(`A moeda ${nextCurrency} ainda não está configurada.`)
      }
      setCurrencyState(nextCurrency)
      window.localStorage.setItem('ngolaspaces.currency', nextCurrency)
    },
    formatPrice(priceCents) {
      const rate = currencies.find((item) => item.currency === currency)
      if (!rate) return new Intl.NumberFormat(currencyLocales.AOA, { style: 'currency', currency: 'AOA' }).format(priceCents / 100)
      const amount = priceCents / 100 / Number(rate.rateToAoa)
      return new Intl.NumberFormat(currencyLocales[currency], {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
      }).format(amount)
    },
  }), [currency, currencies, error, refreshRates])

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export function useCurrency() {
  const context = useContext(CurrencyContext)
  if (!context) throw new Error('useCurrency deve ser usado dentro de CurrencyProvider.')
  return context
}
