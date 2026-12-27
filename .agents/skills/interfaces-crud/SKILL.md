---
name: interfaces-crud
description: >-
  Define las convenciones para construir y revisar interfaces web CRUD con HTML, CSS y
  JavaScript nativo (sin frameworks ni bundler) conectadas a una API REST JSON. Úsala siempre
  que se cree o modifique una vista, tabla, formulario, selector o componente de interacción
  de cliente para cualquier entidad.
---

# Interfaces CRUD (HTML, CSS y JS sin framework)

Usa estas reglas para crear pantallas CRUD consistentes, seguras, accesibles y reutilizables para cualquier entidad.

## Reglas obligatorias

### 1. Stack y arquitectura de cliente
- Usa únicamente HTML semántico, CSS y módulos ES nativos del navegador (`<script type="module">`). No introduzcas frameworks ni pasos de compilación.
- Centraliza las peticiones HTTP en un único módulo cliente (por ejemplo `api.js`) que:
  - Añada `Content-Type: application/json` cuando haya cuerpo.
  - Gestione respuestas `204 No Content` sin intentar parsear JSON.
  - Lea el formato de error único `{ error: { codigo, mensaje, detalles } }` y lance un error tipado con `status`, `codigo`, `mensaje` y `detalles`.

### 2. Seguridad frente a XSS
- Inserta siempre texto proveniente de la API o del usuario mediante `textContent` o creación de nodos con `document.createElement`.
- No interpoles datos dinámicos en `innerHTML`, `outerHTML` ni `insertAdjacentHTML`.
- Evita manejadores de eventos inline (`onclick=...`); usa `addEventListener` (o delegación de eventos en el contenedor).

### 3. Estados de interfaz: carga, vacío, éxito y error
- **Carga:** muestra un indicador claro mientras se resuelve la petición y deshabilita botones de envío/acción durante el vuelo para evitar peticiones duplicadas.
- **Vacío:** cuando un listado o filtro devuelva `[]`, renderiza un mensaje descriptivo indicando que no hay registros (y sugiere limpiar filtros si aplica).
- **Éxito:** muestra un mensaje de confirmación breve tras crear, actualizar (`PATCH`) o eliminar un registro (por ejemplo en una región `role="status"` / `aria-live="polite"`).
- **Error:** muestra siempre un mensaje comprensible usando `error.mensaje` de la API (y `detalles` si existen), especialmente en conflictos `409` y validaciones `400`, en una región `role="alert"`.

### 4. Validación de formularios
- Combina atributos HTML5 (`required`, `type="email"`, `maxlength`, etc.) con validación en JavaScript (`trim()` en textos, selección válida en `<select>`).
- Envía únicamente los campos editables permitidos por la API; nunca envíes fechas ni campos gestionados por el servidor.
- Al editar, envía solo los campos modificados o el conjunto editable esperado por `PATCH`, manteniendo intactos los campos opcionales vacíos como `null` cuando corresponda.
- Muestra los errores de validación sin borrar lo que la persona ya escribió en el formulario.

### 5. Confirmación antes de eliminar
- Toda acción `DELETE` debe pedir confirmación explícita antes de llamar a la API (usando un diálogo reutilizable o `<dialog>` nativo).
- El mensaje de confirmación debe identificar claramente el registro que se va a eliminar (por nombre, título o identificador).
- Si la API responde `409 CONFLICTO`, mantén el registro visible y explica el motivo devuelto por el servidor.

### 6. Reutilización de componentes
- Extrae helpers pequeños y agnósticos a la entidad en módulos compartidos (por ejemplo `dom.js`):
  - Creador seguro de elementos (`el(tag, attrs, children)`).
  - Renderizado de tablas/listados vacíos y estados de carga.
  - Componente de notificación (éxito/error) con `aria-live`.
  - Diálogo de confirmación reutilizable para borrados.
  - Poblado de `<select>` desde un array de registros, soportando opción vacía (`"Sin asignar"` / `"Ninguno"`).
- Mantén un módulo por entidad que solo defina campos, etiquetas, validaciones y enlaces con `api.js`, reutilizando los helpers comunes.

### 7. Accesibilidad básica
- Todo `<input>`, `<select>` y `<textarea>` debe tener su `<label>` asociado mediante `for` e `id`.
- Usa botones `<button type="button">` / `<button type="submit">` reales en lugar de `<div>` o `<span>` clicables.
- Permite navegar y enviar formularios con teclado y conserva estilos de foco (`:focus-visible`) claros.
- Estructura las tablas con `<thead>`, `<tbody>`, `<th scope="col">` y texto alternativo claro en botones de acción (evita iconos sin etiqueta accesible).

## Ejemplo breve (confirmación y borrado reutilizable)

```js
// api.js: cliente mínimo que entiende el formato de error único
export async function apiRequest(url, options = {}) {
  const headers = { ...options.headers };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error ?? { codigo: 'ERROR_RED', mensaje: 'No se pudo completar la petición.', detalles: null };
    const error = new Error(err.mensaje);
    error.status = res.status;
    error.codigo = err.codigo;
    error.detalles = err.detalles;
    throw error;
  }
  return data;
}

// Uso reutilizable desde cualquier vista CRUD
export async function eliminarConConfirmacion({ url, etiqueta, confirmar, mostrarAviso, recargar }) {
  const aceptado = await confirmar(`¿Seguro que quieres eliminar "${etiqueta}"? Esta acción no se puede deshacer.`);
  if (!aceptado) return;

  try {
    await apiRequest(url, { method: 'DELETE' });
    mostrarAviso('exito', `"${etiqueta}" se ha eliminado correctamente.`);
    await recargar();
  } catch (err) {
    mostrarAviso('error', err.message);
  }
}
```

## Lista de comprobación final

- [ ] Sin frameworks ni bundler; solo HTML, CSS y módulos ES nativos.
- [ ] Todas las peticiones pasan por el cliente `fetch` centralizado (maneja `204` y errores `{ error: { codigo, mensaje, detalles } }`).
- [ ] Ningún dato dinámico se inserta con `innerHTML`; todo texto usa `textContent` o creación segura de nodos.
- [ ] Existen estados visibles de carga y de listado vacío.
- [ ] Toda eliminación exige confirmación explícita previa antes de lanzar `DELETE`.
- [ ] Se muestran mensajes claros de éxito y de error (incluidos `400` y `409`) usando `aria-live`.
- [ ] Formularios validados en HTML5 y JS (`trim()`), sin enviar campos gestionados por el servidor y sin perder datos al fallar.
- [ ] Botón de envío deshabilitado mientras dura la petición para evitar duplicados.
- [ ] Helpers reutilizables compartidos entre entidades (`el`, alertas, confirmación, tablas, `<select>`).
- [ ] Controles con `<label for>`, botones semánticos, tablas con `<th scope="col">` y foco visible.
