# #209 · Semana de respaldos y seguimientos de desarrollo

[Seguro] **Ensayo en curso.** La [aceptación de desarrollo](https://github.com/AlexxSome/asisteam/issues/209) sigue pendiente de Alex. Se autorizó una semana de respaldos, la retransmisión de alertas de prueba en el chat, la activación de Dependabot y la asignación de seguimientos externos y legales. La revisión visual permanece en [#100](https://github.com/AlexxSome/asisteam/issues/100) y [#170](https://github.com/AlexxSome/asisteam/issues/170). Producción sigue **NO-GO**.

[Seguro] El 27-12-2026 se usó la instalación sintética nueva `dev209-local-persistent` del Mac con el [mismo producto del 14 de diciembre](../2026-12-14/artifacts.json), `develop@f7ad1027ad5caba7ed8e00511cf040b8d05e66b8`. Codex ejecutó las verificaciones técnicas. Alex coordina y decide el cierre. La [bitácora del 14](../2026-12-14/README.md) documenta los resultados anteriores. Los [seis jobs de Actions](https://github.com/AlexxSome/asisteam/actions/runs/49297664496) de la revisión previa `caa72c17d0cb02e1744b1073f0e5f57c7a223154` pasaron. La nueva ejecución remota se verifica por separado en [#244](https://github.com/AlexxSome/asisteam/pull/244).

## Decisiones y responsables por paso

[Seguro] GitHub confirmó los tres subissues de #209 en estado abierto y asignados a Alex (`@AlexxSome`). La transferencia conserva los pendientes y su justificación. Una prueba técnica aprobada no supone aceptación del resultado por Alex.

| Paso | Resultado o evidencia en desarrollo | Siguiente decisión |
|---|---|---|
| 1. Artefacto | [Producto](../2026-12-14/artifacts.json), [guiones de esta entrega](scripts.json) y verificación local inferior | Alex revisa el SHA y la regresión final. |
| 2. PostgreSQL | PASS de [roles y cinco migraciones](../2026-12-13/verification.json) y [PITR manual](../2026-12-14/pitr.json) | Aceptar capacidad de PG 17.9 local. Protección externa en [#246](https://github.com/AlexxSome/asisteam/issues/246). |
| 3. Datos y S3 | PASS de [R1, V1–V6 y privacidad](../2026-12-13/access.json) y [objetos restaurados](restore.json) | Cifrado y retención externa de objetos pendientes en [#246](https://github.com/AlexxSome/asisteam/issues/246). |
| 4. Auth y proveedores | PASS de [Auth y límites](../2026-12-14/controls.json) con transportes externos pendientes | [#245](https://github.com/AlexxSome/asisteam/issues/245) requiere cuentas autorizadas, redirects y recibos reales de Google, Apple, Resend y Mercado Pago sandbox. |
| 5. Worker | PASS de [recuperación del Worker](../2026-12-13/worker-recovery.json) y un único efecto diario el 27 | [#245](https://github.com/AlexxSome/asisteam/issues/245) requiere opt-in, cliente de prueba y recibos push. |
| 6. Carga | PASS de [192 solicitudes en el Mac](../2026-12-13/load.json), cero errores y p95 máximo de 424,78 ms frente a 500 ms | Alex acepta la medición en desarrollo. |
| 7. Alertas | PASS del [ciclo de alertas y resolución](observability.json), retransmisión manual en el chat autorizado | Acuse de Alex pendiente. Canal operativo persistente, umbrales y guardia en [#246](https://github.com/AlexxSome/asisteam/issues/246). |
| 8. Recuperación | PASS de [restauración inicial](restore.json), [semana en curso](week-start.json), [cadencia de octubre FAIL](../2026-12-13/window-audit.json) | Auditar al término y restaurar la última copia disponible. La custodia externa y los límites de WAL y S3 permanecen en [#246](https://github.com/AlexxSome/asisteam/issues/246). |
| 9. Ventana | El supervisor de respaldos retomó el mismo plazo tras reiniciarlo. No hubo traslado ni cambio de autoridad de escritura | Presentar a Alex resultados finales, brechas y pendientes para su GO/NO-GO de desarrollo. |
| 10. Producto y legal | [Checklist](../README.md#checklist-legal-de-desarrollo), controles parciales y alertas de Dependabot habilitadas | Revisión competente, soporte y C-19 en [#247](https://github.com/AlexxSome/asisteam/issues/247). Revisión visual y de accesibilidad en [#100](https://github.com/AlexxSome/asisteam/issues/100) y [#170](https://github.com/AlexxSome/asisteam/issues/170). Alex debe revisar el resultado del producto. |

## Ventana de siete días

[Seguro] La ventana comenzó el **27-12-2026 a las 07:50:39,519** y termina el **03-01-2027 a las 07:50:39,519** en America/Santiago. Son 604.800 segundos. El [estado inicial](week-start.json) identifica el plazo UTC y la primera copia autenticada a las 07:51:10,229. El plan estimó 1.218.583.440 bytes para 720 archivos del tamaño anterior y encontró 25.295.376.384 bytes disponibles al crearse. Las capturas requieren mantener una reserva de 2 GiB más el tamaño máximo del archivo. No se purgan copias históricas.

[Seguro] El [supervisor de la sesión del propietario](../../../../deploy/development/README.md#semana-autorizada-del-27-de-diciembre-de-2026) conserva el instante final y el diario en el Mac. Cada intento normal se inicia a los 840 segundos del snapshot precedente, para disponer de un minuto de margen respecto al objetivo de 900 segundos. La captura registra el marcador de asistencia dentro de la transacción y solo cuenta como verificada tras escribir, sincronizar y volver a autenticar el archivo. El Mac suspendido o Docker detenido pueden producir brechas. Los errores quedan registrados y se reintentan dentro de la misma ventana. El ensayo local sigue dependiendo de este Mac y no aporta custodia fuera del disco.

[Seguro] Tras la primera captura se reinició el agente de respaldos de esta prueba y se confirmó el mismo identificador, fecha final y una única copia sin duplicación. La [restauración de prueba](restore.json) terminó en **4,54 s** con dump lógico, ledger de cinco migraciones, último marcador de asistencia, tres objetos y dos avatares leídos por la aplicación. Se rechazó el archivo alterado. Se usaron recursos Docker efímeros y se conservó el origen. La suspensión larga se ensayó con reloj simulado. No se forzó una suspensión física del Mac.

[Seguro] La segunda copia se autenticó a las **08:05:10,229** de Santiago. El campo `firstInterval` del [registro de arranque](week-start.json) añade esa comprobación posterior al estado inicial. El primer intervalo fue de **840,000 s** entre verificaciones, con una antigüedad máxima de **840,305 s** desde el comienzo del primer snapshot. Ambos archivos tenían modo 600 y ninguna captura eliminó respaldos.

[Seguro] En una [simulación aislada](simulation.json) fuera del destino, el auditor autenticó 720 archivos cifrados de prueba, rechazó una brecha de 1.680 segundos al quitar una entrada y detectó la modificación de un archivo. Reiniciar con el diario ya cerrado conservó el mismo contenido y no volvió a capturar datos.

[Seguro] Al cierre, [auditar, restaurar y retirar el agente](../../../../deploy/development/README.md#cierre-técnico-de-la-semana). El informe final debe incluir cantidad autenticada, intervalos y antigüedad máxima, fallos, cierres tardíos, resultado de restauración y diferencias observadas. La primera captura y las 720 posiciones simuladas no acreditan la semana completa. El RPO sostenido sigue **PENDIENTE**.

## Alertas del 27 de diciembre

[Seguro] El [registro de la prueba](observability.json) corresponde a una API temporal con configuración sintética. Se detectó un atraso real de la tarea diaria a las 07:46:43,853. El Worker lo resolvió a las 07:46:43,904 con un intento y un efecto. A esa misma hora la sonda contra una base deliberadamente inexistente produjo HTTP 503 y activó el aviso de disponibilidad. El retorno a la configuración correcta produjo 200 a las 07:46:43,915 y cerró el aviso. Las colas quedaron vacías y el logger omitió los datos sensibles ensayados. Los avisos se retransmitieron al chat. La recepción humana queda pendiente de acuse. No se cambió ningún receptor remoto.

## Dependabot y C-19

[Seguro] La API de GitHub respondió 204 al habilitar las alertas de Dependabot y 204 al consultar su estado. Una segunda consulta a las 07:54 de Santiago confirmó el estado habilitado. La rama predeterminada sigue siendo `main`, cuyo único archivo es `README.md`. El inventario SBOM de GitHub registró un elemento y cero paquetes npm. La consulta de alertas críticas abiertas arrojó cero resultados. Con ese inventario no se puede concluir que `develop` esté cubierta ni libre de dependencias críticas. [#247](https://github.com/AlexxSome/asisteam/issues/247) conserva la acción pendiente. No se modificaron la rama predeterminada, los permisos ni la política de actualizaciones automáticas.

## Verificación local del PR

[Seguro] [Informe de los jobs locales](ci.json). La configuración `.github/workflows/ci.yml` se aplica a todos los PR sin matriz. `extended.yml` corre por horario o despacho manual. Se ejecutaron los comandos del workflow en macOS arm64 con Node 24.16.0 y pnpm 10.33.2 en un clon local de `caa72c17d0cb02e1744b1073f0e5f57c7a223154` con los tres guiones nuevos o modificados para esta revisión. [Sus hashes](scripts.json) se cotejaron con los de la rama y los dos guiones que usa el supervisor se compararon también con sus copias instaladas. La documentación y los reportes se finalizaron después de la verificación de código. GitHub usa Ubuntu 24.04 y transporta los reportes entre jobs. Para la reproducción local se compartió la carpeta de reportes.

[Seguro] Pasaron `corepack enable`, `corepack prepare pnpm@10.33.2 --activate`, `pnpm install --frozen-lockfile` y `pnpm --filter @asisteam/web exec playwright install --with-deps chromium`. Docker usó configuración temporal sin credenciales de registro. Todas las filas siguientes terminaron con salida 0. Los fallos inyectados figuran por separado en el informe.

| Job | Comando y resultado |
|---|---|
| checks | `pnpm ci:checks` PASS. Lint, contratos, tipos, build, infraestructura, 154 pruebas de core, 503 web y suites de API, Worker y SDK. |
| backend | `pnpm ci:backend` PASS. 40 suites SQL, 1.646 aserciones, 50 guardas, nueve casos de métrica, 84 integraciones y restauración/PITR en fixture. |
| backend, probe | `node scripts/ci/probe.mjs` PASS. Detectó los cuatro fallos esperados. |
| staging | `pnpm ci:staging` PASS. Ensayo Docker aislado, restauración de API y web y limpieza de recursos propios. |
| extended | `pnpm ci:extended` PASS. 68 casos Nest/axe, 42 de paridad y uno de transporte, sin omisiones. |
| qualification | `node scripts/ci/qualification.mjs` y `pnpm ci:qualification` PASS técnico. La aceptación sigue NO-GO. |
| required | PASS al reproducir la conjunción de los cinco resultados del workflow con el probe dentro del backend. |
| Complementarias | `node --test deploy/development/alerts.test.mjs deploy/development/window.test.mjs` PASS. Nueve pruebas, incluidas interrupción, reinicio, plazo absoluto y brechas. |
