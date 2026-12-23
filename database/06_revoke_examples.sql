-- Run as CARRENTAL_OWNER after 05_grants.sql.
-- Safe live demonstration: CARRENTAL_PRIV_DEMO_ROLE is unassigned to every
-- login. The temporary grant/revoke below cannot change app/read/audit access.
-- Final state: the demo role has no object privileges.

PROMPT Demonstrating a temporary SELECT grant and its revocation on an unused role.
GRANT SELECT ON CATEGORIES TO CARRENTAL_PRIV_DEMO_ROLE;
REVOKE SELECT ON CATEGORIES FROM CARRENTAL_PRIV_DEMO_ROLE;

PROMPT Demonstration complete. Verify that no CATEGORIES privilege remains for CARRENTAL_PRIV_DEMO_ROLE.
