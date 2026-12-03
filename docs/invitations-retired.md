# Retiro de invitaciones en AdminWeb

Autorizado por el propietario: retirar invitaciones y conservar datos. Rama local `refactor/retirar-invitaciones`; se conserva el WIP de plataforma existente, modificando únicamente las partes relacionadas con invitaciones. No se publica ni se despliega en esta tarea.

Se retiran controles de primera emisión/reenvío, correo del invitado, recibo visual, `PlatformSession.invite`, estado `receipt`, DTO/validador de recibos y mensajes/estadosHTTP exclusivos de esas escrituras. Se mantienen login solo de plataforma, tokens solo en memoria, paginación/listado/detalle, registro pendiente, bloqueo de escrituras inciertas, permisos y descartado de respuestas tardías. No se borra ninguna empresa/usuario ni se modifica el backend desde el panel.

La empresa registrada sigue `PENDING_ACTIVATION`, sin usuario/sucursal/vínculo nuevo ni activación. Se informa que falta definir el nuevo procedimiento del administrador/activación; no se añade un botón o permiso alternativo por inferencia. Recuperación de contraseña no depende de estas invitaciones.

El runner opcional `test:platform:isolated` ya no importa el módulo de invitaciones, no ejecuta007, no inicia worker/Mailpit ni acepta el flag antiguo. Usa SQL000–006y008solo en unPG17 nuevo y Redis7 nuevo. Verifica23checks con clienteTS y Edge/Nest/Prisma reales, incluyendo ausencia de invitaciones, registro pendiente, ninguna identidad/pertenencia nueva,0empresas activadas, sesión solo en memoria y1280/390sin desbordamiento. No lee perfiles ni cambiaDEV. Sin correo ni ejecución nativa móvil.

Tipos/lint/build y48pruebasVitest/DOM correctos. Se conservan los documentos antiguos como historial marcado, no requisitos vigentes. Fuente funcional: DERCAS§19; nueva alta y activación pendientes de decisión. Cambios locales sin commits/push; los PR de tareas anteriores no se modifican.
