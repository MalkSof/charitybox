-- País y moneda principal de cada institución. Las que ya existen son de Argentina y siguen en pesos.
ALTER TABLE organizations ADD COLUMN country TEXT NOT NULL DEFAULT 'AR';
ALTER TABLE organizations ADD COLUMN currency TEXT NOT NULL DEFAULT 'ARS';

-- Stripe: clave restringida y secreto del webhook, Sensible, cifrados con AES-GCM.
ALTER TABLE organizations ADD COLUMN stripe_key_enc TEXT;
ALTER TABLE organizations ADD COLUMN stripe_webhook_id TEXT;
ALTER TABLE organizations ADD COLUMN stripe_webhook_secret_enc TEXT;
ALTER TABLE organizations ADD COLUMN stripe_currency TEXT;
ALTER TABLE organizations ADD COLUMN stripe_livemode INTEGER;
ALTER TABLE organizations ADD COLUMN stripe_connected_at TEXT;

ALTER TABLE donations ADD COLUMN provider TEXT NOT NULL DEFAULT 'mercadopago';
ALTER TABLE donations ADD COLUMN stripe_session_id TEXT;
ALTER TABLE donations ADD COLUMN stripe_payment_id TEXT;
CREATE INDEX donations_stripe_payment ON donations(stripe_payment_id) WHERE stripe_payment_id IS NOT NULL;
