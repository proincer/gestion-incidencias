CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(email)) > 0),
  departamento TEXT NOT NULL CHECK (length(trim(departamento)) > 0)
);

CREATE TABLE IF NOT EXISTS equipos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  tipo TEXT NOT NULL CHECK (length(trim(tipo)) > 0),
  numero_serie TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(numero_serie)) > 0),
  usuario_id INTEGER NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS incidencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL CHECK (length(trim(titulo)) > 0),
  descripcion TEXT NOT NULL CHECK (length(trim(descripcion)) > 0),
  prioridad TEXT NOT NULL CHECK (prioridad IN ('baja', 'media', 'alta')),
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'en_proceso', 'resuelta')),
  fecha_creacion TEXT NOT NULL,
  fecha_resolucion TEXT NULL,
  usuario_id INTEGER NOT NULL,
  asignado_a_id INTEGER NULL,
  equipo_id INTEGER NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT,
  FOREIGN KEY (asignado_a_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS comentarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  texto TEXT NOT NULL CHECK (length(trim(texto)) > 0),
  fecha TEXT NOT NULL,
  incidencia_id INTEGER NOT NULL,
  usuario_id INTEGER NOT NULL,
  FOREIGN KEY (incidencia_id) REFERENCES incidencias(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_equipos_usuario_id ON equipos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_incidencias_estado_prioridad ON incidencias(estado, prioridad);
CREATE INDEX IF NOT EXISTS idx_incidencias_usuario_id ON incidencias(usuario_id);
CREATE INDEX IF NOT EXISTS idx_incidencias_asignado_a_id ON incidencias(asignado_a_id);
CREATE INDEX IF NOT EXISTS idx_incidencias_equipo_id ON incidencias(equipo_id);
CREATE INDEX IF NOT EXISTS idx_comentarios_incidencia_id ON comentarios(incidencia_id);
CREATE INDEX IF NOT EXISTS idx_comentarios_usuario_id ON comentarios(usuario_id);
