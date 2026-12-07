import { AlertCircle, PackageOpen } from 'lucide-react'

export function LoadingState({ label = 'A carregar…' }: { label?: string }) {
  return <div className="page-state" role="status"><span className="spinner" />{label}</div>
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="feedback-card feedback-error" role="alert">
      <AlertCircle size={20} />
      <div><strong>Não foi possível carregar esta área.</strong><p>{message}</p></div>
    </div>
  )
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="feedback-card feedback-empty">
      <PackageOpen size={24} />
      <div><strong>{title}</strong><p>{message}</p></div>
    </div>
  )
}
