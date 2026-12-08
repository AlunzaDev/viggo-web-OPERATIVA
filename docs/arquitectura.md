# Arquitectura de la web OPERATIVA

React 19 + Vite + TypeScript. Habla con la API local de OPERATIVO dentro del estacionamiento. Las capas son las mismas que en la web ADMIN: cambiar cómo se habla con el servidor no toca pantallas, y las reglas de negocio no dependen de React. ESLint hace cumplir las fronteras (`eslint.config.js`). Los nombres siguen [la convención de nombres](./convencion-nombres.md).

## Capas

```text
src/
  presentation/      lo que se ve
    di/                arma datasources, repositorios y casos de uso; única puerta hacia infrastructure
    pages/, components/, hooks/, context/, router/
    services/<tema>/   lógica de interfaz sin red: flujos, presenters y formularios
    utils/<tema>/      formato y utilidades de interfaz
    types/<tema>/      tipos que solo usa la interfaz
  application/       casos de uso (use-cases/) y lo que se envía al servidor (dtos/)
  domain/            el negocio, sin React ni red
    entities/          cómo es cada cosa
    repositories/, datasources/   interfaces
    mappers/           convierten datos crudos en entidades (funciones puras)
  infrastructure/    el mundo de afuera
    datasources/<dominio>/   peticiones HTTP; único lugar con axios o fetch
    repositories/      implementan las interfaces de domain
    http/              instancia de axios, lectura de colecciones y errores, salud del backend
  config/            variables de entorno y políticas (VITE_*)
```

```text
presentation  ->  application  ->  domain  <-  infrastructure
     |                                              ^
     +---------------->  di/  ----------------------+
```

## Lo que revisa ESLint

| Capa | No puede importar |
|---|---|
| `presentation` (fuera de `di/`) | `infrastructure`, `axios`, `socket.io-client`; tampoco usar `fetch` |
| `application`, `domain` | `presentation`, `infrastructure`, React |
| `infrastructure`, `config` | `presentation` |

Las pruebas (`*.test.ts(x)`) pueden importar lo que necesiten.

## Camino de una petición

1. La pantalla usa un hook o un flujo de `presentation/services`.
2. El hook importa la operación desde `presentation/di/<dominio>.ts`.
3. `di/` expone el caso de uso (auth, módulos, estacionamientos) o el datasource del dominio.
4. El datasource, en `infrastructure/datasources/<dominio>/`, hace la petición y convierte la respuesta.

Los dominios con caso de uso (`application/use-cases/`) pasan por repositorio. Los demás (caja, pensiones, configuración local, instalación, bitácora operativa, etc.) exponen su datasource directamente desde `di/`; cuando una operación necesite lógica propia se le agrega su caso de uso. `di/heartbeat.ts` junta proyecto vinculado, módulos y configuración local para la pantalla de latidos.

Para agregar una operación: función en el datasource del dominio y, si el dominio usa casos de uso, método en la interfaz del repositorio, su implementación, el caso de uso y su instancia en `di/`.

## Errores de la API

Toda respuesta con error sale del interceptor de `infrastructure/http/axios.instance.ts` como `ApiError` (`domain/entities/api-error.entity.ts`), leída con `parseApiError` de `@alunzadev/viggo-contracts`:

- `message`: texto para mostrar; `code`: lo que se compara (`VALIDATION_ERROR`, `NOT_FOUND`, `TOKEN_EXPIRED`...); `statusCode`; `details`; `fields` para errores por campo; `retryAfter` en un 429.
- Sin respuesta del servidor: `code` `NETWORK_ERROR`, `statusCode` 0 y el mensaje `NETWORK_ERROR_MESSAGE`. Antes de rendirse, el interceptor reintenta una vez y, con `VITE_API_FALLBACK_ENABLED`, prueba el servidor de respaldo (localhost por 127.0.0.1 o al revés). Las cancelaciones no se convierten.
- Un 401 con sesión activa cierra la sesión (evento `sikk:session-expired`). También un 403 cuando la API retira el acceso al Web Operativo: la API responde `FORBIDDEN` sin código propio, así que ese caso se reconoce por su mensaje.
- Sin respuesta o con un 5xx se avisa que el servidor no está disponible (evento `sikk:backend-unavailable`).
- Las pantallas deciden por `code` con `isApiError(error, "CODIGO")`, nunca por el texto. `getApiErrorMessage` (en `di/http`) y `getErrorMessage` de caja devuelven el mensaje de un `ApiError`. Lo que solo recibe texto reconoce la falta de conexión con `NETWORK_ERROR_MESSAGE`.
- Una lectura por id solo devuelve `null` cuando el `code` es `NOT_FOUND`; cualquier otro error se propaga.
- La regla de contraseña (`PASSWORD_POLICY_REGEX`, `PASSWORD_POLICY_MESSAGE`) viene de `@alunzadev/viggo-contracts`.

## Comandos

```bash
npm run typecheck   # tsc -b
npm run lint        # eslint, sin advertencias
npm test            # vitest
npm run build
```

## Componentes de UI y chequeo de calidad

La pieza adecuada para cada caso se consulta en la [guía de componentes de viggo-ui](https://github.com/AlunzaDev/viggo-ui/blob/main/docs/componentes-ui.md).
`npm run quality` compara el código con `docs/calidad/ui-base.json` y falla si algún número sube.
Cuando un número baja, guarda de nuevo la base con `npm run quality -- --save-base` en el mismo commit del arreglo. Nunca guardes la base para hacer pasar una subida.

## Efectos y estado

Las reglas del React Compiler están prendidas: un efecto no copia ni ajusta estado después de pintar.

- Para cargar datos, `presentation/hooks/shared/useAsyncResource`: el efecto solo escribe cuando llega la respuesta y `loading` se deriva.
- Lo que sale de otros datos (página visible con `clampPage`, elemento seleccionado, formulario a partir de lo guardado) se calcula en el render.
- Si un valor debe cambiar cuando cambia una prop, se ajusta durante el render o se reinicia el componente con `key`.
- Un efecto que necesita la última versión de una función usa `useEffectEvent`, no un `ref` escrito en el render.
