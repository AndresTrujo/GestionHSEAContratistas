-- Rol de sistema FISE (Field Service): elabora JSA y los autoriza con su propia firma como responsable del
-- trabajo, sin las firmas del responsable del area ni de HSE. La regla se fija en el JSA al crearlo
-- (campo selfApprovalFise), asi que asignar o revocar el rol despues no cambia los JSA existentes.
-- Las asignaciones a personas se hacen desde Administracion > Roles (quedan auditadas).
-- Idempotente: esquema.sql ya trae todo esto.

IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE codigo = N'FISE')
  INSERT INTO dbo.roles (codigo, nombre, descripcion, es_sistema)
  VALUES (N'FISE', N'Field Service', N'Elabora JSA y los autoriza con su propia firma como responsable del trabajo', 1);
GO

INSERT INTO dbo.rol_permisos (rol_id, permiso_codigo)
SELECT r.id, x.permiso
FROM dbo.roles r
JOIN (VALUES
  (N'firmar:responsable_tarea'),
  (N'permisos:crear'),
  (N'permisos:ver_area')
) AS x(permiso) ON 1 = 1
WHERE r.codigo = N'FISE'
  AND NOT EXISTS (
    SELECT 1 FROM dbo.rol_permisos rp WHERE rp.rol_id = r.id AND rp.permiso_codigo = x.permiso
  );
GO
