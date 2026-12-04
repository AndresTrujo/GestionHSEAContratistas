-- Indices para acelerar el historial de ingresos y la auditoria (listados ordenados por fecha / filtrados por accion).
-- Idempotente: esquema.sql ya trae todo esto.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ingresos_fecha' AND object_id = OBJECT_ID(N'dbo.registros_ingreso'))
  CREATE INDEX idx_ingresos_fecha ON dbo.registros_ingreso(ingreso_en DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_auditoria_accion' AND object_id = OBJECT_ID(N'dbo.eventos_auditoria'))
  CREATE INDEX idx_auditoria_accion ON dbo.eventos_auditoria(accion, ocurrido_en DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_auditoria_fecha' AND object_id = OBJECT_ID(N'dbo.eventos_auditoria'))
  CREATE INDEX idx_auditoria_fecha ON dbo.eventos_auditoria(ocurrido_en DESC);
GO
