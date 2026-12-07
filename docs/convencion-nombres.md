# Convención de nombres de la web OPERATIVA

Es la misma que la de la web ADMIN (`viggo_web-ADMINISTRATIVO/docs/convencion-nombres.md`), que a su vez sigue la de la API.

## Idioma

- **En inglés:** archivos, carpetas, componentes, hooks, funciones, variables, tipos y constantes.
- **En español:** lo que es contrato con la API (rutas como `/api/proyectos` y campos como `proyectoId`, `nombre`, `estado`), los textos que ve el usuario, los comentarios y la documentación.
- `Pension` y `PensionPass` se conservan: ya son inglés válido.

| Español | Inglés |
|---|---|
| Usuario | User |
| Proyecto | Project |
| Modulo / Submodulo | Module / Submodule |
| Boleto | Ticket |
| Estacionamiento | Parking |

## Carpetas

`kebab-case`, sin mayúsculas ni `_`: `cash-payments/`, `device-heartbeat/`, `create-project-modal/`.

## Archivos por capa

| Capa | Forma | Ejemplos |
|---|---|---|
| `domain/`, `application/` e `infrastructure/datasources/` | `kebab-case.<tipo>.ts` | `module.entity.ts`, `role.rules.ts`, `create-module.dto.ts`, `get-modules.usecase.ts`, `pensions.datasource.ts`, `pensions.mapper.ts`, `monthly-flush.datasource.ts`, `module.repository.impl.ts` |
| Componentes y páginas | `PascalCase.tsx` | `CashHistoryPage.tsx`, `CreateProjectModal.tsx` |
| Hooks | `useAlgo.ts` | `useModules.ts`, `useCashPaymentsFlow.ts` |
| Utilidades, flujos y presenters de `presentation/` | `camelCase.ts` | `cashPaymentsFormatters.ts`, `configFlow.ts`, `operationalStatePresenter.ts` |
| Pruebas | junto al archivo, `.test.ts` | `occupancyFormat.test.ts`, `pensions.mapper.test.ts` |
| Estilos | mismo nombre que su componente | `SettingsPage.css` |
| `presentation/di/` | nombre del dominio | `pensions.ts`, `cash-payments.ts` |

Sufijos de `domain` e `infrastructure`: `.entity.ts`, `.dto.ts`, `.rules.ts`, `.mapper.ts`, `.repository.ts`, `.repository.impl.ts`, `.datasource.ts`, `.datasource.impl.ts` y `.usecase.ts`. `infrastructure/http/` guarda las piezas del cliente HTTP (`axios.instance.ts`, `handle-api-error.ts`).

## Cómo mover o renombrar

Actualizando todos los imports en el mismo commit; el build y `npm run typecheck` fallan si queda uno roto. No se renombran rutas, campos del contrato ni textos al usuario.
