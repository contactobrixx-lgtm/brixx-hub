-- =====================================================================
-- Brixx Hub — 0090: descripción de la empresa del cliente
--
-- prospectos.descripcion: qué es la empresa en una oración (qué hace, qué vende, a quién, dónde). Se ve en las
-- tarjetas de /clientes en lugar del primer objetivo. La escribe la síntesis de la carpeta (sintesis.descripcion) si
-- está vacía o si nadie la cambió a mano; los socios la editan en Datos. Idempotente.
-- =====================================================================
alter table public.prospectos add column if not exists descripcion text;
