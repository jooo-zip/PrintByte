CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND name = trim(name)),
    email TEXT NOT NULL UNIQUE CHECK (length(email) > 0 AND email = lower(trim(email))),
    password_hash TEXT NOT NULL CHECK (length(password_hash) = 60),
    role TEXT NOT NULL CHECK (role IN ('customer', 'staff', 'owner')),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at) AND created_at IS NOT NULL)
) STRICT;

CREATE TABLE pricing_rates (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('paper', 'binding')),
    paper_size TEXT CHECK (paper_size IN ('short', 'a4', 'long')),
    color_mode TEXT CHECK (color_mode IN ('bw', 'color')),
    binding_type TEXT CHECK (binding_type IN ('none', 'soft', 'hard')),
    amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 0 AND 9007199254740991),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    updated_at TEXT NOT NULL CHECK (updated_at IS strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) AND updated_at IS NOT NULL),
    CHECK ((kind = 'paper' AND paper_size IS NOT NULL AND color_mode IS NOT NULL AND binding_type IS NULL)
        OR (kind = 'binding' AND paper_size IS NULL AND color_mode IS NULL AND binding_type IS NOT NULL))
) STRICT;

CREATE UNIQUE INDEX unique_paper_rate ON pricing_rates(paper_size, color_mode) WHERE kind = 'paper';
CREATE UNIQUE INDEX unique_binding_rate ON pricing_rates(binding_type) WHERE kind = 'binding';

CREATE TABLE job_orders (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    filename TEXT NOT NULL CHECK (length(filename) BETWEEN 1 AND 255 AND filename = trim(filename)),
    paper_size TEXT NOT NULL CHECK (paper_size IN ('short', 'a4', 'long')),
    color_mode TEXT NOT NULL CHECK (color_mode IN ('bw', 'color')),
    pages INTEGER NOT NULL CHECK (pages BETWEEN 1 AND 1000),
    copies INTEGER NOT NULL CHECK (copies BETWEEN 1 AND 100),
    binding_type TEXT NOT NULL CHECK (binding_type IN ('none', 'soft', 'hard')),
    paper_rate_centavos INTEGER NOT NULL CHECK (paper_rate_centavos BETWEEN 0 AND 9007199254740991),
    binding_rate_centavos INTEGER NOT NULL CHECK (binding_rate_centavos BETWEEN 0 AND 9007199254740991),
    total_centavos INTEGER NOT NULL CHECK (total_centavos BETWEEN 0 AND 9007199254740991),
    status TEXT NOT NULL CHECK (status IN ('awaiting_payment', 'queued', 'printing', 'ready', 'completed', 'cancelled')),
    created_at TEXT NOT NULL CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at) AND created_at IS NOT NULL),
    updated_at TEXT NOT NULL CHECK (updated_at IS strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) AND updated_at IS NOT NULL),
    paid_at TEXT CHECK (paid_at IS strftime('%Y-%m-%dT%H:%M:%fZ', paid_at)),
    claim_code TEXT UNIQUE CHECK (length(claim_code) > 0),
    claimed_at TEXT CHECK (claimed_at IS strftime('%Y-%m-%dT%H:%M:%fZ', claimed_at)),
    CHECK (total_centavos = (paper_rate_centavos * pages + binding_rate_centavos) * copies),
    CHECK ((paid_at IS NOT NULL) = (status IN ('queued', 'printing', 'ready', 'completed'))),
    CHECK ((claim_code IS NOT NULL) = (status = 'ready')),
    CHECK ((claimed_at IS NOT NULL) = (status = 'completed')),
    CHECK (updated_at >= created_at AND (paid_at IS NULL OR paid_at BETWEEN created_at AND updated_at)
        AND (claimed_at IS NULL OR claimed_at BETWEEN paid_at AND updated_at))
) STRICT;

CREATE INDEX customer_orders ON job_orders(customer_id, id);
CREATE INDEX paid_queue ON job_orders(status, paid_at, id);

CREATE TRIGGER require_customer BEFORE INSERT ON job_orders
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.customer_id AND role = 'customer' AND active = 1)
BEGIN
    SELECT RAISE(ABORT, 'An active customer is required');
END;

CREATE TRIGGER preserve_order_owner BEFORE UPDATE OF customer_id ON job_orders
WHEN NEW.customer_id <> OLD.customer_id
BEGIN
    SELECT RAISE(ABORT, 'Order ownership cannot change');
END;

CREATE TRIGGER preserve_paid_order BEFORE DELETE ON job_orders
WHEN OLD.paid_at IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'Paid orders must be retained');
END;

CREATE TABLE payments (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES job_orders(id) ON DELETE RESTRICT,
    attempt_ref TEXT NOT NULL UNIQUE CHECK (length(attempt_ref) > 0),
    provider_ref TEXT UNIQUE CHECK (length(provider_ref) > 0),
    status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
    amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 0 AND 9007199254740991),
    currency TEXT NOT NULL CHECK (currency = 'PHP'),
    source TEXT NOT NULL CHECK (source IN ('seed', 'provider')),
    checkout_url TEXT,
    created_at TEXT NOT NULL CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at) AND created_at IS NOT NULL),
    updated_at TEXT NOT NULL CHECK (updated_at IS strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) AND updated_at IS NOT NULL),
    paid_at TEXT CHECK (paid_at IS strftime('%Y-%m-%dT%H:%M:%fZ', paid_at)),
    CHECK ((paid_at IS NOT NULL) = (status = 'paid')),
    CHECK (source <> 'seed' OR (provider_ref IS NULL AND checkout_url IS NULL)),
    CHECK (source <> 'provider' OR status <> 'paid' OR provider_ref IS NOT NULL),
    CHECK (updated_at >= created_at AND (paid_at IS NULL OR paid_at BETWEEN created_at AND updated_at))
) STRICT;

CREATE UNIQUE INDEX one_open_or_paid ON payments(order_id) WHERE status IN ('pending', 'paid');
CREATE INDEX attempt_history ON payments(order_id, id);
CREATE INDEX paid_sales ON payments(source, paid_at) WHERE status = 'paid';

CREATE TRIGGER match_attempt_amount BEFORE INSERT ON payments
WHEN NEW.amount_centavos <> (SELECT total_centavos FROM job_orders WHERE id = NEW.order_id)
BEGIN
    SELECT RAISE(ABORT, 'Attempt amount differs from order snapshot');
END;

CREATE TRIGGER preserve_attempt_terms BEFORE UPDATE OF amount_centavos, order_id, source, currency, attempt_ref ON payments
WHEN OLD.amount_centavos <> NEW.amount_centavos OR OLD.order_id <> NEW.order_id
    OR OLD.source <> NEW.source OR OLD.currency <> NEW.currency OR OLD.attempt_ref <> NEW.attempt_ref
BEGIN
    SELECT RAISE(ABORT, 'Attempt identity and amount are immutable');
END;

CREATE TRIGGER preserve_payment_history BEFORE DELETE ON payments
BEGIN
    SELECT RAISE(ABORT, 'Payment history must be retained');
END;

CREATE TRIGGER preserve_terminal_attempt BEFORE UPDATE ON payments
WHEN OLD.status IN ('paid', 'failed', 'cancelled') AND
    (OLD.status <> NEW.status OR OLD.paid_at IS NOT NEW.paid_at OR OLD.provider_ref IS NOT NEW.provider_ref)
BEGIN
    SELECT RAISE(ABORT, 'Terminal payment evidence cannot change');
END;

CREATE TABLE sessions (
    sid TEXT PRIMARY KEY CHECK (length(sid) > 0),
    user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
    data_json TEXT NOT NULL CHECK (json_valid(data_json) AND json_type(data_json) = 'object'),
    expires_at TEXT NOT NULL CHECK (expires_at IS strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) AND expires_at IS NOT NULL)
) STRICT;

CREATE INDEX sessions_by_user ON sessions(user_id);
CREATE INDEX sessions_by_expiry ON sessions(expires_at);
