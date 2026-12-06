# Specs (especificaciones de funciones)

Una **spec** describe **qué** debe hacer una función antes de programarla: el contrato (entradas y salidas), los casos de error y cómo se prueba.

| | ADR | Spec |
|---|---|---|
| Responde | ¿Por qué elegimos X? | ¿Qué hace exactamente esta función? |
| Alcance | Decisión de arquitectura (todo el sistema) | Una función o endpoint concreto |
| Cambia | Casi nunca (se reemplaza con otro ADR) | Mientras la función evoluciona |

## Convenciones

- Archivo: `NNNN-area-nombre.md` (por ejemplo `0001-api-health.md`).
- Estado: `Borrador` → `Aprobada` → `Implementada`.
- La spec se escribe y se revisa **antes** del código, y entra en el mismo PR que la implementación.
- Los **casos de prueba** de la spec se convierten en los tests automatizados.

## Índice

| # | Spec | Estado |
|---|---|---|
| 0001 | [Health check de la API](0001-api-health.md) | Implementada |
| 0002 | [Autenticación y perfil del staff](0002-api-autenticacion.md) | Implementada |
| 0003 | [Planes del gimnasio](0003-api-planes.md) | Implementada |
| 0004 | [Clientes del gimnasio](0004-api-clientes.md) | Implementada |
| 0005 | [Membresías y cobro](0005-api-membresias.md) | Implementada |
| 0006 | [Estado en la lista de clientes](0006-api-estado-clientes.md) | Implementada |
| 0007 | [Anulación de pagos](0007-api-anular-pagos.md) | Implementada |
| 0008 | [Reporte de ingresos](0008-api-reporte-ingresos.md) | Implementada |
| 0009 | [Frontend: base, inicio de sesión y estructura](0009-web-base-login.md) | Implementada |
| 0010 | [Frontend: lista de clientes con semáforo](0010-web-lista-clientes.md) | Implementada |
| 0011 | [Frontend: ficha del cliente y cobro](0011-web-ficha-cobro.md) | Implementada |
| 0012 | [Frontend: alta de cliente](0012-web-alta-cliente.md) | Implementada |
| 0013 | [Frontend: reporte de ingresos](0013-web-ingresos.md) | Implementada |
| 0014 | [Frontend: dashboard (Inicio)](0014-web-dashboard.md) | Implementada |
| 0015 | [Frontend: editar datos del cliente](0015-web-editar-cliente.md) | Implementada |
| 0016 | [Frontend: anular un pago](0016-web-anular-pago.md) | Implementada |
| 0017 | [Frontend: planes](0017-web-planes.md) | Implementada |
| 0018 | [Usuarios del personal (staff)](0018-api-personal.md) | Implementada |
| 0019 | [Frontend: personal](0019-web-personal.md) | Implementada |
| 0020 | [Frontend: recuperar y definir contraseña](0020-web-contrasena.md) | Implementada |
| 0021 | [Frontend: rediseño, barra lateral y tema oscuro](0021-web-rediseno.md) | Implementada |
| 0022 | [Salida a producción](0022-salida-produccion.md) | Implementada |
| 0023 | [Asistencias (check-in) y número de cliente](0023-api-asistencias.md) | Implementada |
| 0024 | [Frontend: entradas (check-in en recepción)](0024-web-entradas.md) | Implementada |
