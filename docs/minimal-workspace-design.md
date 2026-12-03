# AdminWeb: espacio minimalista

## Aprobación y alcance

El propietario aprobó «sí aplica para todo el adminweb» después de la propuesta de login limpio, barra lateral compacta, empresas como vista principal, formularios contextuales y diagnóstico secundario. Aplica a las pantallas existentes de DERCAS§20/§22, no a nuevos módulos ni acceso comercial global.

## Composición

- Login con logo oficial sin modificar, mensaje corto y formulario etiquetado; sin navegación privada antes de autenticar.
- Escritorio con sidebar de Empresas/Nueva empresa, cuenta y cierre de sesión. En anchos de hasta800px pasa a encabezado y navegación horizontal.
- Empresas en tabla semántica con nombre, estado textual y consulta, conservando la paginación backend. No se inventan totales o métricas.
- Registro solo al solicitar Nueva empresa; al guardar correctamente abre la ficha, sin repetir la escritura. Cancelar navegación sin guardar no persiste borradores.
- Ficha por secciones: Información general, Editar empresa, Sucursales y Acceso inicial solo cuando la empresa está pendiente. Cambiar de sección no escribe; Sucursales consulta el listado.
- Sucursales: listado y formulario contextual para alta/edición; cancelar no escribe. RUC empresarial inmutable, sin borrado ni traslado.
- Acceso inicial y reenvío visualmente separados, conservando confirmaciones, destinatarios y límites del backend. No se muestran contraseñas ni se activa manualmente.
- Diagnóstico de conexión plegado en un elemento details/summary; solo consulta health por pulsación. No implica readiness de PostgreSQL/Redis.

## Identidad y seguridad

Se reutilizan React/Vite, Tailwind y los componentes shadcn/ui incorporados, sin dependencias nuevas. CSS reutiliza tokens corporativos; sin nuevas paletas ni modificación del logo. Diseño con bordes sutiles, espacio, tipografía Geist existente y verde reservado a identidad/selección/acciones. Foco visible, etiquetas, botones de mínimo44px, texto adaptable y tabla con desplazamiento horizontal local.

Se conserva PlatformSession y su API sin modificaciones: tokens solo en memoria, revalidación de permisos/rol, borrado al suspender contexto, protección ante resultado incierto, sin replay de escrituras. La navegación principal/secciones se bloquea durante operaciones pendientes. Los mensajes de error y confirmación no se ocultan por simplificar la interfaz.

## Comprobación

Typecheck, lint,72pruebas Vitest/5archivos, build Vite y diffcheck correctos. Pruebas API simulada cubren login/logout, permisos, registro, detalle, edición, confirmación de suspensión, alta de sucursal, acceso inicial y nuevos casos de navegación/contexto/formularios y bloqueo de operación incierta. No se enviaron correos reales ni se modificó DEV/SQL/backend.

La entrega inicial no ejecutó navegador automatizado: la comprobación buscóplaywright/@playwright/test, omitiendo elplaywright-core que ya existía. Esta limitación queda corregida por la evidencia posterior siguiente. La aceptación del propietario en su navegador sigue pendiente. Sin commit/push/despliegue.

## Referencia verde posterior

El propietario adjuntó una imagen de sidebar verde oscuro, encabezado con ruta, tarjetas resumen, tabla y formulario derecho y pidió aplicarla a todoAdminWeb. Se conserva el logo oficial (no se copia la marca de la imagen), la paleta y los componentes existentes; lucide-react yplaywright-core ya estaban instalados, sin instalar dependencias.

- Sidebar verde oscuro con iconos, identidad de plataforma y cierre de sesión; selección esmeralda. No se añaden enlaces a módulos inexistentes.
- Encabezado Administración/Empresas, iconos y marca; no hay campana ni notificaciones ficticias.
- Cuatro tarjetas de empresas cargadas/activas/pendientes/suspendidas. Sin cargar muestran—; con cursor indican resumen parcial. No presentan totales globales, usuarios o crecimiento inventado.
- Tabla con icono genérico empresarial, nombre comercial/razón social, RUC, estado textual+icono, fecha real de registro y acción de consulta. Los iconos no son logos empresariales ni categorías inferidas. Fecha según zona horaria del navegador.
- Búsqueda local por nombre/razón social/RUC y filtro de estado, ambos rotulados como páginas cargadas; no sustituyen ni simulan una búsqueda global. Se conservaCargar más delbackend yactualización sin escrituras.
- Registro/ficha en panel lateral complementario no modal: recibe foco, cerrar/cancelar devuelve el foco al disparador; tabla sigue disponible. Bajo1250px se coloca antes de la tabla. Sin nuevos diálogos modales ni fondos que finjan bloquear la página. Cierre y navegación se bloquean mientras hay operación pendiente.
- Registro conserva los6campos aprobados, no añade planes/categorías/logo/WhatsApp/IA por la imagen. Edición/sucursales/acceso inicial mantienen reglas y confirmaciones.
- Login coherente con sidebar verde, logo intacto y formulario claro. Sin cambios backend/SQL/API/sesión/permisos ni persistencia de tokens.

### Evidencia de navegador

`npm run smoke:browser` ahora usa Edge instalado medianteplaywright-core, con todas las llamadasAPI interceptadas y datos sintéticos. Ejecutado correctamente a390/768/1280/1680px: login,healthéxito/error explícito,listado,filtro,panel/foco/cancelación,edición,sucursales,acceso inicial,logout yalmacenamientos vacíos; sin erroresJS/React ni desbordamiento horizontal de la página. La respuesta503dehealth es un fallo simulado esperado, filtrado solo por suURL/status; no se ocultan warningsReact.

El smoke detectó un desbordamiento a390px: eltexto accesible absoluto de la tabla necesitaba un contenedor posicionado. `company-table-wrap` usa position:relative, mantiene la tabla desplazable localmente y evita que el contenido absoluto ensanche eldocumento. No se ocultó el problema con overflow global.

Capturas sintéticas en`%LOCALAPPDATA%/Temp/opencode/wc-adminweb-green-reference-20261203`, login/empresas/registro/edición/acceso porancho. Se inspeccionaron visualmente capturas1680px yregistro390px. No son datos reales ni validación física enAndroid/iOS, tampoco sustituyen aceptación del propietario o auditoría completa de accesibilidad. Sin correos, accesos ni escrituras reales enDEV.

Comprobaciones finales de esta referencia:79pruebasVitest/6archivos,typecheck,lint sin avisos,buildVite ydiffcheck correctos. Los7casos nuevos cubren contadores no globales/estados/filtros, foco ybloqueo delpanel, filtrado sin solicitudes ycancelación sin escritura. Sincommit/push/despliegue.

## Ajuste aprobado: logo transparente y registro desplazable

El propietario pidió«el logo mejoralo que no tenga el fondo blanco»yqueelregistro se pueda desplazar. Se genera`src/assets/whatscommerce-logo-transparent.png`mediante`node scripts/prepare-transparent-logo.mjs`: Edge/canvas elimina únicamente píxeles casi blancos del fondo conectados al exterior. Se mantienen elcanvas1536x1024, proporciones,RGBoriginales, blancos interiores del diseño yelarchivo original sin cambios. No se recorta, recolorea ni separan elementos. No requiere dependencia nueva ni red. Para conservar legibilidad del texto oscuro se coloca laimagen transparente en elárea clara delencabezado ydel login; la sidebar conserva identidad textual sin caja blanca.

WorkspacePanel tiene altura máxima según viewport, título/cierre fuera delscroll ycontenido conoverflow-y:auto, contención vertical yregión etiquetada enfocabledesdeteclado. Elpanel registro/ficha se desplaza independientemente de la página cuando sucontenido superaelalto; enventanasaltas sincontenidoexcedente no se fuerza una barra innecesaria. No hay clippingglobal ni campos ocultos sin posibilidad de alcanzarlos.

SmokeEdge390/768/1280/1680px pasado, conaltura700px alabrirregistro: comprueba overflowlocal,ruedadesplazaelpanel sin cambiar scrollYdelapágina ybotónderegistro accesiblealfinal. Se mantiene foco/cancelación ypruebasanteriores.79Vitest/tipos/lint/build/diffcheck correctos. Capturas en`%LOCALAPPDATA%/Temp/opencode/wc-adminweb-transparent-scroll-20261203`; inspeccionadoslogin1680 yregistrodesplazado1680. SinAPIreal/escriturasDEV/GitHub.

## Corrección del buscador

Ante el reporte«lo de buscar no funciona»se comprobó que elcampo solo filtraba datos ya cargados, sin consultar si todavía no había lista. Se incorpora formulario conEnter ybotónBuscar empresas: solicita la primera página si aún no está cargada, conservando eltexto. Después filtra laspáginas cargadas sin solicitudesporpulsación. La comparación ignora mayúsculas/tildes/espacios repetidos ypermite términos combinados en nombre comercial/razón social/RUC. Estado sigue siendo un filtro adicional. No busca automáticamente en todas laspáginas ni se añadió endpointglobal; elalcance yCargar más permanecen explícitos.

86pruebasVitest/7archivos,tipos/lint/build/diffcheck correctos; Edge390/768/1280/1680pxcorrecto, incluyendo primera carga porEnter con consulta sin tildes ybúsqueda posterior porRUC. TodaslasAPI delsmoke simuladas; no se atribuye observación directa delcaso original en elnavegador delusuario. Sinbackend/SQL/datosDEV/publicación.
