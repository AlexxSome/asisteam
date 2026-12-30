# #209 · Ensayo de desarrollo del 13 de diciembre de 2026

[Seguro] La aceptación operacional sigue **pendiente de Alex** en [#209](https://github.com/AlexxSome/asisteam/issues/209). El principal hallazgo de continuidad es un **FAIL de cadencia** en la ventana de octubre. Se autenticaron las 29 copias, pero hubo 15 intervalos por encima de 900 s. La nueva programación se probó con reloj simulado y requiere una nueva ventana. Producción sigue **NO-GO**.

[Seguro] El ensayo usó la instalación sintética nueva `dev209-local-persistent` del Mac, el producto de `develop@f7ad1027ad5caba7ed8e00511cf040b8d05e66b8` (merge de [#243](https://github.com/AlexxSome/asisteam/pull/243)) y los guiones de operador de esta entrega. El [manifiesto](artifacts.json) identifica el build y los guiones por separado. Para cada directorio `dist`, `manifestSha256` es el SHA-256 de `JSON.stringify(manifestFiles(directory))` del generador web. El identificador del artefacto web coincide con el [recorrido en Chromium](browser.json). No cambian producto, rutas, migraciones ni workflows.

## Bitácora de desarrollo

[Seguro] Las filas de esta tabla corresponden al 13-12-2026 en America/Santiago, al SHA y al destino indicados arriba, salvo la ventana identificada explícitamente. Codex ejecutó las verificaciones técnicas. Alex coordina y decide la aceptación de cada paso. Un PASS se limita a la prueba indicada.

| Paso | Prueba | Resultado | Evidencia y acción siguiente |
|---|---|---|---|
| 1 | Artefacto, runtime y regresión | PENDIENTE de aceptación | [Hashes](artifacts.json), Node 24.16.0 y pnpm 10.33.2. La tabla de CI distingue la regresión del ensayo de destino. Alex debe registrar la aceptación del artefacto. |
| 2 | PostgreSQL 17.9, cinco migraciones y permisos | PASS técnico | [Verificación](verification.json). Conexión positiva y DDL rechazado con SQLSTATE 42501 en los cinco roles runtime. El migrador está separado. Límite de 100 conexiones, pools de API y Worker de dos, acceso local por loopback. Falta aceptar la capacidad y la protección del host. |
| 3 | Alta de menor, R1, V1–V6, historial, COACH y objeto privado | PASS técnico | [Acceso](access.json) y [marcadores](smoke.json). Faltan cifrado y retención aceptados del almacenamiento. No se trasladaron datos de otro origen. |
| 4 | Auth nativo, recuperación, invitación y conversión MANAGED | PASS local | [Auth](smoke.json), [sesión web](browser.json) y [pruebas de identidad](access.json). Cuenta MANAGED sin login, activación dirigida con el mismo perfil y asistencia, invitación expirada 410 y estado EXPIRED, recuperación de un uso, invalidación de sesión, login anterior rechazado y límite 429. |
| 4 | Proveedores externos | PENDIENTE | El correo y la consulta de contraseñas filtradas se simularon en memoria. Faltan las credenciales, los redirects y los recibos de la matriz inferior. |
| 5 | Reinicio del Worker e idempotencia | PASS local | [Recuperación](worker-recovery.json). Dos intentos, una ejecución, token de reserva nuevo y confirmación antigua rechazada. Recepción externa pendiente. |
| 6 | Reportes y estadísticas | PASS técnico | [Carga](load.json). 500 ATHLETE, 5.000 asistencias, período de temporada, concurrencia 1 y 4, SQL y HTTP, 192 solicitudes en ocho celdas. Cero errores y p95 máximo 424,78 ms frente a 500 ms. Alex debe aceptar la medición local. |
| 7 | Indicador de atraso y revisión de logs | PASS local | El [indicador](worker-recovery.json) pasó de atrasado a normal. El [logger](access.json) no incluyó las credenciales, tokens, correos, fechas ni la referencia de avatar de prueba comprobados. |
| 7 | Alerta operativa recibida y resuelta | PENDIENTE | Alex debe designar paneles, umbrales y canal, recibir la alerta de prueba y confirmar su resolución. |
| 8 | Restauración lógica aislada y reconciliación | PASS técnico | [Copia cifrada](backup.json) y [restauración](restore.json). Se recuperaron el marcador de asistencia, el ledger, los tres objetos y ambos avatares en 2,72 s frente al RTO de 3.600 s. |
| 8 | Cadencia de la ventana del 16-10-2026 | FAIL | [Auditoría](window-audit.json). Máximo 900,087 s. Falta una nueva medición autorizada, copia fuera del equipo, custodia y validación de PITR en destino. |
| 9 | Ventana y autoridad | PENDIENTE | Instalación nueva, sin traslado. Se verificaron los servicios entre las 20:27 y las 20:45 del 13 de diciembre. La disponibilidad de octubre terminó y no se renovó. Alex conserva la decisión GO/NO-GO de desarrollo. |
| 10 | Producto, accesibilidad, soporte y legal | PENDIENTE | El [recorrido web](browser.json) fue automatizado. Alex conserva el [guion humano y C-01…C-20](../README.md#guion-de-aceptación-humana) con los avances técnicos de esta página. |

## Datos y privacidad

[Seguro] El inventario final incluye 12 clubes, 533 perfiles, 5.044 asistencias, cuatro vínculos y cuatro consentimientos de menores. Quedó una solicitud PENDING y se comprobaron cero ATHLETE menores ACTIVE sin vínculo y consentimiento vigentes. La carga usa su club original. Cada ejecución de `verify-access` añadió una pareja aislada de clubes. Se conservaron cinco ensayos, incluidos tres parciales. El primero intentó consultar un grupo desde una membresía pendiente y recibió 404. Dos intentos posteriores ejercitaron el rechazo a la corrección directa de fecha de un deportista activo. El último ensayo usa la aprobación ADMIN de la API. Los perfiles y las credenciales locales permanecen fuera de Git.

[Seguro] La activación del menor devolvió 422 sin vínculo y después 422 sin consentimiento. El menor permaneció fuera del roster y del reporte hasta el consentimiento y la aprobación ADMIN. Con los dos permisos de estadísticas inicialmente apagados se probaron las cuatro combinaciones, las proyecciones sin campos privados y los historiales del deportista y del apoderado. El ejemplo de diez registros dio 77,8 % y la membresía sin convocatorias devolvió null. COACH corrigió estados sin leer ni alterar la nota ADMIN, no pudo editar notas ni desmarcar y quedó trazabilidad de autor y fecha.

[Seguro] Se corrigió la fecha del perfil de prueba por solicitud del deportista y revisión ADMIN para cumplir 18 años en la fecha chilena del ensayo. El apoderado perdió la lectura del historial con 404, se conservó el consentimiento y el deportista mantuvo su porcentaje. La transición programada por reloj controlado se cubre por separado en las pruebas SQL. El avatar privado se leyó con la cuenta propietaria, devolvió 404 para el otro club y 403 al acceder a S3 anónimamente.

## Autoridades, proveedores e incidentes

[Seguro] `local.mjs serve` arranca una API Nest, un gateway web y un Worker bajo bloqueo exclusivo. `verify-access` usa ese bloqueo con su propia API temporal y la misma base. `verify-worker` lo usa sin otro ejecutor. Se detuvieron los supervisores al finalizar y se conservaron los contenedores y volúmenes de PostgreSQL y S3. Los datos de este ensayo son sintéticos. No se cambió ningún receptor ni se inició un traslado.

| Operación | Evidencia disponible | Dependencia de Alex |
|---|---|---|
| Mayoría de edad | Worker con sondeo cada segundo, ejecución diaria desde 00:30 en Santiago. Tras interrumpir el proceso que tomó la reserva, otro Worker recuperó la tarea en 60,153 s. | Confirmar supervisión y alerta. El ledger diario se conservó. |
| Reintentos de correo | Entrega sintética separada en transacción revertida, con payload estable, espera, recuperación y rechazo de confirmación duplicada. | Verificar Resend en buzón autorizado, con recibo sanitizado. |
| Push de anuncios | El mismo Worker tramita entregas y recibos con reservas. El CI usa transportes sintéticos. | Cliente compatible, opt-in y recibo real. FCM/APNs quedan fuera de alcance. |
| Google y Apple | Contratos simulados en CI. | Credenciales, redirects y prueba de vinculación en el entorno autorizado. |
| Mercado Pago | Firma, reintentos e idempotencia en entorno sintético. | Inventariar receptores y probar doble recepción con un efecto en sandbox. |
| Monitoreo | El Worker detectó un atraso efectivo de la tarea diaria. Se comprobó su resolución y ausencia de backlog después del reinicio. | Documentar panel, receptor, canal y confirmación humana. |

[Seguro] Ante un incidente, registrar hora local, SHA, grupo mediante referencia privada, alcance y contadores mínimos. Revisar readiness, fallos HTTP, conexiones, antigüedad de cola y reservas. Aislar el ensayo ante exposición o riesgo de duplicar escritores, preservar evidencia privada y escalar a Alex. Reintentar solo después de comprobar la autoridad y el estado del ledger. Antes de la primera escritura, abortar conservando la única autoridad. Tras escrituras, reconciliar el delta y recuperar hacia adelante en un destino aislado. La comunicación a usuarios y los canales de notificación requieren decisión del responsable. El [runbook](../../../../deploy/development/README.md) contiene los comandos de reproducción.

## Continuidad

[Seguro] La ventana autorizada del 16 de octubre comenzó a las 00:30:22,925 y terminó a las 07:30 en Santiago. La auditoría cotejó cada entrada con su archivo, cifrado autenticado AES-256-GCM, hash del dump y bytes de los objetos. De 29 copias, 28 se completaron en la ventana y una se registró 230 ms después del corte. El proceso terminó 353 ms después del corte. Los tiempos de creación de archivos miden la cadencia observada. Los puntos de snapshot de octubre carecen de marcadores que permitan acreditar un RPO sostenido de 15 minutos. No se infiere pérdida de datos de esa desviación.

[Seguro] El temporizador anterior calculaba el siguiente plazo a partir del despertar real y podía iniciar otra captura al despertarse apenas antes del final. Se anclaron los plazos al comienzo, con un margen técnico de un segundo. Cuatro pruebas con reloj simulado verifican retrasos, suspensión, corte, huecos y entradas inválidas. No se reprogramó la ventana. La operación normal de retención se ejecuta al generar backups periódicos. El nuevo ensayo no elimina copias antiguas, por lo que existen archivos de octubre de más de 30 días. La retención sostenida queda pendiente de revisión.

[Seguro] La copia de diciembre se hizo sin escritores de la aplicación. Se verificó el número de registros y el último identificador de asistencia mediante hash, el dump completo, las cinco migraciones, los tres objetos y las referencias de avatar. La captura anterior conservaba los bytes pero omitía los metadatos SHA-256 exigidos por `AvatarStorage`. Esta entrega los conserva y prueba la lectura con el servicio de la aplicación. Se rechazó una alteración del cifrado. `archive_mode=off` impide acreditar PITR del destino. El ensayo sintético de CI con WAL habilitado permanece separado. Quedan pendientes la copia fuera del disco, el acceso autorizado a la clave, una ventana sostenida y la consistencia entre DB y S3 bajo escritura concurrente.

## Seguimiento de la revisión humana

[Seguro] La [checklist de los veinte criterios](../README.md#checklist-legal-de-desarrollo) se mantiene pendiente de revisión competente. La evidencia técnica de C-02 a C-08, C-10, C-11, C-17, C-18 y C-20 se amplía con [acceso](access.json), [web](browser.json) y [Worker](worker-recovery.json). En C-11 se verificó el límite de login. C-14 cuenta con [restauración](restore.json) y una brecha de cadencia documentada. C-15 conserva pendiente la asignación de canal y responsable. C-01, C-09, C-12, C-13, C-16 y C-19 mantienen las dependencias anteriores. Siguen pendientes la revisión humana con lector de pantalla, zoom y toma de asistencia a una mano, los recorridos por rol y la decisión explícita de Alex.

## Correspondencia con GitHub Actions

[Seguro] `.github/workflows/ci.yml` se aplica a todos los PR sin matriz. Se reprodujo en macOS arm64 con Node 24.16.0, `corepack enable`, `corepack prepare pnpm@10.33.2 --activate`, `pnpm install --frozen-lockfile` y `pnpm --filter @asisteam/web exec playwright install --with-deps chromium`. GitHub usa Ubuntu 24.04. Para la transferencia de artefactos entre jobs se combinaron los JSON sanitizados locales. El workflow adicional `extended.yml` solo se dispara por horario o manualmente. El resultado local se distingue del estado de Actions.

[Seguro] Se conservaron el [primer fallo de Docker](backend-docker-failure.json) y el [fallo de detección](probe-workspace-failure.json) por el [directorio local heredado](retirement-workspace-failure.json). Se reinició el motor de Docker Desktop que figuraba detenido. La compilación de imágenes públicas se repitió con configuración temporal sin credenciales. El reinicio hizo reaparecer en el workspace un directorio no versionado del proveedor anterior. Se conservaron esos servicios y archivos. Se repitieron los jobs en checkouts temporales limpios con el mismo producto y los guiones de esta entrega. Se verificó la igualdad de los hashes de los ocho guiones. Los Dockerfiles no copian los guiones de desarrollo. No se modificaron las comprobaciones.

| Job o prueba | Ejecución local y resultado | Evidencia |
|---|---|---|
| checks | `pnpm ci:checks` PASS, salida 0. Lint, contratos, tipos, build, retirada, 154 core y 503 web, Worker, API y SDK | [checks](checks.json) |
| backend | `pnpm ci:backend` PASS, salida 0. 40 suites con 1.646 aserciones SQL, 50 guardas, nueve casos canónicos, 84 integraciones, restauración y PITR en fixture | [backend](backend.json), [DB](database.json) |
| backend, detección | `node scripts/ci/probe.mjs` PASS, salida 0 tras detectar los cuatro fallos esperados | [probe](controlled-failure.json) |
| staging | `pnpm ci:staging` PASS, salida 0. Despliegue local sintético, rollback de API y web, limpieza de recursos propios | [staging](staging.json) |
| extended | `pnpm ci:extended` PASS, salida 0. 68 casos Nest y axe, 42 de paridad y uno de transporte, sin omisiones | [extended](extended.json) |
| qualification | `node scripts/ci/qualification.mjs` y `pnpm ci:qualification` PASS técnico, salida 0. El reporte mantiene la aceptación NO-GO | [qualification](qualification.json) |
| required | Conjunción de los cinco resultados previos según el workflow, incluido el probe de backend. PASS, salida 0 | [required](required.json) |
| Ventana | `node --test deploy/development/window.test.mjs` PASS, cuatro pruebas, salida 0. `audit-window` autenticó los archivos y detectó FAIL de cadencia | [Auditoría](window-audit.json) |

[Seguro] Los fallos inyectados de portabilidad, despliegue local y probe aparecen marcados como esperados por sus respectivos runners. El p95 máximo sintético de qualification fue 80,25 ms. La medición de desarrollo de 424,78 ms corresponde a otro destino. La documentación y los JSON se finalizaron tras las pruebas sin modificar los scripts validados.
