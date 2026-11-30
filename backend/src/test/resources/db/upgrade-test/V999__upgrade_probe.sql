-- Test-only migration used by UpgradeKeepsDataIT and the manual image-level upgrade check.
-- It is never shipped: it lives under src/test/resources only.
ALTER TABLE app_user ADD COLUMN upgrade_probe text;

CREATE TABLE upgrade_probe (
    id int
);
