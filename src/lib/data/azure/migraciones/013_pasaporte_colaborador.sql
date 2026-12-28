-- Personal extranjero: se identifica con pasaporte en lugar de CURP y NSS (se guarda la huella, como los otros).
-- Los UNIQUE de curp y nss pasan a indices filtrados porque un UNIQUE normal solo admite un NULL.
-- Idempotente: esquema.sql ya trae todo esto.

IF COL_LENGTH(N'dbo.empleados_proveedor', N'pasaporte') IS NULL
  ALTER TABLE dbo.empleados_proveedor ADD pasaporte nvarchar(450) NULL;
GO

IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = N'uq_empleados_proveedor_curp' AND parent_object_id = OBJECT_ID(N'dbo.empleados_proveedor'))
  ALTER TABLE dbo.empleados_proveedor DROP CONSTRAINT uq_empleados_proveedor_curp;
IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = N'uq_empleados_proveedor_nss' AND parent_object_id = OBJECT_ID(N'dbo.empleados_proveedor'))
  ALTER TABLE dbo.empleados_proveedor DROP CONSTRAINT uq_empleados_proveedor_nss;
GO

IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.empleados_proveedor') AND name = N'curp' AND is_nullable = 0)
  ALTER TABLE dbo.empleados_proveedor ALTER COLUMN curp nvarchar(450) NULL;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.empleados_proveedor') AND name = N'nss' AND is_nullable = 0)
  ALTER TABLE dbo.empleados_proveedor ALTER COLUMN nss nvarchar(450) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_empleados_proveedor_curp' AND object_id = OBJECT_ID(N'dbo.empleados_proveedor'))
  CREATE UNIQUE INDEX uq_empleados_proveedor_curp ON dbo.empleados_proveedor(curp) WHERE curp IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_empleados_proveedor_nss' AND object_id = OBJECT_ID(N'dbo.empleados_proveedor'))
  CREATE UNIQUE INDEX uq_empleados_proveedor_nss ON dbo.empleados_proveedor(nss) WHERE nss IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_empleados_proveedor_pasaporte' AND object_id = OBJECT_ID(N'dbo.empleados_proveedor'))
  CREATE UNIQUE INDEX uq_empleados_proveedor_pasaporte ON dbo.empleados_proveedor(pasaporte) WHERE pasaporte IS NOT NULL;
GO

IF OBJECT_ID(N'dbo.ck_empleados_proveedor_identificacion', N'C') IS NULL
  ALTER TABLE dbo.empleados_proveedor ADD CONSTRAINT ck_empleados_proveedor_identificacion CHECK (
    (pasaporte IS NULL AND curp IS NOT NULL AND nss IS NOT NULL)
    OR (pasaporte IS NOT NULL AND curp IS NULL AND nss IS NULL)
  );
GO
