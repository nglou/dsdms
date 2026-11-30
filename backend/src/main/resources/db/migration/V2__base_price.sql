-- V2: base price timeline (D34). Each row is a change in force from effective_from until the next one.

CREATE TABLE base_price (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    effective_from timestamptz   NOT NULL,
    base_price     numeric(12,4) NOT NULL,
    notes          text,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    created_by     bigint REFERENCES app_user (id),
    updated_at     timestamptz   NOT NULL DEFAULT now(),
    updated_by     bigint REFERENCES app_user (id),
    version        int           NOT NULL DEFAULT 0,
    CONSTRAINT base_price_effective_from_key UNIQUE (effective_from),
    CONSTRAINT base_price_positive CHECK (base_price > 0)
);

CREATE INDEX base_price_effective_from_idx ON base_price (effective_from);
