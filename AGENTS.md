# AdminWeb — WhatsCommerce EC

Decisión posterior vigente DERCAS§22: plataforma prepara/reenvía acceso inicial para empresa pendiente indicando el correo proporcionado por el cliente. Recibo sin contraseña; la activación ocurre únicamente al completar el cambio en móvil. Esta aprobación sustituye el pendiente histórico de alta/activación, sin reintroducir invitaciones ni SQL007. No enviar correos reales como prueba ni activar empresas manualmente.

Gestión empresarial ampliada aprobada enDERCAS§20: edición de campos autorizados sinRUC, sucursales y suspensión/reactivación medianteAPIexistente, además de login/listado/consulta/registro. SoloPLATFORM_ADMINvigente. Sin borrado/traslado de sucursales, otrosroles/acceso comercial global, alta de administrador ni activación inicial sustituta. Mantener sesión solo enmemoria, no replay de escrituras, y confirmación explícita de cambios de estado.

Alcance vigente tras retiro aprobado de invitaciones (DERCAS§19): login de plataforma, listado/consulta y registro pendiente de empresas, sin emisión/reenvío, recibos o contratos de invitaciones. Se preservan datos y no se crea un alta/activación sustituta. Sesión exclusivamente en memoria; recargar exige login, sin localStorage/sessionStorage/cookies para tokens. No incluye acceso comercial global, otros CRUD, SQL007 en DEV, correo real, nuevas publicaciones ni despliegue. La limitación de bootstrap de abajo es histórica.

- Este checkout corresponde a `bryanAlex29/WhatsCommerceEC_Adminweb`.
- En el espacio de trabajo coordinado, leer también `../AGENTS.md` y `../docs/DERCAS.md` (fuente vigente). El Word de `../Contexto/WhatsCommerce-EC-Documentacion-Dercas.docx` se conserva como antecedente. Si el clon está aislado, pedir acceso a esas fuentes; no inventar requisitos.
- Stack: React, TypeScript estricto, Vite, Tailwind CSS y componentes shadcn/ui incorporados al código.
- Usar la paleta y el logo oficiales. No instalar Prime ni introducir datos simulados como operaciones reales.
- Este bootstrap solo entrega una pantalla técnica y cliente de salud; no aprueba roles, administración de empresas ni acceso global a datos.
- Ejecutar typecheck, lint, test y build al modificar la base. No publicar sin aprobación ni integrar PR automáticamente.
