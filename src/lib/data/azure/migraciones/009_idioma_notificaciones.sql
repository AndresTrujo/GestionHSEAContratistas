-- Idioma de las notificaciones push: cada dispositivo suscrito guarda el idioma elegido en la app (botón ES/EN)
-- y los avisos se le envían en ese idioma. La bitácora registra en qué idiomas salió cada aviso; su título y
-- mensaje quedan en español (idioma base).
-- Idempotente: esquema.sql ya trae las columnas.

IF COL_LENGTH(N'dbo.suscripciones_push', N'idioma') IS NULL
  ALTER TABLE dbo.suscripciones_push ADD idioma nvarchar(5) NOT NULL
    CONSTRAINT df_suscripciones_push_idioma DEFAULT N'es'
    CONSTRAINT ck_suscripciones_push_idioma CHECK (idioma IN (N'es', N'en'));
GO

IF COL_LENGTH(N'dbo.notificaciones_push', N'idiomas') IS NULL
  ALTER TABLE dbo.notificaciones_push ADD idiomas nvarchar(20) NULL;   -- 'es' | 'en' | 'en,es'; NULL sin dispositivos
GO
