# Desarrollo local persistente · #209

[Seguro] Destino elegido por Alex: instalación local aislada y persistente en este Mac. Este tooling crea exclusivamente `asisteam-dev209-postgres` y `asisteam-dev209-storage`, con volúmenes homónimos terminados en `-data` y etiqueta `asisteam.development.issue=209`. PostgreSQL17 usa5449 y S3 compatible9049; API3049 y web3149. Todos los bindings son `127.0.0.1`. Si un nombre ya pertenece a otro recurso, se rechaza su uso.

```sh
pnpm install --frozen-lockfile
pnpm build
node deploy/development/local.mjs up
node deploy/development/local.mjs verify
node deploy/development/local.mjs serve
```

[Seguro] Abrir `http://127.0.0.1:3149`; no intercambiar127.0.0.1 y localhost en callbacks/origen. `serve` es un supervisor en primer plano que inicia API, Worker y servidor web como procesos separados con configuración propia y sin heredar secretos de proveedores del shell. Solo un supervisor puede ejecutarse a la vez. Ctrl+C detiene esos tres procesos; conserva PostgreSQL, S3 y todos los datos. Después `node deploy/development/local.mjs stop` detiene solo los dos contenedores propios sin eliminar volúmenes. `up` vuelve a iniciarlos, conserva secretos y aplica el migrador con verificación de checksums. No hay comando de reset ni borrado de volúmenes.

[Seguro] Los secretos aleatorios separados por rol y los logs permanecen en `.qa/issue-209/` (Git lo ignora), directorio700 y archivos600. No publicar esa carpeta ni usar `docker inspect`/`docker logs` crudos como evidencia. Si se pierden los secretos con volúmenes existentes, el script rechaza regenerarlos y no altera datos. Guardar copia privada de los secretos para recuperar la instalación. Los procesos usan el build local actual: detener `serve` antes de reconstruir/cambiar de rama y registrar de nuevo SHA/hashes antes del siguiente ensayo.

[Seguro] El provisionado usa `packages/db/bootstrap.sql` y el migrador canónico; runtime API/Auth/Worker/invitaciones/billing tiene roles separados sin ownership ni BYPASSRLS. No instala fixtures QA que limpian datos del usuario ni modifica las fixtures efímeras de CI. `verify` comprueba versión17, ledger/checksums, permisos positivos de conexión y rechazo de DDL por rol y bucket sin acceso anónimo. Eso complementa la suite RLS/menores/métrica; no acredita los recorridos del destino ni proveedores.

[Seguro] La instalación nace vacía y conserva los datos que se creen localmente. `verify-flows.mjs` prepara dos cuentas adultas/clubes sintéticos cuando faltan, guarda credenciales en `accounts.json` privado y comprueba Auth/V6 y marcadores DB/S3 sin borrarlos. Esos consentimientos son fixtures, no aceptación humana. `load.mjs` conserva además500 adultos gestionados y5.000 asistencias para repetir el escenario adoptado. Usar solo cuentas y datos sintéticos. Google/Apple/Resend/Mercado Pago/push no tienen credenciales configuradas. Las funciones que requieren proveedores quedan pendientes; no se simulan como recepción externa. S3 compatible usa el servidor sintético documentado para desarrollo; TLS/cifrado/retención del host, alertas, RPO sostenido y recuperación completa deben medirse y aceptarse según [bitácora209](../../docs/migration/issue-209/README.md). Apagar/suspender el Mac suspende estos servicios y cualquier RPO de backup local necesita una política explícita. Producción **NO-GO**.

## Carga y continuidad adoptadas para este Mac

[Seguro] Alex adoptó500 ATHLETE/5.000 registros, concurrencia1y4, p95≤500ms; RPO15min, RTO60min, backup cifrado cada15min y retención30d. Declaró disponibilidad hasta07:30 del16-10-2026 America/Santiago. La [bitácora](../../docs/migration/issue-209/README.md) distingue estos objetivos de su cumplimiento sostenido.

```sh
# Con serve activo: prepara cuentas/clubes sintéticos con credenciales aleatorias privadas.
node deploy/development/verify-flows.mjs
node deploy/development/load.mjs
# No elimina el dataset: conserva500 adultos MANAGED y5000 asistencias sintéticas.
node deploy/development/backup.mjs backup
# El nombre lo devuelve backup; solo admite archivos propios del directorio privado:
node deploy/development/backup.mjs restore-check dev209-<timestamp>-<uuid>.aesgcm
# Auditoría de la ventana histórica ya terminada, sin iniciar el scheduler:
node deploy/development/backup.mjs audit-window
```

[Seguro] El scheduler de esta ejecución se dejó en un proceso local separado con log privado `.qa/issue-209/backup-scheduler.log`, bloqueo de instancia y fecha de parada explícita; no iniciar otro mientras exista el bloqueo. Cada intento comienza a intervalos de15min mientras el Mac y Docker están activos. Al07:30 deja de generar backups; la aplicación puede seguir activa. Suspensión, apagado, reinicio de Docker o muerte del proceso pueden interrumpir la cadencia. El JSON `.qa/issue-209/backup-schedule.json` registra ventana y objetivos; los archivos cifrados contienen fecha y checksums autenticados. La cronología debe revisarse para aceptar el RPO; no se promete después de la ventana.

[Seguro] Los dumps lógicos y objetos solo se descifran en memoria. AES-256-GCM usa clave aleatoria256bits en `.qa/issue-209/backup.key`, modo600, fuera de Git; se debe conservar una copia privada separada para recuperar ante pérdida del Mac. La retención elimina exclusivamente archivos del patrón dev209, autenticados con esa clave/identidad y fecha de más de30d dentro de `backups/`; preserva los demás archivos. No se borran datos ni objetos del destino. Un bloqueo dejado por un proceso muerto exige comprobar que ya no existe antes de retirarlo manualmente; no hay recuperación automática que borre bloqueos de otro operador.

[Seguro] La captura usa un snapshot PostgreSQL exportado, `pg_dump` canónico y comprobación de inventario/ETags S3 antes/después; rechaza cambios de objetos durante la copia. No demuestra atomicidad DB/S3 ante escrituras concurrentes que comiencen antes del inventario. El ensayo realizado usó únicamente datos sintéticos estables. La restauración crea exclusivamente PostgreSQL y S3 nuevos mediante los helpers de ensayo existentes, compara el dump lógico completo y cada objeto y destruye solo esos recursos temporales. Nunca sobrescribe dev209. No configura WAL/PITR del destino persistente, copia externa ni continuidad ante pérdida del disco; esos criterios siguen pendientes. Los resultados de fixtures PITR de CI se registran aparte.

[Seguro] La ventana del 16 de octubre terminó. El scheduler está detenido. Una futura ventana requiere fecha y autorización propias. Ejecutar `schedule-until <ISO>` en primer plano solo dentro de esa ventana y guardar su salida JSON en un log privado nuevo. Archivar juntos el log y el JSON del horario anteriores antes de sustituirlos. Ctrl+C deja terminar la copia en curso y libera el bloqueo. El cierre del supervisor de la aplicación es independiente.

## Repetición de las pruebas del 13 de diciembre

[Seguro] Usar el mismo destino sintético y el build actual. Tras `up` y `verify`, dejar `serve` detenido. Los dos ensayos siguientes comparten el bloqueo del supervisor. Los archivos privados nunca se adjuntan a GitHub.

```sh
node --test deploy/development/window.test.mjs
node deploy/development/verify-worker.mjs
node deploy/development/verify-access.mjs
node deploy/development/backup.mjs rehearse
```

- [Seguro] `verify-worker` requiere una tarea diaria realmente atrasada (desde las 00:35 en Santiago), sin otro ejecutor, reserva pendiente, correo pendiente ni pupilos que deban pasar a mayoría de edad. Verifica el caso sintético de edad y reintento en una transacción revertida. Interrumpe solo su propio proceso tras reservar la tarea del día y espera el vencimiento real de un minuto antes de reclamarla con el Worker. La ejecución diaria normal queda registrada una vez. Si ya se completó, esperar otra fecha autorizada y conservar el registro actual. Nunca resetear el reloj ni el historial para repetirla.
- [Seguro] `verify-access` levanta exclusivamente Nest en loopback con los roles del destino. Intercepta en memoria el correo y la consulta de contraseñas filtradas. Cada ejecución crea dos clubes y perfiles sintéticos con claves aleatorias en `.qa/issue-209/roles-<uuid>.json`, incluso si el proceso se interrumpe. El primer club usa capacidad legacy de prueba y un COACH sembrado. El menor se incorpora por código y su fecha se corrige al cumplir 18 mediante revisión ADMIN. Se conserva la historia, también de intentos parciales. No usar estas cuentas para enviar correos ni como evidencia de aceptación humana.
- [Seguro] `rehearse` exige la imagen local `asisteam-storage-fixture:161` que construye `ci:backend`. Con los escritores detenidos, captura la cantidad y el identificador más reciente de asistencia mediante hash, genera una copia cifrada independiente sin aplicar expiración y la restaura en recursos efímeros. Compara el dump, el ledger y el marcador, preserva metadatos S3 y lee los avatares con `AvatarStorage`. Una referencia sin objeto o un checksum inválido bloquean el ensayo.
- [Seguro] `audit-window` verifica el archivo de horario, el log JSON de la ventana y cada copia autenticada. `status` describe la integridad de la auditoría. Revisar siempre `cadence`, los huecos de inicio y cierre y `sustainedRpo`. El valor histórico de `cadence` es **FAIL**. La programación corregida fija los plazos al inicio y reserva 1 s dentro del objetivo de 900 s para absorber variaciones. Comprueba el reloj al despertar y evita acumular ejecuciones perdidas. Ese margen técnico no garantiza el RPO si el equipo duerme o el respaldo tarda más.

[Seguro] Para los recorridos web y la carga, iniciar `serve` después de estos ensayos. Durante el diagnóstico, comprobar `/ready`, los eventos `worker_backlog` y `worker_tick`, el atraso, los reintentos y las conexiones por rol. Ante un atraso, comprobar primero la autoridad única y las reservas, recuperar el servicio y verificar un único efecto y resolución del indicador. Registrar hora, SHA, recuentos y estado del aviso a Alex sin adjuntar logs crudos. [Resultados y límites del ensayo](../../docs/migration/issue-209/2026-12-13/README.md).

## Recuperación y alertas del 14 de diciembre

[Seguro] La [bitácora del 14 de diciembre](../../docs/migration/issue-209/2026-12-14/README.md) conserva resultados y límites. Estas pruebas requieren `dev209-local-persistent` con marcadores de `verify-flows`, build verificado, PostgreSQL y almacenamiento local en ejecución. Detener primero `serve`, confirmar que no haya otros escritores ni tareas de respaldo y usar únicamente datos sintéticos.

```sh
node --test deploy/development/alerts.test.mjs deploy/development/window.test.mjs
node deploy/development/verify-pitr.mjs
node deploy/development/verify-observability.mjs
node deploy/development/backup.mjs rehearse
```

- [Seguro] `verify-pitr` exige PostgreSQL 17 en modo primario, `wal_level=replica`, `archive_mode=off`, clúster exclusivo y sin sesiones cliente adicionales, réplicas, slots ni tablespaces propios. Comprueba el bloqueo del supervisor y la igualdad del binario del servidor. Crea un contenedor temporal sin red ni puertos, con directorios en memoria, y verifica la copia física con `pg_verifybackup`. En el origen inicia una sesión sintética, marca un punto de recuperación, revoca la sesión, marca otro y cierra un segmento WAL. Si ambas escrituras no caben en un único segmento, el ensayo se detiene.
- [Seguro] La copia aislada se pausa en recuperación y solo lectura en cada punto. Compara recuentos, checksums de migraciones y el cambio de sesiones creadas y revocadas. La única autoridad sigue siendo el origen. El script retira su contenedor temporal sin promover la copia. Si falla, verificar el estado de la sesión de prueba y el bloqueo antes de reintentar. No borrar WAL del origen ni publicar bytes de la copia. La captura manual de un segmento no configura archivado continuo, recuperación de S3 ni custodia externa.
- [Seguro] `verify-observability` verifica el estado de los jobs y las conexiones. Si la transición diaria ya está atrasada, ejecuta un único tick con el Worker del proyecto y comprueba el ledger. Exige ausencia de otro ejecutor, reservas incompletas, pupilos pendientes de mayoría y entregas pendientes. Si también se quiere ensayar el reinicio del Worker en la misma fecha, ejecutar primero `verify-worker`.
- [Seguro] La sonda inicia una instancia temporal de Nest en loopback. Verifica `/ready`, repite con una base inexistente solo en esa instancia y vuelve a la configuración correcta. Ante un 503 revisar el acceso a la base y las conexiones antes de reiniciar el proceso afectado. La consola informa `ALERT` y `RESOLVED`. Las tres muestras agregadas quedan en `.qa/issue-209/observability.json`. Alertas técnicas de ensayo ante readiness distinto de 200, una sonda 5xx, tarea atrasada, bloqueada, fallida o con reintentos, cola de más de 600 s o conexiones desde el 80 %. Alex debe definir el canal operativo y dar acuse del aviso y la recuperación. La prueba no conecta Sentry ni mantiene un monitor después de salir.

## Nueva observación de respaldo

[Seguro] Ejecutar solo tras acordar una ventana nueva de 60 minutos con Alex. Mantener el Mac activo y Docker disponible. `observe-hour` comienza al invocarlo, registra el inicio y fin UTC, conserva el horario y el log históricos y comparte el bloqueo del scheduler. No aplicar en paralelo el comando `backup`, que sí ejecuta la expiración de archivos propios.

```sh
node deploy/development/backup.mjs observe-hour
# Repetir solo la auditoría con el identificador observado, sin programar otro ensayo.
node deploy/development/backup.mjs audit-window observation-<marca-de-tiempo>
# Verificar el archivo más reciente del registro privado en recursos temporales.
node deploy/development/backup.mjs restore-check dev209-<timestamp>-<uuid>.aesgcm
```

[Seguro] La observación conserva todas las copias antiguas y escribe un diario separado `.qa/issue-209/observation-<marca-de-tiempo>.jsonl`. Cada archivo incorpora una cota temporal previa al snapshot y el marcador de asistencia dentro de la misma transacción. Tras escribir y sincronizar la copia cifrada, vuelve a leerla y autenticarla antes de registrar `verifiedAt`. La auditoría final compara archivos y diario y calcula el primer retardo y la mayor antigüedad desde la primera copia verificada. Una interrupción, integridad inválida, hueco excesivo o antigüedad superior al objetivo impide el éxito de la observación. El reloj del host y el diario privado siguen siendo dependencias del ensayo. Se conserva `sustainedRpo=PENDING` para evitar extrapolar el resultado a otras horas o a una pérdida del equipo.

## Semana autorizada del 27 de diciembre de 2026

[Seguro] La prueba de respaldos de `dev209-local-persistent` quedó fijada del **27-12-2026 a las 07:50:39,519 al 03-01-2027 a las 07:50:39,519** en America/Santiago. El [registro inicial](../../docs/migration/issue-209/2026-12-27/README.md) contiene evidencia de arranque, reinicio y restauración. Esta sección usa el identificador del ensayo. Los nombres de las copias, archivos cifrados, clave, logs privados y rutas personales permanecen fuera de Git.

[Seguro] El agente de usuario `launchd` ejecuta `week-run` con Node 24.16.0 desde su ubicación instalada y una copia de los guiones, módulos de Node, artefactos y herramientas de restauración en `.qa/dev209-week-20261227`. Esa copia comparte únicamente el directorio privado del destino a través del enlace `.qa/issue-209` bajo su raíz. Se puede cambiar de rama conservando las carpetas ignoradas. No limpiar `.qa`, desinstalar esa versión de Node, mover el repositorio ni reinicializar Docker durante la prueba.

[Seguro] El plan creado por `week-plan` conserva la fecha de inicio, el final absoluto siete días después, una estimación de 720 archivos y la reserva mínima de 2 GiB. `week-run` espera 840 segundos desde el último snapshot antes de iniciar el siguiente, con 60 segundos de margen frente al objetivo de 900. Las capturas son de solo lectura de PostgreSQL y S3. Se verifican los archivos cifrados tras sincronizarlos y se conserva el marcador de asistencia. No se ejecuta la purga. No iniciar `backup`, otro scheduler ni otra ventana durante esta semana.

[Seguro] Ante suspensión no se ejecutan respaldos hasta recuperar el Mac y Docker. El supervisor comprueba el reloj en intervalos de hasta 15 segundos durante la espera y hace una sola captura vencida al reanudar. Cada fallo queda en el diario y vuelve a intentarse tras un minuto, dentro del plazo. Al reiniciar el proceso o la sesión del Mac, solo recupera bloqueos de esta misma observación con PID comprobado como terminado. Una interrupción no amplía la ventana ni borra brechas. Al cumplirse el plazo deja de iniciar copias y audita los archivos. La configuración de `launchd` limita los reinicios tras error al período autorizado.

### Consulta y respuesta ante incidencias

[Seguro] Desde la raíz del repositorio, consultar el estado sin mostrar el diario. La primera asignación usa la versión instalada de Node del Mac de desarrollo.

```sh
NODE="$HOME/.local/share/fnm/node-versions/v24.16.0/installation/bin/node"
R=.qa/dev209-week-20261227
W=observation-1798368639519
LABEL=cl.asisteam.dev209.backup-week-1798368639519
"$NODE" "$R/deploy/development/backup.mjs" week-status "$W"
```

[Seguro] `active=null` significa que el lector no tiene permiso para consultar el PID. En ese caso revisar las fechas, `verified`, `latestAuthenticated`, `ageMs`, `failed`, `gapsAbove900s`, `maxAgeMs`, `cadence` y `finished`. Para confirmar el estado del agente desde la sesión del propietario, usar `launchctl print "gui/$(id -u)/$LABEL"` sin publicar su salida cruda. Ante fallo, dato no autenticado, antigüedad superior a 900.000 ms, reserva de espacio en riesgo o inactividad inesperada, informar a Alex por el chat con hora y contadores. Verificar Docker, espacio disponible, sesión y bloqueos. No borrar bloqueos de un proceso activo.

[Seguro] Si el agente no está cargado y la ventana sigue abierta, comprobar primero que no haya otro ejecutor y que el plist de la sesión coincida con la copia instalada. Cargar únicamente el mismo agente mediante `launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/$LABEL.plist"`. Verificar el mismo identificador de prueba y la misma hora de término. No repetir `week-plan` para intentar corregir una brecha.

### Cierre técnico de la semana

[Seguro] Después del término, conservar las variables de la sección anterior y confirmar `finished=true`. La auditoría de integridad relee cada archivo, mientras que la consulta de estado solo autentica el más reciente. Registrar por separado la cadencia entre archivos, la antigüedad de cada snapshot hasta la verificación del siguiente y el hueco final. La restauración necesita Docker local y la imagen de almacenamiento `asisteam-storage-fixture:161` utilizada por el CI. La restauración sigue siendo útil aunque la auditoría indique FAIL de cadencia.

```sh
"$NODE" "$R/deploy/development/backup.mjs" audit-window "$W"
"$NODE" "$R/deploy/development/backup.mjs" week-restore "$W"
"$NODE" "$R/deploy/development/backup.mjs" week-status "$W"
```

[Seguro] El resumen de auditoría queda en `.qa/issue-209/observation-1798368639519-audit.json`. `week-restore` elige la última copia verificada dentro de la ventana y registra la restauración aislada en `.qa/issue-209/restore.json`. Revisar el dump, el ledger, el marcador, los objetos, los avatares y el tiempo medido. Si falta el cierre del diario, revisar si el proceso está activo. El mismo `week-run` con el identificador original, una vez vencido y sin otro ejecutor, puede finalizar la auditoría sin capturas nuevas.

[Seguro] Una vez finalizada la ventana, retirar solo el agente de esta prueba. Este bloque verifica el cierre, rechaza cambios en el plist y conserva el archivo retirado en el directorio privado. La eliminación del registro de macOS no afecta a los volúmenes, archivos de respaldo ni al resto de la aplicación.

```sh
(
  set -e
  "$NODE" "$R/deploy/development/backup.mjs" week-status "$W" |
    "$NODE" -e "let s='';process.stdin.on('data',v=>s+=v).on('end',()=>{const p=JSON.parse(s); if(!p.finished || p.active || Date.now()<Date.parse(p.until)) process.exit(1)})"
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  cmp "$PLIST" "$R/$LABEL.plist"
  test ! -e "$R/$LABEL.retired.plist"
  if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
    launchctl bootout "gui/$(id -u)/$LABEL"
  fi
  mv -n "$PLIST" "$R/$LABEL.retired.plist"
  test ! -e "$PLIST"
)
```

[Seguro] Entregar a Alex el informe y los enlaces a pendientes para su decisión explícita sobre desarrollo. El término de la ventana no aprueba #209 ni autoriza producción.
