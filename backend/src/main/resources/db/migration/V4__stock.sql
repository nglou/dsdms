-- V4: stock level (one counter row) and the stock movement log (D31-D33).

CREATE TABLE stock_level (
    id        smallint      PRIMARY KEY CHECK (id = 1),
    on_hand   int           NOT NULL,
    committed int           NOT NULL CHECK (committed >= 0),
    avg_cost  numeric(12,4) CHECK (avg_cost > 0),
    version   int           NOT NULL DEFAULT 0
);

INSERT INTO stock_level (id, on_hand, committed, avg_cost) VALUES (1, 0, 0, NULL);

CREATE TABLE stock_movement (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    movement_type   text          NOT NULL,
    on_hand_delta   int           NOT NULL,
    committed_delta int           NOT NULL,
    order_id        bigint,
    reference       text,
    reason          text,
    notes           text,
    receipt_mode    text,
    purchase_price  numeric(12,4),
    pickup_cost     numeric(12,4),
    landed_cost     numeric(12,4),
    avg_cost_after  numeric(12,4),
    on_hand_after   int           NOT NULL,
    committed_after int           NOT NULL,
    created_at      timestamptz   NOT NULL DEFAULT now(),
    created_by      bigint REFERENCES app_user (id),
    CONSTRAINT stock_movement_type_check CHECK (movement_type IN
        ('RECEIPT', 'ADJUSTMENT', 'COMMIT', 'RELEASE', 'DELIVERY', 'DELIVERY_REVERSAL', 'COST_RESET')),
    CONSTRAINT stock_movement_mode_check CHECK (receipt_mode IN ('DELIVERED', 'PICKED_UP')),
    CONSTRAINT stock_movement_receipt_mode CHECK ((movement_type = 'RECEIPT') = (receipt_mode IS NOT NULL)),
    CONSTRAINT stock_movement_receipt_price CHECK ((movement_type = 'RECEIPT') = (purchase_price IS NOT NULL)),
    CONSTRAINT stock_movement_receipt_landed CHECK ((movement_type = 'RECEIPT') = (landed_cost IS NOT NULL)),
    CONSTRAINT stock_movement_cost_reset CHECK (movement_type <> 'COST_RESET'
        OR (on_hand_delta = 0 AND committed_delta = 0 AND reason IS NOT NULL AND avg_cost_after IS NOT NULL))
);

CREATE INDEX stock_movement_created_at_idx ON stock_movement (created_at);
CREATE INDEX stock_movement_order_id_idx ON stock_movement (order_id);
