import { ArrowLeft, Check, CreditCard, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/Feedback'
import { GameArtwork } from '../components/GameCard'
import { useCurrency } from '../context/CurrencyContext'
import { api } from '../services/api'
import type { CartItem } from '../types'

const paymentMethods = [
  { value: 'multicaixa_express', label: 'Multicaixa Express' },
  { value: 'multicaixa_reference', label: 'Referência Multicaixa / ATM' },
  { value: 'unitel_money', label: 'Unitel Money' },
  { value: 'afrimoney', label: 'Afrimoney' },
  { value: 'paypay_ao', label: 'PayPay AO' },
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'bank_transfer', label: 'Transferência bancária' },
]

export default function CartPage() {
  const { currency, currencies, error: currencyError, formatPrice, setCurrency } = useCurrency()
  const [items, setItems] = useState<CartItem[]>([])
  const [selectedCartItemIds, setSelectedCartItemIds] = useState<number[]>([])
  const [paymentMethod, setPaymentMethod] = useState(paymentMethods[0].value)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.cart(controller.signal)
      .then(({ items: loadedItems }) => {
        setItems(loadedItems)
        setSelectedCartItemIds(loadedItems
          .filter((item) => item.isActive && item.priceCents > 0)
          .map((item) => item.cartItemId))
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o carrinho.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const selectableItems = useMemo(
    () => items.filter((item) => item.isActive && item.priceCents > 0),
    [items],
  )
  const selectedItems = useMemo(
    () => items.filter((item) => selectedCartItemIds.includes(item.cartItemId)),
    [items, selectedCartItemIds],
  )
  const totalCents = useMemo(
    () => selectedItems.reduce((total, item) => total + item.priceCents, 0),
    [selectedItems],
  )
  const allSelectableItemsSelected = selectableItems.length > 0
    && selectableItems.every((item) => selectedCartItemIds.includes(item.cartItemId))
  const containsInvalidSelectedItem = selectedItems.some((item) => !item.isActive || item.priceCents <= 0)

  async function removeItem(item: CartItem) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await api.removeCartItem(item.cartItemId)
      setItems((current) => current.filter((entry) => entry.cartItemId !== item.cartItemId))
      setSelectedCartItemIds((current) => current.filter((id) => id !== item.cartItemId))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover este artigo.')
    } finally {
      setBusy(false)
    }
  }

  async function checkout() {
    const selectedIds = selectedItems.map((item) => item.cartItemId)
    if (selectedIds.length === 0) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { order, itemCount } = await api.checkout(currency, paymentMethod, selectedIds)
      const completedIds = new Set(selectedIds)
      setItems((current) => current.filter((item) => !completedIds.has(item.cartItemId)))
      setSelectedCartItemIds((current) => current.filter((id) => !completedIds.has(id)))
      setMessage(`Encomenda simulada #${order.id} registada com sucesso. ${itemCount} jogo(s) foram adicionados à tua biblioteca; nenhum pagamento real foi efectuado.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir o checkout simulado.')
    } finally {
      setBusy(false)
    }
  }

  function toggleSelectAll() {
    const selectableIds = selectableItems.map((item) => item.cartItemId)
    setSelectedCartItemIds((current) => allSelectableItemsSelected
      ? current.filter((id) => !selectableIds.includes(id))
      : [...new Set([...current, ...selectableIds])])
  }

  function toggleItemSelection(item: CartItem) {
    if (!item.isActive || item.priceCents <= 0) return
    setSelectedCartItemIds((current) => current.includes(item.cartItemId)
      ? current.filter((id) => id !== item.cartItemId)
      : [...current, item.cartItemId])
  }

  if (loading) return <section className="page-container page-section"><LoadingState label="A carregar o carrinho…" /></section>

  return (
    <section className="page-container page-section cart-page">
      <Link className="back-link" to="/store"><ArrowLeft size={16} />Voltar ao catálogo</Link>
      <div className="page-intro">
        <span className="eyebrow">A TUA SELECÇÃO</span>
        <h1>Carrinho<span>.</span></h1>
        <p>Revê os jogos e conclui uma encomenda de demonstração. Nenhum pagamento real será efectuado.</p>
      </div>
      {error && <ErrorState message={error} />}
      {message && <div className="inline-success" role="status"><Check size={17} />{message}</div>}
      {selectedItems.length > 0 && currencyError && <ErrorState message={currencyError} />}
      {items.length === 0 ? (
        <div className="feedback-card cart-empty">
          <div><strong>O carrinho está vazio</strong><p>Explora o catálogo e adiciona jogos para continuar.</p></div>
          <Link className="button button-accent" to="/store">Explorar jogos</Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            <div className="cart-selection-toolbar">
              <label className="cart-select-all">
                <input
                  type="checkbox"
                  checked={allSelectableItemsSelected}
                  disabled={busy || selectableItems.length === 0}
                  onChange={toggleSelectAll}
                />
                <span>Seleccionar todos os jogos pagos</span>
              </label>
              <span>{selectedItems.length} seleccionado(s)</span>
            </div>
            {items.map((item) => (
              <article className={`cart-item${item.isActive ? '' : ' is-unavailable'}`} key={item.cartItemId}>
                <Link className="cart-item-art" to={`/store/games/${encodeURIComponent(item.slug)}`}><GameArtwork game={item} /></Link>
                <div className="cart-item-copy">
                  <label className="cart-item-select">
                    <input
                      type="checkbox"
                      checked={selectedCartItemIds.includes(item.cartItemId)}
                      disabled={busy || !item.isActive || item.priceCents <= 0}
                      onChange={() => toggleItemSelection(item)}
                      aria-label={`Seleccionar ${item.title} (${item.platform})`}
                    />
                    <span>{item.priceCents <= 0 ? 'Jogo grátis' : item.isActive ? 'Seleccionar' : 'Indisponível'}</span>
                  </label>
                  <span className="eyebrow">{item.platform}</span>
                  <h2><Link to={`/store/games/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h2>
                  <p>{item.genre || 'Jogo'}</p>
                  {!item.isActive && <strong className="cart-unavailable">Indisponível no catálogo</strong>}
                  {item.priceCents <= 0 && <small className="cart-free-item-note">Jogos grátis não podem ser comprados pelo carrinho; remove este artigo.</small>}
                </div>
                <strong className="cart-item-price">{item.priceCents === 0 ? 'Grátis' : formatPrice(item.priceCents)}</strong>
                <button className="icon-button cart-remove" type="button" aria-label={`Remover ${item.title} (${item.platform})`} disabled={busy} onClick={() => removeItem(item)}>
                  <Trash2 size={17} />
                </button>
              </article>
            ))}
          </div>
          <aside className="cart-summary">
            <h2>Resumo da selecção</h2>
            <p className="cart-selected-count">{selectedItems.length} jogo(s) seleccionado(s)</p>
            {selectedItems.length > 0 && (
              <>
                <label className="form-field">Moeda
                  <select value={currency} onChange={(event) => setCurrency(event.target.value as typeof currency)}>
                    {currencies.map((rate) => <option value={rate.currency} key={rate.currency}>{rate.currency}</option>)}
                  </select>
                </label>
                <label className="form-field">Método de pagamento simulado
                  <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                    {paymentMethods.map((method) => <option value={method.value} key={method.value}>{method.label}</option>)}
                  </select>
                </label>
              </>
            )}
            <div className="cart-total"><span>Total</span><strong>{totalCents === 0 ? 'Grátis' : formatPrice(totalCents)}</strong></div>
            {selectedItems.length === 0 ? (
              <p className="cart-selection-empty">
                {selectableItems.length === 0
                  ? 'Não há jogos pagos disponíveis para seleccionar.'
                  : 'Selecciona os jogos pagos que pretendes comprar.'}
              </p>
            ) : (
              <p className="cart-simulation-note"><CreditCard size={16} />Demonstração: não introduzas dados bancários. A encomenda fictícia adiciona apenas os jogos seleccionados à tua biblioteca.</p>
            )}
            <button className="button button-accent cart-checkout" type="button" disabled={busy || selectedItems.length === 0 || containsInvalidSelectedItem || currencies.length === 0} onClick={checkout}>
              {busy ? 'A processar…' : 'Concluir checkout simulado'}
            </button>
          </aside>
        </div>
      )}
    </section>
  )
}
