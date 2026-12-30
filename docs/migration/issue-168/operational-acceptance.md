# MIG-24: aceptación operacional y handoff — 10-10-2026

[Seguro] Seguimiento del 27-12-2026 en [dev209-local-persistent](../issue-209/2026-12-27/README.md) sobre `f7ad1027ad5caba7ed8e00511cf040b8d05e66b8`. #168 y #144 se cerraron administrativamente. [#209](https://github.com/AlexxSome/asisteam/issues/209) conserva la aceptación de **desarrollo** pendiente de Alex (`@AlexxSome`). El [registro anterior](../issue-209/README.md) conserva la preparación y C-01…C-20. El stack web vigente es React/Vite/Router según doc06 y WEB-10. Producción permanece **NO-GO**.

[Seguro] El retiro del repositorio no acredita el corte real. #166 y #167 figuran CLOSED por sus PR de ensayo; sus comentarios mantienen pendientes la aceptación externa y el NO-GO. [#166](https://github.com/AlexxSome/asisteam/issues/166) registra ensayo/runbook; [#167](https://github.com/AlexxSome/asisteam/issues/167) exige carga acordada, contratos de proveedores y validaciones humanas. Ningún responsable, ventana ni presupuesto RPO/RTO se infiere de ese cierre administrativo.

## Matriz de gates heredados y seguimiento de desarrollo

| Gate | Evidencia técnica disponible | Input externo y criterio de aceptación | Responsable/estado |
|---|---|---|---|
| Artefacto y regresión | CI checks/backend/staging y QA nativos; inventario sin SDK/CLI; 40 suites/1646 SQL, 50 guards y 80 casos/628 aserciones | SHA final aprobado y artefactos inmutables del mismo SHA | Alex en desarrollo; regresión y aceptación separadas en #209 |
| Destino PostgreSQL | Roles mínimos, catálogo/tipos, RLS y migración en bases desechables | URL privada/TLS, región/residencia aprobada, versión 17, pools/conexiones/capacidad y permisos comprobados en destino real | Alex en desarrollo; destino local preparado, aceptación pendiente |
| Datos y objetos privados | [R1, V1–V6 y avatar privado en destino](../issue-209/2026-12-13/access.json) | Aceptar cifrado y retención en la instalación nueva sintética | Alex, pendiente |
| Identidad y proveedores | Auth nativo y contratos externos en fixtures con identidad e historial preservados | Login y vinculación Google y Apple, correo Resend y doble recepción de Mercado Pago en sandbox | Alex, [#245](https://github.com/AlexxSome/asisteam/issues/245) |
| Worker y notificaciones | [Recuperación en 60,153 s, dos intentos y un efecto](../issue-209/2026-12-13/worker-recovery.json). Reintento de correo transaccional simulado | Verificar entrega y recibos de push y correo reales | Alex, [#245](https://github.com/AlexxSome/asisteam/issues/245) |
| Carga acordada | Ensayo sintético de 500 ATHLETE, 5000 registros y 192 solicitudes/8 celdas, p95 ≤500 ms | Volumen, concurrencia, períodos, dataset sintético aprobado y umbrales acordados para el entorno real; informe reproducible de ese entorno | Alex en desarrollo; carga adoptada/medida PASS, aceptación pendiente |
| Observabilidad | [Prueba del 27-12](../issue-209/2026-12-27/observability.json), 200 → 503 → 200 y una tarea diaria resuelta | Retransmisión manual al chat autorizado. Falta acuse y canal operativo persistente | Alex, [#246](https://github.com/AlexxSome/asisteam/issues/246) |
| Continuidad | [Primera copia restaurada en 4,54 s](../issue-209/2026-12-27/restore.json), [PITR manual en 2,74 s](../issue-209/2026-12-14/pitr.json) y [cadencia histórica FAIL](../issue-209/2026-12-13/window-audit.json) | RPO 15 min y RTO 60 min adoptados. Auditar la semana y mantener custodia separada, copia externa, WAL y S3 en seguimiento | Alex, [#246](https://github.com/AlexxSome/asisteam/issues/246) |
| Ventana y autoridad | [Semana iniciada el 27-12 a las 07:50:39,519 de Santiago](../issue-209/2026-12-27/week-start.json). Instalación sintética sin traslado | Cierre técnico el 03-01-2027 a la misma hora. Presentar resultados, brechas y pendientes para GO/NO-GO humano | Alex coordina desarrollo, decisión pendiente |
| Producto y legal | Roles, menores, V1–V6, métricas y axe automatizados. Dependabot habilitado sin acreditar cobertura de develop | Revisión humana y visual en #100 y #170. Revisión competente de C-01…C-20, cobertura de dependencias y soporte | Alex, [#247](https://github.com/AlexxSome/asisteam/issues/247) |

## Secuencia de handoff

1. El coordinador completa cada celda con responsable, enlace a evidencia, fecha y aprobación. Una ausencia mantiene **NO-GO**.
2. Adjunta los informes del SHA final, manifiesto del artefacto y configuración privada validada. Los reportes públicos solo contienen counts, checks y hashes; secretos/snapshots permanecen fuera del repositorio.
3. Reproduce primero `pnpm ci:checks`, `pnpm ci:backend`, `node scripts/ci/probe.mjs`, `pnpm ci:staging`, `pnpm ci:extended` y `pnpm ci:qualification` en fixtures sintéticos. Estos comandos no son deploy ni corte externo.
4. El operador prepara una copia del procedimiento de congelación/transferencia de `packages/db/scripts/cutover.mjs` para el destino autorizado. Debe enumerar todos los writers, parar procesos y receptores externos según contrato, revocar CONNECT, terminar sesiones y comprobar **cero writers** antes del snapshot. Los helpers rechazan writers abiertos, catálogo/ledger/checksums divergentes y restauración sobre historia existente.
5. El GO humano autoriza la ventana y el procedimiento externo exactos. Antes de la primera escritura el abort vuelve al único origen autorizado; después de nuevas escrituras la recuperación usa el delta y un destino nuevo, nunca retrocede datos ni reabre dos autoridades.
6. Registra reconciliación, proveedores/reintentos, observabilidad, RPO/RTO medidos y aceptación de producto en #209. #168 se cerró por entrega técnica y transferencia explícita; completar la aceptación de desarrollo exige esa evidencia y decisión de Alex, y no autoriza producción.

[Seguro] No se ejecutó deploy/corte real, apagado de receptores, borrado de recursos/datos ni merge automático. La aceptación externa no obliga a conservar tooling Supabase en el repositorio.
