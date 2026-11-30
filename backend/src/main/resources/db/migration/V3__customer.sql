-- V3: customers and their delivery addresses (03 section 3).

CREATE SEQUENCE customer_code_seq;

CREATE TABLE customer (
    id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                  text          NOT NULL UNIQUE,
    name                  text          NOT NULL,
    contact_person        text,
    phone                 text,
    email                 text,
    office_address        text,
    tax_id                text,
    default_payment_term  text          NOT NULL,
    default_postpaid_days int,
    price_adjustment      numeric(12,4) NOT NULL DEFAULT 0,
    active                boolean       NOT NULL DEFAULT true,
    notes                 text,
    created_at            timestamptz   NOT NULL DEFAULT now(),
    created_by            bigint REFERENCES app_user (id),
    updated_at            timestamptz   NOT NULL DEFAULT now(),
    updated_by            bigint REFERENCES app_user (id),
    version               int           NOT NULL DEFAULT 0,
    CONSTRAINT customer_term_check CHECK (default_payment_term IN ('PREPAID', 'COD', 'POSTPAID')),
    CONSTRAINT customer_postpaid_days_check CHECK ((default_payment_term = 'POSTPAID') = (default_postpaid_days IS NOT NULL)),
    CONSTRAINT customer_postpaid_days_range CHECK (default_postpaid_days BETWEEN 1 AND 365)
);

CREATE INDEX customer_name_idx ON customer (lower(name));

CREATE TABLE customer_address (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id    bigint      NOT NULL REFERENCES customer (id),
    label          text        NOT NULL,
    address        text        NOT NULL,
    contact_person text,
    phone          text,
    active         boolean     NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    created_by     bigint REFERENCES app_user (id),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    updated_by     bigint REFERENCES app_user (id),
    version        int         NOT NULL DEFAULT 0
);

CREATE INDEX customer_address_customer_idx ON customer_address (customer_id);
