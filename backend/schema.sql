BEGIN;
CREATE TABLE IF NOT EXISTS ori_users (
  id uuid PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('member','admin')),
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ori_identities (
  provider text NOT NULL CHECK (provider IN ('apple','google')),
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES ori_users ON DELETE CASCADE,
  PRIMARY KEY (provider,subject)
);
CREATE TABLE IF NOT EXISTS ori_passkeys (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES ori_users ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ori_passkey_user ON ori_passkeys(user_id);
CREATE TABLE IF NOT EXISTS ori_sessions (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES ori_users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS ori_invites (
  digest text PRIMARY KEY,
  display_name text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS ori_flows (
  digest text PRIMARY KEY,
  data jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
CREATE INDEX IF NOT EXISTS ori_flow_expiry ON ori_flows(expires_at);
CREATE INDEX IF NOT EXISTS ori_session_expiry ON ori_sessions(expires_at);
COMMIT;
