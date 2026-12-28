-- El comprobante de pago del IMSS deja de exigirse a los proveedores registrados con EIN (EE. UU.).
-- origen_proveedor decide a que empresas se exige cada documento de proveedor; NULL = a todas.
-- Idempotente: esquema.sql ya trae todo esto.

IF COL_LENGTH(N'dbo.tipos_documento', N'origen_proveedor') IS NULL
  ALTER TABLE dbo.tipos_documento ADD origen_proveedor nvarchar(10) NULL
    CONSTRAINT ck_tipos_documento_origen_proveedor CHECK (origen_proveedor IN (N'NACIONAL', N'EXTRANJERO'));
GO

IF OBJECT_ID(N'dbo.ck_tipos_documento_origen_proveedor_aplica', N'C') IS NULL
  ALTER TABLE dbo.tipos_documento ADD CONSTRAINT ck_tipos_documento_origen_proveedor_aplica
    CHECK (origen_proveedor IS NULL OR aplica_a = N'PROVEEDOR');
GO

UPDATE dbo.tipos_documento SET origen_proveedor = N'NACIONAL' WHERE codigo = N'IMSS_PAGO_PROVEEDOR';
GO

CREATE OR ALTER VIEW dbo.v_requisitos_empleado_proveedor AS
  SELECT ep.id AS empleado_proveedor_id, td.codigo AS tipo_documento_codigo,
         COALESCE(de.estado, N'FALTANTE') AS estado, de.vigente_hasta
    FROM dbo.empleados_proveedor ep
    JOIN dbo.proveedores p ON p.id = ep.proveedor_id
    JOIN dbo.tipos_documento td
      ON td.aplica_a IN (N'EMPLEADO', N'PROVEEDOR') AND td.activo = 1
     AND (td.obligatorio = 1
          OR EXISTS (SELECT 1 FROM dbo.empleado_proveedor_trabajos t
                      WHERE t.empleado_proveedor_id = ep.id
                        AND t.retirado_en IS NULL
                        AND t.tipo_trabajo_codigo = td.tipo_trabajo_codigo))
     AND (td.origen_colaborador IS NULL
          OR td.origen_colaborador = CASE WHEN ep.pasaporte IS NULL THEN N'NACIONAL' ELSE N'EXTRANJERO' END)
     -- Un RFC empieza con letra; un EIN, con dígito.
     AND (td.origen_proveedor IS NULL
          OR td.origen_proveedor = CASE WHEN p.rfc LIKE N'[0-9]%' THEN N'EXTRANJERO' ELSE N'NACIONAL' END)
    LEFT JOIN dbo.v_documentos_estado de
      ON de.tipo_documento_codigo = td.codigo
     AND ((td.aplica_a = N'EMPLEADO'  AND de.empleado_proveedor_id = ep.id)
          OR (td.aplica_a = N'PROVEEDOR' AND de.proveedor_id = ep.proveedor_id))
   WHERE ep.activo = 1;
GO
