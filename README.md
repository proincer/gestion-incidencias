# Gestión de Incidencias Informáticas

Aplicación web para registrar, consultar, actualizar y resolver incidencias informáticas con Node.js, Express y SQLite.

## Requisitos

- Node.js `>= 22`
- `npm`

## Instalación

```bash
npm install
```

## Variables de entorno

- `PORT`: puerto del servidor HTTP (por defecto `3000`).
- `DB_PATH`: ruta al archivo SQLite relativa a la raíz del proyecto o absoluta (por defecto `./data/incidencias.db`). También acepta `:memory:`.

## Scripts disponibles

- `npm start`: arranca el servidor (`src/server.js`).
- `npm run dev`: arranca el servidor en modo observación (`node --watch src/server.js`).
- `npm run seed`: aplica el esquema e inserta datos iniciales de forma idempotente (`src/db/seed.js`).
- `npm test`: ejecuta las pruebas con `node --test`.
