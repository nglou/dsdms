-- V5: price review after fuel receipts (D32, D33) and application settings (oversell tolerance).

CREATE TABLE price_review (
    id                         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    opened_at                  timestamptz   NOT NULL,
    opened_by_movement_id      bigint        NOT NULL REFERENCES stock_movement (id),
    base_price_at_open         numeric(12,4),
    avg_cost_before            numeric(12,4),
    old_price_litres_start     int           NOT NULL CHECK (old_price_litres_start >= 0),
    old_price_litres_remaining int           NOT NULL,
    uncosted_litres            int           NOT NULL DEFAULT 0,
    closed_at                  timestamptz,
    closed_by                  bigint REFERENCES app_user (id),
    close_action               text,
    created_at                 timestamptz   NOT NULL DEFAULT now(),
    created_by                 bigint REFERENCES app_user (id),
    updated_at                 timestamptz   NOT NULL DEFAULT now(),
    updated_by                 bigint REFERENCES app_user (id),
    version                    int           NOT NULL DEFAULT 0,
    CONSTRAINT price_review_remaining_range CHECK (old_price_litres_remaining BETWEEN 0 AND old_price_litres_start),
    CONSTRAINT price_review_close_action_check CHECK (close_action IN ('PRICE_SET', 'KEPT'))
);

-- At most one review is open at a time.
CREATE UNIQUE INDEX price_review_one_open ON price_review ((true)) WHERE closed_at IS NULL;

CREATE TABLE app_setting (
    key        text PRIMARY KEY,
    value      text        NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by bigint REFERENCES app_user (id),
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by bigint REFERENCES app_user (id),
    version    int         NOT NULL DEFAULT 0
);

INSERT INTO app_setting (key, value) VALUES ('oversell_tolerance_litres', '0');
