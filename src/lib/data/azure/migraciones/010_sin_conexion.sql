-- Fase 5: trabajo sin conexion (Field Service).
--  * permisos_trabajo: id_cliente (idempotencia), origen, capturado_en y dispositivo_id.
--  * firmas_permiso: capturada_en, origen y capturada_por (firmas recabadas en el dispositivo del FISE).
--  * dispositivos_sin_conexion: dispositivos preparados por empleado; se REVOCAN, no vencen.
--  * paquetes_sin_conexion y eventos_sin_conexion: bitacoras append-only.
--  * Departamento "Servicio en campo", permiso sin_conexion:usar para FISE y descripcion del rol.
-- Idempotente: esquema.sql ya trae todo esto.

IF COL_LENGTH('dbo.permisos_trabajo', 'id_cliente') IS NULL
  ALTER TABLE dbo.permisos_trabajo ADD id_cliente uniqueidentifier NULL;
GO
IF COL_LENGTH('dbo.permisos_trabajo', 'origen') IS NULL
  ALTER TABLE dbo.permisos_trabajo ADD origen nvarchar(10) NOT NULL
    CONSTRAINT DF_permisos_trabajo_origen DEFAULT N'online';
GO
IF COL_LENGTH('dbo.permisos_trabajo', 'capturado_en') IS NULL
  ALTER TABLE dbo.permisos_trabajo ADD capturado_en datetimeoffset(3) NULL;
GO
IF COL_LENGTH('dbo.permisos_trabajo', 'dispositivo_id') IS NULL
  ALTER TABLE dbo.permisos_trabajo ADD dispositivo_id nvarchar(64) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_permisos_trabajo_origen')
  ALTER TABLE dbo.permisos_trabajo ADD CONSTRAINT CK_permisos_trabajo_origen
    CHECK (origen IN (N'online', N'offline'));
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ux_permisos_id_cliente' AND object_id = OBJECT_ID(N'dbo.permisos_trabajo'))
  CREATE UNIQUE INDEX ux_permisos_id_cliente ON dbo.permisos_trabajo(id_cliente) WHERE id_cliente IS NOT NULL;
GO

IF COL_LENGTH('dbo.firmas_permiso', 'capturada_en') IS NULL
  ALTER TABLE dbo.firmas_permiso ADD capturada_en datetimeoffset(3) NULL;
GO
IF COL_LENGTH('dbo.firmas_permiso', 'origen') IS NULL
  ALTER TABLE dbo.firmas_permiso ADD origen nvarchar(10) NOT NULL
    CONSTRAINT DF_firmas_permiso_origen DEFAULT N'online';
GO
IF COL_LENGTH('dbo.firmas_permiso', 'capturada_por') IS NULL
  ALTER TABLE dbo.firmas_permiso ADD capturada_por nvarchar(450) NULL;
GO

IF OBJECT_ID(N'dbo.dispositivos_sin_conexion', N'U') IS NULL
CREATE TABLE dbo.dispositivos_sin_conexion (
  id                       nvarchar(64) NOT NULL PRIMARY KEY,
  no_empleado              int NOT NULL REFERENCES dbo.empleados(no_empleado),
  plataforma               nvarchar(100) NOT NULL,
  preparado_en             datetimeoffset(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
  ultima_actualizacion_en  datetimeoffset(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
  revocado_en              datetimeoffset(3) NULL,
  revocado_por             nvarchar(450) NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_dispositivos_sin_conexion_empleado')
  CREATE INDEX idx_dispositivos_sin_conexion_empleado ON dbo.dispositivos_sin_conexion(no_empleado);
GO

IF OBJECT_ID(N'dbo.paquetes_sin_conexion', N'U') IS NULL
CREATE TABLE dbo.paquetes_sin_conexion (
  id               bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
  dispositivo_id   nvarchar(64) NOT NULL REFERENCES dbo.dispositivos_sin_conexion(id),
  no_empleado      int NOT NULL REFERENCES dbo.empleados(no_empleado),
  emitido_en       datetimeoffset(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
  version_datos    nvarchar(64) NOT NULL
);
GO

IF OBJECT_ID(N'dbo.eventos_sin_conexion', N'U') IS NULL
CREATE TABLE dbo.eventos_sin_conexion (
  id                  bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
  id_evento_cliente   uniqueidentifier NOT NULL,
  permiso_id          nvarchar(450) NULL REFERENCES dbo.permisos_trabajo(id),
  id_cliente_permiso  uniqueidentifier NOT NULL,
  tipo                nvarchar(50) NOT NULL,
  clave               nvarchar(100) NULL,
  dispositivo_id      nvarchar(64) NULL,
  capturado_en        datetimeoffset(3) NOT NULL,
  aplicado_en         datetimeoffset(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
  resultado           nvarchar(20) NOT NULL CHECK (resultado IN (N'aplicado', N'rechazado')),
  codigo_error        nvarchar(100) NULL,
  CONSTRAINT eventos_sin_conexion_id_evento_cliente_key UNIQUE (id_evento_cliente)
);
GO

-- Departamento "Servicio en campo" (instalacion del cliente), en la linea Energy & Gas Turbine.
IF NOT EXISTS (SELECT 1 FROM dbo.departamentos WHERE nombre = N'Servicio en campo')
  INSERT INTO dbo.departamentos (id, linea_mando_id, nombre)
  SELECT ISNULL(MAX(d.id), 0) + 1, (SELECT id FROM dbo.lineas_mando WHERE nombre = N'Energy & Gas Turbine'), N'Servicio en campo'
  FROM dbo.departamentos d
  WHERE EXISTS (SELECT 1 FROM dbo.lineas_mando WHERE nombre = N'Energy & Gas Turbine');
GO

IF NOT EXISTS (SELECT 1 FROM dbo.permisos WHERE codigo = N'sin_conexion:usar')
  INSERT INTO dbo.permisos (codigo, descripcion)
  VALUES (N'sin_conexion:usar', N'Trabajar sin conexion: preparar el dispositivo, capturar y sincronizar permisos');
GO

INSERT INTO dbo.rol_permisos (rol_id, permiso_codigo)
SELECT r.id, N'sin_conexion:usar'
FROM dbo.roles r
WHERE r.codigo = N'FISE'
  AND NOT EXISTS (
    SELECT 1 FROM dbo.rol_permisos rp WHERE rp.rol_id = r.id AND rp.permiso_codigo = N'sin_conexion:usar'
  );
GO

UPDATE dbo.roles
   SET descripcion = N'Elabora JSA y permisos de alturas, calientes y espacios confinados y los autoriza con su propia firma; puede trabajar sin conexion'
 WHERE codigo = N'FISE';
GO
