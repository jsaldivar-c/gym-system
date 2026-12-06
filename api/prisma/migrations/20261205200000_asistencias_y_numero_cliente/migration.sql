-- Spec 0023: número de cliente (#42) y asistencias (check-in).
-- Parte generada por `prisma migrate diff` y parte escrita a mano (backfill, trigger, CHECK y RLS),
-- en el orden que necesitan los datos que ya existen.

-- ─── 1. Número de cliente ──────────────────────────────────────────────────

-- El contador del gimnasio: el número que recibirá el próximo cliente
ALTER TABLE "gimnasios" ADD COLUMN "siguiente_numero_cliente" INTEGER NOT NULL DEFAULT 1;

-- El 0 es solo el valor por omisión que ve Prisma: el trigger de abajo lo reemplaza siempre
ALTER TABLE "clientes" ADD COLUMN "numero" INTEGER NOT NULL DEFAULT 0;

-- Clientes que ya existen: numerados por antigüedad dentro de su gimnasio (el más antiguo es el #1).
-- Va ANTES del índice único: mientras todos valen 0, el índice no se podría crear.
UPDATE "clientes" c
SET "numero" = n."numero"
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "gimnasio_id" ORDER BY "created_at", "id") AS "numero"
  FROM "clientes"
) n
WHERE n."id" = c."id";

-- Cada contador arranca en el siguiente al último número usado
UPDATE "gimnasios" g
SET "siguiente_numero_cliente" = COALESCE((SELECT max(c."numero") FROM "clientes" c WHERE c."gimnasio_id" = g."id"), 0) + 1;

CREATE UNIQUE INDEX "clientes_gimnasio_id_numero_key" ON "clientes"("gimnasio_id", "numero");
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_numero_chk" CHECK ("numero" >= 1);
ALTER TABLE "gimnasios" ADD CONSTRAINT "gimnasios_siguiente_numero_cliente_chk" CHECK ("siguiente_numero_cliente" >= 1);

-- Asigna el número al insertar. El UPDATE bloquea la fila del gimnasio hasta que termina la
-- transacción: dos altas simultáneas esperan su turno y nunca reciben el mismo número.
-- Ignora cualquier número que venga en el INSERT: el número no lo elige nadie.
CREATE FUNCTION "asignar_numero_cliente"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "gimnasios"
  SET "siguiente_numero_cliente" = "siguiente_numero_cliente" + 1
  WHERE "id" = NEW."gimnasio_id"
  RETURNING "siguiente_numero_cliente" - 1 INTO NEW."numero";
  RETURN NEW;
END
$$;

CREATE TRIGGER "clientes_asignar_numero"
  BEFORE INSERT ON "clientes"
  FOR EACH ROW EXECUTE FUNCTION "asignar_numero_cliente"();

-- El número va anotado en la tarjeta de papel: una vez asignado, no cambia.
CREATE FUNCTION "numero_cliente_inmutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'El número de cliente no se puede cambiar';
END
$$;

CREATE TRIGGER "clientes_numero_inmutable"
  BEFORE UPDATE OF "numero" ON "clientes"
  FOR EACH ROW
  WHEN (NEW."numero" IS DISTINCT FROM OLD."numero")
  EXECUTE FUNCTION "numero_cliente_inmutable"();

REVOKE ALL ON FUNCTION "asignar_numero_cliente"() FROM PUBLIC;
REVOKE ALL ON FUNCTION "numero_cliente_inmutable"() FROM PUBLIC;

-- ─── 2. Asistencias ────────────────────────────────────────────────────────

CREATE TABLE "asistencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "gimnasio_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "registrada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "registrada_por" UUID NOT NULL,
    "estado_al_entrar" TEXT NOT NULL,

    CONSTRAINT "asistencias_pkey" PRIMARY KEY ("id"),
    -- Los mismos valores que calcula la vista v_estado_clientes
    CONSTRAINT "asistencias_estado_al_entrar_chk"
      CHECK ("estado_al_entrar" IN ('ACTIVO', 'POR_VENCER', 'VENCIDO', 'SIN_MEMBRESIA'))
);

CREATE INDEX "asistencias_gimnasio_id_fecha_idx" ON "asistencias"("gimnasio_id", "fecha");

-- Una sola entrada por cliente y día, aunque lleguen dos clics a la vez
CREATE UNIQUE INDEX "asistencias_cliente_id_fecha_key" ON "asistencias"("cliente_id", "fecha");

ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_gimnasio_id_fkey" FOREIGN KEY ("gimnasio_id") REFERENCES "gimnasios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_registrada_por_fkey" FOREIGN KEY ("registrada_por") REFERENCES "perfiles_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── 3. Seguridad (ADR 0005) ───────────────────────────────────────────────

-- RLS sin políticas: solo la API (dueña de las tablas) ve filas
ALTER TABLE "asistencias" ENABLE ROW LEVEL SECURITY;

-- Los permisos por omisión ya se revocaron en 20261113033005; se repite para esta tabla por si acaso.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "asistencias" FROM anon, authenticated;
    REVOKE ALL ON FUNCTION "asignar_numero_cliente"() FROM anon, authenticated;
    REVOKE ALL ON FUNCTION "numero_cliente_inmutable"() FROM anon, authenticated;
  END IF;
END
$$;
