-- Renombra departamentos y da de alta Construction Service (linea Energy & Gas Turbine).
-- Todo se relaciona por id, asi que solo cambia el nombre mostrado. "Servicio en campo" se mantiene
-- (el modo sin conexion lo preselecciona por nombre). Idempotente.
-- No renombra si el nombre nuevo ya existe (departamentos.nombre es UNIQUE).

UPDATE dbo.departamentos SET nombre = N'PRU Packing Refurbishing & Upgrades'
 WHERE id = 12 AND nombre = N'Refurbish';
UPDATE dbo.departamentos SET nombre = N'Field Services Operation'
 WHERE id = 13 AND nombre = N'Operaciones y Mantenimiento';
UPDATE dbo.departamentos SET nombre = N'Control Engineering'
 WHERE id = 14 AND nombre = N'Controles';
UPDATE dbo.departamentos SET nombre = N'Overhaul'
 WHERE id = 15 AND nombre = N'Overhaul e Ingeniería';
GO

IF NOT EXISTS (SELECT 1 FROM dbo.departamentos WHERE nombre = N'Construction Service')
  INSERT INTO dbo.departamentos (id, linea_mando_id, nombre)
  SELECT ISNULL(MAX(d.id), 0) + 1, (SELECT id FROM dbo.lineas_mando WHERE nombre = N'Energy & Gas Turbine'), N'Construction Service'
  FROM dbo.departamentos d
  WHERE EXISTS (SELECT 1 FROM dbo.lineas_mando WHERE nombre = N'Energy & Gas Turbine');
GO
