-- Idioma de la institución ('es' o 'en'): el de sus textos por defecto y el de la versión principal de su
-- alcancía para los buscadores. Cada visitante la ve igual en el idioma que le corresponde.
ALTER TABLE organizations ADD COLUMN locale TEXT NOT NULL DEFAULT 'es';
