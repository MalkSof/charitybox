-- Nombre con el que llega cada donación al MercadoPago de la institución (ej: "Pushke Anoji"),
-- para distinguirla del resto de sus cobros. Si está vacío se usa la alcancía y el nombre.
ALTER TABLE organizations ADD COLUMN payment_label TEXT;
