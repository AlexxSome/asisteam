# #209 · Continuidad, alertas y aceptación de desarrollo del 14 de diciembre

[Seguro] **Falta la decisión de Alex** para [#209](https://github.com/AlexxSome/asisteam/issues/209). El destino sintético `dev209-local-persistent` permite recuperación manual a dos puntos de PostgreSQL. Se comprobó una alerta local y se preservó el **FAIL histórico de cadencia**. Producción sigue **NO-GO**.

[Seguro] Las pruebas de destino corresponden al 14-12-2026 en America/Santiago. Codex ejecutó las verificaciones técnicas, Alex coordina y acepta desarrollo. Los [hashes locales](artifacts.json) de web, API y Worker coinciden con los [del 13-12](../2026-12-13/artifacts.json), producto de `develop@f7ad1027ad5caba7ed8e00511cf040b8d05e66b8`. La rama partió para esta continuación de `7269ac16459369dded9226d05350d9eaa59a6f93`, con [seis checks remotos aprobados](https://github.com/AlexxSome/asisteam/actions/runs/49181214893). Ese resultado corresponde a la entrega anterior. Se identifican por separado los guiones operativos de esta entrega y el CI local.

## Decisiones de cierre

[Seguro] Cada fila delimita el PASS técnico y el siguiente paso de Alex. La [bitácora anterior](../2026-12-13/README.md) conserva el detalle del día 13. Una transferencia exige un issue vinculado, motivo, responsable y aceptación expresa. La consulta de issues abiertos del 14-12 solo encontró #209 y tres épicas de UX/UI y móvil. No se registraron transferencias ni N/A.

| Paso | Evidencia técnica | Pendiente y motivo |
|---|---|---|
| 1. Artefacto | PASS de identidad del build en el Mac. [Manifiesto](artifacts.json) y tabla de CI inferior | Alex registra el SHA de producto aceptado y la regresión de la entrega final. |
| 2. PostgreSQL | PASS técnico de [roles, permisos y ledger](../2026-12-13/verification.json) con PG 17.9, 100 conexiones y loopback | Aceptar capacidad y protección de este destino de desarrollo. |
| 3. Datos y S3 | PASS técnico en [R1, V1–V6 y avatar privado](../2026-12-13/access.json), [recuentos](controls.json) y [restauración](restore.json) | Confirmar cifrado y retención de los volúmenes y objetos. FileVault figura activo en el Mac. No se comprobó cifrado propio del bucket. Instalación nueva sin traslado. |
| 4. Identidad | PASS de [Auth local](../2026-12-13/access.json), recuperación y [límites](controls.json) | PENDIENTE de redirects y login/vinculación Google y Apple, correo recibido vía Resend y doble recepción con un efecto en Mercado Pago sandbox. Se requieren cuentas autorizadas y recibos sanitizados. |
| 5. Worker | PASS de [reinicio y reintento](../2026-12-13/worker-recovery.json) y [un efecto diario](observability.json) | PENDIENTE de cliente con opt-in y recibos push reales. Mantener FCM/APNs fuera del alcance. |
| 6. Carga | PASS técnico del [escenario adoptado](../2026-12-13/load.json), 500 ATHLETE, 5.000 asistencias, 192 solicitudes, cero errores y p95 máximo 424,78 ms | Alex acepta la medición frente al objetivo de 500 ms en el Mac. |
| 7. Alertas | PASS del [ensayo local](observability.json) y panel inferior | PENDIENTE de acordar canal operativo, umbrales, responsable, acuse de aviso y resolución por Alex. El chat solo permite acreditar una retransmisión manual. |
| 8. Continuidad | PASS de [PITR manual](pitr.json) y [restauración lógica](restore.json). [Cadencia de octubre FAIL](../2026-12-13/window-audit.json) | PENDIENTE de ventana autorizada, copia cifrada fuera del disco, custodia separada, permisos de restauración y aceptación de límites. No hay archivo WAL continuo. |
| 9. Autoridad | PASS de bloqueo del segundo supervisor y recuperación hacia adelante en copia de solo lectura | Alex define la ventana de la nueva medición y registra GO/NO-GO de desarrollo con fecha, SHA y limitaciones. No se modificaron receptores externos. |
| 10. Producto, soporte y legal | [Guion humano](../README.md#guion-de-aceptación-humana), [C-01…C-20](../README.md#checklist-legal-de-desarrollo) y verificaciones inferiores | PENDIENTE del recorrido humano por roles con teclado, lector, zoom y toma de asistencia a una mano en 375 px, revisión competente y decisión de soporte y escalamiento. |

[Seguro] Para iniciar la medición se propone **60 minutos desde el arranque autorizado**, con el Mac y Docker activos, sin purgar copias antiguas. Se requiere identificar el canal de alertas y el destino externo y custodio de la clave, o vincular las transferencias que acepte Alex. Los secretos se configuran por un medio privado autorizado. No publicar claves, credenciales, tokens, identificadores del archivo privado ni direcciones de prueba. El [runbook](../../../../deploy/development/README.md#nueva-observación-de-respaldo) distingue la ejecución de la auditoría.

## Panel de observabilidad del ensayo

[Seguro] El [registro local](observability.json) contiene tres solicitudes de readiness de Nest, métricas de PostgreSQL y estados de las colas. Cada fila es una sonda. La columna de 5xx cuenta únicamente la solicitud de esa fila. Los tiempos corresponden a Santiago.

| Hora | Readiness | 5xx | Conexiones | Cola, bloqueos, reintentos y fallos | Aviso de consola |
|---|---:|---:|---:|---|---|
| 10:20:48,859 | 200 | 0 | 2/100 | 0 | Normal |
| 10:20:48,875 | 503 | 1 | 1/100 | 0 | ALERT de readiness y HTTP |
| 10:20:48,891 | 200 | 0 | 2/100 | 0 | RESOLVED de ambos |

[Seguro] La API temporal apuntó a una base inexistente del mismo servidor local y después recuperó su configuración normal. El destino permaneció operativo. Los umbrales técnicos del ensayo son pérdida de readiness, una sonda con 5xx, atraso de tarea diaria, trabajo bloqueado, fallido o reiterado, espera superior a 600 segundos o uso desde 80 % de las conexiones. Las sondas y el logger omitieron los valores sintéticos sensibles comprobados. El panel es una captura de la ejecución. No quedan un monitor permanente ni un canal automático conectado. No hay acuse humano.

[Seguro] En el primer intento, la consola registró el atraso real del Worker a las 10:18:21,949 y su resolución a las 10:18:21,973. La prueba completa terminó en FAIL al consultar la última instancia. Se cerró cada conexión HTTP y se consumió la respuesta antes de reemplazar la instancia. La repetición pasó sin volver a ejecutar el trabajo diario. El ledger del día registró un intento y un efecto. La prueba del primer reinicio y la reserva de 60 segundos permanecen en la bitácora del 13.

[Seguro] Ante un aviso, Alex registra hora, SHA, señal e impacto, verifica disponibilidad de la base, presión de conexiones y reservas y evita iniciar un segundo Worker. Si hay exposición o duplicación de escritores, aislar la prueba y resguardar la evidencia privada. Restablecer la configuración afectada, comprobar 200, cola y ledger, registrar el acuse y la hora de resolución. Si queda un incidente sin resolver, vincular un seguimiento con motivo y responsable. La comunicación a usuarios productivos queda fuera de este ensayo.

## Recuperación y autoridad de escritura

[Seguro] Antes de escribir se verificaron cero sesiones cliente adicionales en el clúster y el rechazo del segundo supervisor. Se probó el aborto de ese arranque sin habilitar otro escritor. La API temporal del ensayo fue la única autoridad de aplicación durante las escrituras de sesión. El Worker, el scheduler y los proveedores externos no se ejecutaron durante la recuperación. No se activó un traslado ni se cambió la configuración de PostgreSQL del origen.

[Seguro] El primer intento de crear el contenedor aislado falló antes de copiar datos porque Docker ya no resolvía el identificador histórico de la imagen. Se usó la etiqueta local exacta sin descargar imágenes y se comparó el SHA-256 del binario PostgreSQL. Se verificó la copia física con `pg_verifybackup` y se copió un segmento WAL cerrado. La copia se mantuvo sin red, en memoria y en recuperación de solo lectura. Se comprobó la nueva sesión de prueba en un punto y, al avanzar, su revocación en el siguiente, 15 ms más tarde. Coincidieron 533 perfiles, 5.044 asistencias y los hashes de cinco migraciones. [PITR](pitr.json) tardó **2,74 s** desde la transferencia del WAL, **3,60 s** con la copia física y los marcadores. No se perdieron escrituras de esos dos marcadores. No se promovió la copia ni se rebobinó el origen.

[Seguro] El [respaldo lógico AES-256-GCM](backup.json) y la [restauración aislada](restore.json) cotejaron el dump normalizado, ledger, marcador de asistencia, tres objetos y lectura de dos avatares por el servicio de aplicación. Se rechazó el archivo alterado. La restauración tardó **2,41 s** frente al objetivo de 3.600 s. Los tiempos cubren recuperación de datos en este ensayo, sin acreditar el retorno completo del servicio.

[Seguro] La observación de 60 minutos está preparada y **no iniciada**. La auditoría histórica volvió a autenticar 29 copias, con 15 intervalos sobre 900 s y un máximo de 900,087 s. Se mantuvo ese FAIL. No se purgaron las copias de octubre que ya superan 30 días. La nueva medición verificará la edad del snapshot hasta que el siguiente archivo esté sincronizado y se haya releído correctamente. Se conservan pendientes el RPO sostenido de 900 s, la retención operativa, la copia externa, el archivado continuo y la consistencia transversal DB/S3 ante actividad concurrente.

## Evidencia técnica para C-01…C-20

[Seguro] Se mantiene el estado de revisión pendiente del [registro completo](../README.md#checklist-legal-de-desarrollo). Los [controles del destino](controls.json) aportan evidencia para C-02, C-03, C-10 y C-17. Los 29 consentimientos de cuenta tienen versión y fecha, las 29 credenciales usan Argon2id, las 5.044 asistencias tienen autor y fecha, y ninguna membresía activa de menor carece de consentimiento efectivo. Comprobar esas filas no acredita por sí solo todas las vías de escritura.

[Seguro] Para C-11, una sonda de recuperación sobre identidad sintética inexistente probó primero la suposición equivocada de cinco intentos. Hubo seis respuestas 200. El controlador usa el límite por IP para recuperación. Con otra identidad sintética y el mismo origen de prueba durante toda la secuencia, la undécima solicitud recibió 429 después de diez 200, sin tráfico externo. Para incorporación, diez usos del mismo código de prueba confirmado inexistente devolvieron 400 y el siguiente 429. No cambió el número de membresías y el contador de la prueba se mantuvo en diez. El límite de login figura en la [prueba anterior](../2026-12-13/access.json).

[Seguro] Para C-19, GitHub respondió expresamente que las alertas de Dependabot están deshabilitadas al consultar el listado de críticas abiertas (HTTP 403) y el estado de alertas del repositorio (HTTP 404). El primer endpoint indicó también falta del alcance `admin:repo_hook`. No fue posible verificar ausencia de críticas abiertas. No se modificaron permisos ni configuración. Corresponde decidir cómo habilitar y verificar el escaneo o vincular este pendiente.

[Seguro] C-04…C-08, C-18 y C-20 conservan la [evidencia de permisos y consentimiento](../2026-12-13/access.json). C-14 y C-15 se amplían con los ensayos anteriores. C-01, C-09, C-12, C-13 y C-16 siguen con las dependencias de la checklist original. La validación humana y la revisión legal corresponden a sus responsables.

## Correspondencia con los jobs del PR

[Seguro] `.github/workflows/ci.yml` aplica al PR sin filtros de rutas ni matriz. `extended.yml` solo corre por horario o despacho manual. El 14-12 se reprodujo la secuencia en macOS arm64 con Node 24.16.0 y pnpm 10.33.2, en un clon local de `7269ac16459369dded9226d05350d9eaa59a6f93` con los guiones nuevos y modificados. Coincidieron los doce hashes de herramientas de operador del [manifiesto](artifacts.json). Documentación e informes se completaron después sin alterar scripts. GitHub usa Ubuntu 24.04. Se compartieron localmente los reportes sanitizados de los jobs y se usó una configuración Docker temporal para imágenes públicas.

[Seguro] La preparación ejecutó `corepack enable`, `corepack prepare pnpm@10.33.2 --activate`, `pnpm install --frozen-lockfile` y `pnpm --filter @asisteam/web exec playwright install --with-deps chromium`. Todas las filas siguientes terminaron con código 0. Los fallos inyectados de portabilidad, rollback y probe conservan su marca de resultado esperado.

| Job | Comando y comprobaciones | Resultado |
|---|---|---|
| checks | `pnpm ci:checks`, lint, contratos, tipos, build, 154 casos de core, 503 web y pruebas de API, SDK y Worker | [PASS](checks.json) |
| backend | `pnpm ci:backend`, 40 suites SQL, 1.646 aserciones, 50 guardas, nueve casos de métrica, 84 integraciones y PITR sintético separado | [PASS](backend.json) |
| backend, probe | `node scripts/ci/probe.mjs`, cuatro fallos detectados | [PASS](controlled-failure.json) |
| staging | `pnpm ci:staging`, despliegue y rollback de API y web en fixtures Docker locales | [PASS](staging.json) |
| extended | `pnpm ci:extended`, 68 casos Nest/axe, 42 de paridad y uno de transporte, cero omisiones | [PASS](extended.json) |
| qualification | `node scripts/ci/qualification.mjs` y `pnpm ci:qualification`, aceptación NO-GO | [PASS técnico](qualification.json) |
| required | Misma conjunción de cinco estados del workflow, con el probe dentro del backend | [PASS](required.json) |
| Específicas de #209 | `node --test deploy/development/alerts.test.mjs deploy/development/window.test.mjs`, dos casos de alertas y cinco de cadencia, temporización y antigüedad | PASS, siete sin omisiones |
