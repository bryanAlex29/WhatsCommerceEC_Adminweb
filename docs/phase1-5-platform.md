# Subfase 1.5 — canal de plataforma AdminWeb

> **Antecedente archivado en sus apartados de invitaciones.** El propietario retiró emisión/reenvío/aceptación y mantuvo los datos. No ejecutar los comandos antiguos de Mailpit ni implementar el flujo descrito abajo. Se conserva el login/listado/consulta/registro pendiente; estado y pruebas actuales en [retiro de invitaciones](invitations-retired.md). DERCAS§19 prevalece.

## Alcance

Rama local `feature/incorporacion-empresas-ui`, desde `782e2a5` (bootstrap publicado en PR1). Aprobado por el propietario: gestión de registro/invitaciones en AdminWeb, aceptación en móvil y sesión web **exclusivamente en memoria**. Contratos: DERCAS §16 y contrato detallado §1–4 del workspace de contexto.

Implementado: login y verificación de identidad propia `PLATFORM_ADMIN`, listado paginado de empresas (hasta 20 por página), consulta de empresa, registro pendiente, emisión inicial y reenvío. Sin otros CRUD, sucursales, cambio de responsable/roles, borrado, acceso comercial global, cookies de sesión o despliegue.

Componentes shadcn/ui Button/Card existentes y Input incorporado desde el [registro oficial base-nova](https://ui.shadcn.com/r/styles/base-nova/input.json), con Base UI/cn ya instalados. Tokens corporativos y logo oficial conservados; no se agregó biblioteca visual ni dependencia.

## Recorrido

1. Login con correo/contraseña de plataforma. Se valida `SessionTokens` y se consulta `/auth/me` antes de publicar la identidad. Una cuenta sin privilegio vigente no ve empresas; se intenta revocar la sesión recién emitida.
2. Cargar el listado y sus páginas o registrar los seis campos de empresa. RUC de 13 dígitos ASCII, teléfono internacional, textos y correo ASCII/IDNA conforme al contrato. Backend es autoridad final; no se promete validación legal/SRI.
3. `201` de registro debe devolver empresa `PENDING_ACTIVATION`. No se crea usuario, sucursal ni invitación automáticamente. Se muestra el detalle de la empresa registrada.
4. Emitir la primera invitación con correo del responsable (independiente del contacto empresarial). `202` y recibo exacto `{invitationId,expiresAt}` indican persistencia para entrega, **no recepción del correo**. Nunca se recibe/muestra un código en el panel.
5. Reenvío separado sin body/correo: mantiene destinatario e invalida el código anterior. La UI no inventa un estado de emisión ausente en `CompanyFull`: ambas acciones están explícitas y el servidor resuelve `STATE_CONFLICT`.
6. El destinatario acepta en móvil según su flujo. Actualizar datos de la empresa obtiene el estado vigente; una empresa activa o suspendida no ofrece invitación inicial.

## Sesión, errores y aislamiento

- Tokens únicamente dentro de `PlatformSession`, no en snapshots UI, localStorage, sessionStorage, cookies, URL, logs ni historial de navegación. Contraseña se limpia al enviar, salir del login o esconder la página.
- Recargar crea una instancia sin credenciales. **No garantiza revocar la sesión remota anterior**: sin su refresh ya no puede revocarse desde la página nueva; permanece sujeta al vencimiento/controles del backend. No se afirma éxito de un logout durante cierre del navegador. Una restauración desde bfcache descarta el acceso y solicita login.
- Logout explícito elimina primero memoria y vistas; intenta revocar y avisa si no se confirmó. Respuestas tardías de login/detalle/renovación no restauran datos de otra generación.
- HTTP: credenciales `omit`, Bearer en cabecera, `cache: no-store`, timeout de 15 s; mensajes propios allowlist, sin excepciones/cuerpos privados del servidor.
- Solo GET con `401 ACCESS_TOKEN_EXPIRED` puede renovar una vez y repetirse una vez; refresh nunca se repite automáticamente ni puede cambiar identidad o plazo absoluto. Escrituras no hacen refresh/replay.
- Resultado incierto de registro/emisión (timeout, error no definitivo o éxito corrupto) no acredita fallo ni éxito. Bloquea nuevas escrituras hasta consultar y revisar el estado; no se reproduce la operación automáticamente. Una consulta no garantiza qué ocurrió durante una carrera: corresponde comprobar el recurso y decidir explícitamente.
- Cuotas conservadas por backend y `Retry-After` mostrado si llega válido. Ninguna protección visual reemplaza permisos server-side.
- Al esconder la página se limpian listado/detalle/recibo y se abortan solicitudes; al regresar se vuelve a consultar con permisos vigentes. Un envío en tránsito puede haber confirmado un commit, por lo que se presenta como incierto.
- React representa los metadatos como texto; no se introduce HTML remoto ni se enlazan URLs aportadas por empresas.

## Verificación

```powershell
npm run typecheck
npm run lint
npm test
npm run test:setup
npm run build
npm run smoke
npm run smoke:browser
npm run test:platform:isolated
npm run test:onboarding:mailpit
```

Las pruebas unitarias/DOM usan transporte simulado. Cubren contratos, formularios, exclusión de envíos, rechazo de privilegios, no persistencia, estados HTTP, registro/invitación separados, resultados inciertos, 401 sin replay, renovación acotada, paginación/cursor, reenvío sin body, logout y respuestas tardías.

`test:platform:isolated` requiere Node >=22.18, Docker local, Edge/Chromium ya instalado, puerto 5173 libre y Backend de invitaciones compilado en `../WhatsCommerceEC_Backend_Subfase1_5` (o `BACKEND_DIR`). No instala herramientas. Rechaza Docker remoto antes de crear fixtures. Usa PostgreSQL17 y Redis7 nuevos, nombres aleatorios/puertos loopback efímeros, roles efectivos y SQL000–007 solo dentro de esa base. Nest usa `configureApp` real con configuración de prueba explícita y CORS `http://localhost:5173`; Vite desactiva dotenv (`envDir:false`).

Ejecuta **21 comprobaciones reales**, incluyendo cliente TypeScript de plataforma y navegador Edge con React/shadcn **sin interceptar la API**. Registra empresa, emite, comprueba reenvío/cuotas, acepta al destinatario por el endpoint real y actualiza a activa. Verifica ausencia de tokens en almacenamiento/cookies, recarga sin restauración, viewport 1280/390 sin desbordamiento y sin errores JavaScript. La aceptación del destinatario en ese runner usa HTTP, **no la UI móvil nativa**. No hay worker/correo real: se comprueba persistencia de outbox, no captura SMTP.

Retira solo sus contenedores/Vite/Nest/Edge en `finally`. Un corte abrupto puede requerir revisar individualmente recursos con prefijo `wc-platform-test-`; no limpiar contenedores ajenos por patrón. Este modo corto no importa código del móvil. Ninguno de los modos crea dependencias de ejecución o build entre las aplicaciones.

### Recorrido con correo capturado y cliente móvil

El comando adicional `npm run test:onboarding:mailpit` activa el modo `--mailpit-mobile` del mismo runner. **Solo este modo** agrega worker de invitaciones real, BullMQ y Mailpit; el comando corto anterior conserva la prueba de API sin SMTP.

Requiere además el checkout móvil que contiene `src/auth/invitations.ts`, por defecto `../WhatsCommerceEC_Frontend` o el directorio indicado en `MOBILE_DIR`. El proceso Node usa `--experimental-transform-types` y un resolver limitado a importaciones relativas de sus módulos TypeScript puros. Los avisos experimentales y de detección de ESM son del harness de prueba; no se cambia el `package.json` del móvil para silenciarlos ni se alteran Metro/Expo. No es una dependencia de ejecución o build del panel.

1. Crea una instancia nueva de Mailpit, imagen oficial `v1.33.1` fijada al digest `sha256:aef2aacc11f075ec0fb6874275ee4a421e688e11a96ebb296134d1735c7761ce`, con SMTP/UI en puertos **loopback efímeros**, sin relay/configuración Gmail ni volúmenes DEV.
2. Edge registra una empresa y emite desde AdminWeb. Backend persiste emisión y outbox; la UI solo confirma registro para entrega.
3. El worker usa `wc_delivery`, reserva/valida generación y lease, publica referencias en BullMQ y envía por SMTP a Mailpit local.
4. La API v1 del buzón desechable comprueba el destinatario exacto y obtiene el código manual de 43 caracteres. En este modo **no se lee ni descifra el payload de la base para obtener el código**; no hay tokens en la respuesta del panel ni contraseñas en el correo.
5. Comprueba confirmación `SMTP_ACCEPTED` y limpieza condicional del payload recuperable. Eso acredita captura local, no entrega/lectura de un buzón real.
6. `InvitationAcceptanceFlow` del móvil consume ese código por HTTP real, sin UI nativa ni SecureStore. Se comprueba éxito, ausencia de código en snapshot, ningún login automático y rechazo del segundo uso.
7. Edge vuelve a consultar la empresa y muestra `ACTIVE`; las acciones de invitación inicial desaparecen. Se mantienen las comprobaciones de sesión en memoria, recarga, permisos y composición adaptable.

La API de Mailpit se usa únicamente sobre esa instancia nueva y local: [documentación oficial API v1](https://mailpit.axllent.org/docs/api-v1/). No se consulta un buzón real, se libera correo hacia un relay ni se solicita un código/contraseña al propietario por chat.

El worker, navegador, API, Vite, conexiones y los contenedores propios se cierran al terminar; la prueba no deja Mailpit abierto. El cierre intenta todos los recursos aunque uno falle. Para una revisión manual en Expo Go aún deben acordarse el entorno y la habilitación de invitaciones: esta comprobación no aplica SQL007 en DEV ni cambia los perfiles privados.

### Resultados ejecutados

| Comprobación | Resultado |
| --- | --- |
| `typecheck`, `lint`, `build` | Correctos. |
| `npm test` | 48 pruebas Vitest/DOM en cinco archivos; 32 nuevas respecto al bootstrap. |
| `test:setup` | Cuatro pruebas correctas, sin sobrescribir `.env`. |
| `smoke` | HTML, React, CSS y logo por HTTP correctos. |
| `smoke:browser` | Edge 1280/390, teclado, marca y estados health con API simulada correctos. |
| `test:platform:isolated` | 21 comprobaciones reales con Nest/PG17/Redis7/Edge, sin interceptar API. |
| `test:onboarding:mailpit` | 29 comprobaciones con Edge/Nest/PG17/Redis7/BullMQ, correo SMTP capturado en Mailpit y cliente TypeScript móvil real. Sin ejecución nativa. |
| `git diff --check`, lock y asset | Sin errores de whitespace; lock/dependencias sin cambios, logo idéntico al original. |

Una primera prueba DOM detectó que invalidar una sesión por `403` perdía la categoría de error para el lector de pantalla; se corrigió y pasó la regresión. Se añadió además una prueba de logout tardío para impedir que sobrescriba un login posterior. No se silenciaron los fallos ni se atribuye aceptación nativa a estas pruebas.

El recorrido Mailpit pasó inicialmente 28 comprobaciones y luego 29 al añadir la verificación explícita de que la contraseña no aparece en el correo ni el código en el panel. En esa corrida final también pasaron las 48 unitarias/DOM, cuatro de setup, tipos/lint/build y las 21 del modo corto. Los mensajes experimentales de Node no se ocultaron y no requirieron cambiar el proyecto Expo.

## Límites y siguientes pasos

- DEV existente no modificado, SQL007 sin aplicar y sin perfil de invitaciones habilitado por esta tarea. Los endpoints pueden no estar disponibles en el Backend principal actualmente levantado.
- Nuevas ramas AdminWeb y móvil siguen sin commit/push hasta aprobación específica. Bootstrap PR1 y Backend PR4/5 previos siguen abiertos; no se integran automáticamente.
- Falta aceptar manualmente UX/accesibilidad del panel y el recorrido AdminWeb → captura local → Expo Go. No se atribuye Android/iOS a pruebas de Edge ni a exportar bundles.
- La 1.4 sigue abierta por sus casos nativos restantes; este incremento no cierra integralmente RF-01/RF-02 ni habilita producción.
- Antes de producción: TLS/alojamiento, custodia/rotación, correo real, retención, CSP/MFA y medidas web correspondientes requieren diseño/revisión aparte. No se promete protección frente a compromiso del backend o scripts ejecutándose en el origen.

## Key Learnings:

1. `202` es registro duradero para entrega, no envío o lectura confirmados.
2. Memoria evita persistir tokens, pero recargar no equivale a revocación remota.
3. Invalidar una sesión por error debe conservar el anuncio accesible del error sin conservar datos privados.
