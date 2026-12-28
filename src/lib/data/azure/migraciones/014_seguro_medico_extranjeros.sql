-- El personal extranjero (con pasaporte, migracion 013) entrega un comprobante de seguro medico en lugar del
-- alta del IMSS. origen_colaborador decide a quien se exige cada documento de colaborador; NULL = a todos.
-- Idempotente: esquema.sql ya trae todo esto.

IF COL_LENGTH(N'dbo.tipos_documento', N'origen_colaborador') IS NULL
  ALTER TABLE dbo.tipos_documento ADD origen_colaborador nvarchar(10) NULL
    CONSTRAINT ck_tipos_documento_origen_colaborador CHECK (origen_colaborador IN (N'NACIONAL', N'EXTRANJERO'));
GO

IF OBJECT_ID(N'dbo.ck_tipos_documento_origen_aplica', N'C') IS NULL
  ALTER TABLE dbo.tipos_documento ADD CONSTRAINT ck_tipos_documento_origen_aplica
    CHECK (origen_colaborador IS NULL OR aplica_a = N'EMPLEADO');
GO

UPDATE dbo.tipos_documento SET origen_colaborador = N'NACIONAL' WHERE codigo = N'IMSS_ALTA';

INSERT INTO dbo.tipos_documento
  (codigo, nombre, aplica_a, categoria, obligatorio, vigencia_meses, tipo_trabajo_codigo, permiso_revision, origen_colaborador)
SELECT N'SEGURO_MEDICO', N'Comprobante de seguro médico (vigente)', N'EMPLEADO', N'CERTIFICACION', 1, 12, NULL,
       N'contratistas:revisar_documentos', N'EXTRANJERO'
 WHERE NOT EXISTS (SELECT 1 FROM dbo.tipos_documento WHERE codigo = N'SEGURO_MEDICO');
GO

CREATE OR ALTER VIEW dbo.v_requisitos_empleado_proveedor AS
  SELECT ep.id AS empleado_proveedor_id, td.codigo AS tipo_documento_codigo,
         COALESCE(de.estado, N'FALTANTE') AS estado, de.vigente_hasta
    FROM dbo.empleados_proveedor ep
    JOIN dbo.tipos_documento td
      ON td.aplica_a IN (N'EMPLEADO', N'PROVEEDOR') AND td.activo = 1
     AND (td.obligatorio = 1
          OR EXISTS (SELECT 1 FROM dbo.empleado_proveedor_trabajos t
                      WHERE t.empleado_proveedor_id = ep.id
                        AND t.retirado_en IS NULL
                        AND t.tipo_trabajo_codigo = td.tipo_trabajo_codigo))
     AND (td.origen_colaborador IS NULL
          OR td.origen_colaborador = CASE WHEN ep.pasaporte IS NULL THEN N'NACIONAL' ELSE N'EXTRANJERO' END)
    LEFT JOIN dbo.v_documentos_estado de
      ON de.tipo_documento_codigo = td.codigo
     AND ((td.aplica_a = N'EMPLEADO'  AND de.empleado_proveedor_id = ep.id)
          OR (td.aplica_a = N'PROVEEDOR' AND de.proveedor_id = ep.proveedor_id))
   WHERE ep.activo = 1;
GO
