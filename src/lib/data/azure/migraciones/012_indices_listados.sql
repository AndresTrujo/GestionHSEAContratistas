-- Indices para los listados de permisos (firmas sin el trazo) y las horas de la semana en ingresos a planta.
-- Idempotente: esquema.sql ya trae todo esto.

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_firmas_permiso' AND object_id = OBJECT_ID(N'dbo.firmas_permiso'))
  CREATE INDEX idx_firmas_permiso ON dbo.firmas_permiso(permiso_id)
    INCLUDE (rol_firma, no_empleado, usuario_proveedor_id, firmado_en, nombre_firmante, capturada_en, origen, capturada_por)
    WITH (DROP_EXISTING = ON);
ELSE
  CREATE INDEX idx_firmas_permiso ON dbo.firmas_permiso(permiso_id)
    INCLUDE (rol_firma, no_empleado, usuario_proveedor_id, firmado_en, nombre_firmante, capturada_en, origen, capturada_por);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ingresos_salida' AND object_id = OBJECT_ID(N'dbo.registros_ingreso'))
  CREATE INDEX idx_ingresos_salida ON dbo.registros_ingreso(salida_en) WHERE salida_en IS NOT NULL;
GO
