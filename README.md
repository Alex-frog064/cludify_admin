# Qualify | Administración

Panel web para administrar la comunidad Qualify. Permite consultar clientes, cuidadores, adultos mayores, verificaciones y cuidadores disponibles. La interfaz está construida con React y Vite y se conecta a la API de Qualify.

## Requisitos

- Node.js y npm.
- Acceso a la API de Qualify para usar datos reales. El modo demo funciona sin una cuenta del servicio.

## Instalación y ejecución



Desde la carpeta del proyecto:

```bash
npm install
npm run dev
```

Vite muestra en la terminal la dirección local para abrir en el navegador.

Para generar y probar la versión de producción:

```bash
npm run build
npm run preview
```

## Inicio de sesión

- **API:** ingresa las credenciales de una cuenta existente. La aplicación las envía a `POST /api/auth/login` y usa el token recibido para las solicitudes posteriores.
- **Modo demo:** desde la pantalla de inicio de sesión, selecciona **Explorar modo demo**. Los cambios se guardan en el almacenamiento local del navegador y no se envían a la API.
- **Token temporal:** la opción **Probar con token JWT temporal** abre la vista de cuidadores disponibles. El token solo debe pegarse en el formulario; no lo agregues al código ni a este README.

Si falla el inicio de sesión con la API, la aplicación inicia el modo demo y muestra una notificación. Comprueba esa notificación para saber si los cambios se están guardando en el servidor o solo en el navegador.

## Funcionalidades

- Resumen con indicadores y accesos a registros.
- Búsqueda y consulta de clientes, cuidadores y adultos mayores.
- Edición y eliminación de registros, según los permisos que conceda la API.
- Activación y desactivación de disponibilidad de cuidadores.
- Revisión de verificaciones pendientes, sujeta a permisos de administrador en el servidor.
- Directorio de cuidadores libres. El mapa y la ubicación aproximada se muestran en el perfil cuando la disponibilidad está activa y hay GPS reciente.

### Cuidadores disponibles y mapa

La aplicación consulta `GET /api/cuidadores/mapa` al entrar a **Disponibles ahora** o **Cuidadores** y vuelve a actualizar la lista cada 15 segundos. El mapa se renderiza al abrir el perfil de un cuidador activo con ubicación reciente; las coordenadas del servicio tienen una precisión aproximada de 200 metros.

Activar la disponibilidad desde el panel no envía la ubicación GPS. Para aparecer en el mapa, el cuidador debe cumplir todos estos requisitos:

1. Tener su perfil verificado.
2. Tener la disponibilidad activa.
3. Reportar su ubicación real mediante `PUT /api/cuidadores/{id}/ubicacion`, con `latitud` y `longitud`.
4. No tener un servicio activo y haber actualizado la ubicación en los últimos dos minutos.

Si el endpoint devuelve una lista vacía, la API no encontró cuidadores que cumplan esos criterios; no significa necesariamente que haya un error de conexión.

## API

La documentación interactiva y los esquemas de solicitud/respuesta están en [Swagger UI](https://qualify-mo00.onrender.com/api-docs/).

La aplicación usa, entre otros, estos endpoints:

| Operación | Endpoint |
| --- | --- |
| Iniciar sesión | `POST /api/auth/login` |
| Listar usuarios/clientes | `GET /api/usuarios` |
| Listar cuidadores | `GET /api/cuidadores` |
| Listar adultos mayores | `GET /api/abuelos` |
| Listar servicios y pagos | `GET /api/servicios` |
| Listar verificaciones pendientes | `GET /api/verificacion/pendientes` |
| Aprobar o rechazar verificación | `POST /api/verificacion/revisar` |
| Actualizar/verificar perfil de cuidador | `PUT /api/cuidadores/{id}` |
| Consultar cuidadores libres para el mapa | `GET /api/cuidadores/mapa` |
| Cambiar disponibilidad de un cuidador | `PUT /api/cuidadores/{id}/disponible` |
| Reportar ubicación GPS del cuidador | `PUT /api/cuidadores/{id}/ubicacion` |

Las operaciones que modifican datos requieren autorización y pueden estar restringidas por rol. La interfaz no sustituye los permisos que debe validar el servidor.

Las listas del panel esperan arreglos JSON, como se define en Swagger. La revisión envía `verificacion_id` y `estado` (`aprobado` o `rechazado`); `motivo_rechazo` se incluye cuando se proporciona. Si la API no está disponible o responde con un formato distinto, el panel muestra el error en lugar de presentar registros de demostración como datos reales.

El resumen de pagos cuenta servicios con `estado_pago: pendiente` y muestra su importe neto pendiente, excluyendo servicios cancelados. El acumulado neto por cuidador suma `total - comision` (la comisión es un importe en MXN) de los servicios no cancelados con pago `pagado` o `liquidado`.

La sección **Perfiles sin solicitud pendiente** muestra cuidadores no verificados que no aparecen en `GET /api/verificacion/pendientes` y permite marcarlos como verificados mediante `PUT /api/cuidadores/{id}` con `{ "verificado": true }`. Como Swagger no expone el historial de solicitudes, la lista también puede incluir una solicitud rechazada anteriormente.

## Desarrollo y configuración

- En desarrollo, Vite redirige `/api` y `/socket.io` a `https://qualify-mo00.onrender.com`; esto evita depender de CORS local para las llamadas HTTP.
- En producción, el frontend se conecta directamente a esa API. El servidor debe permitir el origen donde se publique la aplicación.
- Las actualizaciones del mapa usan polling HTTP cada 15 segundos durante el desarrollo. En producción también se conecta a Socket.IO para recibir cambios en tiempo real.
- La sesión y el token temporal se guardan en `sessionStorage`. La información del modo demo se guarda en `localStorage`.

No guardes contraseñas ni tokens JWT en el repositorio. Antes de usar este panel con datos sensibles en producción, configura roles y permisos en el backend y revisa el manejo de sesión para el entorno de despliegue.

## Estructura del proyecto

```text
.
├── index.html
├── src/
│   ├── App.jsx       # Vistas, autenticación e integración con la API
│   ├── main.jsx      # Punto de entrada de React
│   └── styles.css    # Estilos y paleta visual
├── package.json
└── vite.config.js    # Proxy de desarrollo para API y Socket.IO
```
