-- V1 baseline: users, roles, audit log, number sequence, Spring Session tables.

CREATE TABLE app_user (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username             text        NOT NULL UNIQUE,
    password_hash        text        NOT NULL,
    full_name            text        NOT NULL,
    active               boolean     NOT NULL DEFAULT true,
    must_change_password boolean     NOT NULL DEFAULT false,
    last_login_at        timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    created_by           bigint REFERENCES app_user (id),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    updated_by           bigint REFERENCES app_user (id),
    version              int         NOT NULL DEFAULT 0,
    CONSTRAINT app_user_username_normalized CHECK (username = lower(btrim(username)))
);

CREATE TABLE user_role (
    user_id bigint NOT NULL REFERENCES app_user (id),
    role    text   NOT NULL,
    PRIMARY KEY (user_id, role),
    CONSTRAINT user_role_role_valid CHECK (role IN ('SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'))
);

CREATE TABLE audit_log (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_type text        NOT NULL,
    entity_id   bigint      NOT NULL,
    action      text        NOT NULL,
    changed_by  bigint REFERENCES app_user (id),
    changed_at  timestamptz NOT NULL DEFAULT now(),
    before      jsonb,
    after       jsonb
);

CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id);
CREATE INDEX audit_log_changed_at_idx ON audit_log (changed_at);

CREATE TABLE number_sequence (
    prefix     text NOT NULL,
    seq_date   date NOT NULL,
    last_value int  NOT NULL,
    PRIMARY KEY (prefix, seq_date)
);

-- Spring Session JDBC schema, copied verbatim from
-- org/springframework/session/jdbc/schema-postgresql.sql in spring-session-jdbc 4.1.2
-- (the version managed by Spring Boot 4.1.3).
CREATE TABLE SPRING_SESSION (
	PRIMARY_ID CHAR(36) NOT NULL,
	SESSION_ID CHAR(36) NOT NULL,
	CREATION_TIME BIGINT NOT NULL,
	LAST_ACCESS_TIME BIGINT NOT NULL,
	MAX_INACTIVE_INTERVAL INT NOT NULL,
	EXPIRY_TIME BIGINT NOT NULL,
	PRINCIPAL_NAME VARCHAR(100),
	CONSTRAINT SPRING_SESSION_PK PRIMARY KEY (PRIMARY_ID)
);

CREATE UNIQUE INDEX SPRING_SESSION_IX1 ON SPRING_SESSION (SESSION_ID);
CREATE INDEX SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);

CREATE TABLE SPRING_SESSION_ATTRIBUTES (
	SESSION_PRIMARY_ID CHAR(36) NOT NULL,
	ATTRIBUTE_NAME VARCHAR(200) NOT NULL,
	ATTRIBUTE_BYTES BYTEA NOT NULL,
	CONSTRAINT SPRING_SESSION_ATTRIBUTES_PK PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
	CONSTRAINT SPRING_SESSION_ATTRIBUTES_FK FOREIGN KEY (SESSION_PRIMARY_ID) REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);
