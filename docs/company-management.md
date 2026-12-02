# Gestión empresarial exclusiva de plataforma

Incremento autorizado por el propietario (DERCAS§20), rama local `feature/gestion-empresas-plataforma`. Conserva el WIP anterior y el retiro de invitaciones; sin publicación automática ni cambios enbackend/SQL/datosDEV.

Solo un `PLATFORM_ADMIN` verificado opera login, registro/listado/consulta, PATCH de empresa (cinco campos permitidos, RUCinmutable), suspensión/reactivación y GET/POST/PATCH de sucursales bajo la empresa seleccionada. Las rutas/DTO/roles ya estaban aprobados e implementados en el backend. No hay otro contexto empresarial enbody, administración de permisos, borrado de registros, traslado de sucursales ni acceso comercial global.

- Formulariosshadcn/Button/Input reutilizados con tokens corporativos; sin otra biblioteca. RUC no se puede editar; PATCH solo lleva campos cambiados, sinstatus/roles/IDs. Datos de respuesta se validan antes de publicar y nunca se aceptan IDs/empresa de otra operación.
- Suspender/levantar suspensión pideconfirmación explicando conservación de datos. POST no lleva body y no se reproduce automáticamente. `reactivate` devuelve el estado autorizado por servidor; `PENDING_ACTIVATION` no se transforma localmente enACTIVE ni sustituye el alta inicial pendiente.
- Sucursales se listan con cursor20, validando empresa en cada fila y rechazo de duplicados. Alta/edición permite contactosnull explícitos y mantiene nombre/dirección obligatorios. El panel no traslada una sucursal a otra empresa. Después de guardar invalida la lista y pide consultarla de nuevo.
- Token y datos privados permanecen solo enmemoria. Fondo/logout/cambio de empresa limpia sucursales y descarta respuestas tardías. Escritura incierta bloquea nuevos envíos hasta consulta/revisión; no hay refresh/replay automático ante401de escritura. Validación local no reemplaza autorización backend.

No se habilitan invitaciones. Registro sigue dejandoempresa pendiente sin crearresponsable/contraseña/pertenencia. Esas decisiones requieren aprobación separada. El cambio de visibilidad móvil no otorga derechos al teléfono.

El runner opcional `test:platform:isolated` usa datos sintéticos, PostgreSQL17/Redis7 nuevos y Edge con API Nest/Prisma reales;32checks verifican ediciónsinRUC, sucursales/contactsnull, suspensión/reactivaciónpending con confirmación desde navegador, ausencia de invitaciones y1280/390sin desbordamiento. Sinperfiles privados, correos oDEV. Los testsunitarios/DOM usan transporte simulado. No equivale a una auditoría exhaustiva de accesibilidad o pruebasAndroid/iOS.
