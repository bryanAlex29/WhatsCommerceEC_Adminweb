import { useId, useState, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import type { PlatformSession } from '../lib/platform-session'
import { Button } from './ui/button'
import { Input } from './ui/input'

export function InitialAccess({ session }: { session:PlatformSession }) {
  const state = useSyncExternalStore(session.subscribe,session.getSnapshot)
  const [email,setEmail] = useState(''); const [confirmed,setConfirmed] = useState(false); const [resendConfirmed,setResendConfirmed] = useState(false); const id = useId()
  const submit = (event:FormEvent) => { event.preventDefault(); if (confirmed) { setConfirmed(false); void session.prepareInitialAccess(email) } }
  if (state.selected?.status !== 'PENDING_ACTIVATION') return null
  const disabled = state.busy || state.writeBlocked
  return <section aria-labelledby={`${id}-title`} className="space-y-4 rounded-lg border border-border p-4">
    <h3 id={`${id}-title`} className="font-semibold">Administrador y acceso inicial</h3>
    <p>Indica el correo proporcionado por el cliente. Es independiente del contacto de la empresa y solo puede pertenecer a una empresa. La contraseña temporal se envía por correo; no se muestra aquí.</p>
    <form onSubmit={submit} className="space-y-3">
      <label htmlFor={`${id}-email`}>Correo de acceso del administrador</label>
      <Input id={`${id}-email`} type="email" autoComplete="off" maxLength={1024} required value={email} onChange={e => { setEmail(e.target.value); setConfirmed(false) }} disabled={disabled} />
      <label className="flex items-start gap-3"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={disabled} />Confirmo que el cliente indicó este correo de acceso.</label>
      <Button type="submit" disabled={disabled || !confirmed}>Preparar acceso por correo</Button>
    </form>
    <div className="space-y-4 border-t pt-6"><h4 className="font-medium">Reenviar acceso</h4><p className="form-description">Si ya existe un acceso, puedes reenviarlo al destinatario registrado, sin cambiarlo. Esto invalida la contraseña temporal y los pases anteriores. Mínimo60segundos y máximo3emisiones por hora.</p>
    <label className="flex items-start gap-3"><input type="checkbox" checked={resendConfirmed} onChange={e => setResendConfirmed(e.target.checked)} disabled={disabled} />Confirmo el reenvío al correo ya registrado; el campo de arriba no cambia ese destinatario.</label>
    <Button variant="outline" disabled={disabled || !resendConfirmed} onClick={() => { setResendConfirmed(false); void session.prepareInitialAccess() }}>Reenviar al correo de acceso registrado</Button>
    </div>
    <p className="text-sm">La empresa se activa únicamente al establecer la contraseña definitiva en el móvil. No hay activación manual desde este formulario.</p>
  </section>
}
