import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { checkHealth } from '@/lib/api'
import { PlatformPanel } from '@/components/platform-panel'

type Connection = 'idle' | 'checking' | 'ready' | 'error'

const messages: Record<Connection, string> = {
  idle: 'Conexión con el servidor pendiente de comprobar.',
  checking: 'Comprobando conexión…',
  ready: 'El servidor responde correctamente. Esta comprobación no valida la base de datos.',
  error: 'No se pudo verificar el servidor. Comprueba su dirección y que esté iniciado.',
}

function App() {
  const [connection, setConnection] = useState<Connection>('idle')

  async function handleCheck() {
    setConnection('checking')
    try {
      await checkHealth()
      setConnection('ready')
    } catch {
      setConnection('error')
    }
  }

  return (
    <main className="admin-app">
      <PlatformPanel />
      <details className="technical-panel">
        <summary>Conexión y ayuda técnica</summary>
      <Card>
        <CardHeader>
          <h2 className="text-xl font-semibold">Estado del servidor</h2>
          <CardDescription>
            Verificación técnica de la API compartida con la aplicación móvil.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p role="status" aria-live="polite" aria-atomic="true">{messages[connection]}</p>
          <Button type="button" size="lg" onClick={handleCheck} disabled={connection === 'checking'}>
            {connection === 'checking' ? 'Comprobando…' : 'Comprobar conexión'}
          </Button>
        </CardContent>
      </Card>
      </details>
    </main>
  )
}

export default App
