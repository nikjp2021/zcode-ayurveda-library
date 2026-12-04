-- 003 — AI-drafted findings on pins.
--
-- The pin already carries a curator-written headline and impact. `findings` is
-- a third block: what the record actually reports, drafted by the same retrieval
-- GOAL-Chat uses. An editor reviews it by editing the text or ticking the box,
-- and only reviewed pins carry the tag on the public card. Drafts publish as
-- drafts — there is no hidden state to get stuck in.
ALTER TABLE pins ADD COLUMN findings TEXT;
ALTER TABLE pins ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pins ADD COLUMN reviewed_by TEXT;
ALTER TABLE pins ADD COLUMN reviewed_at TEXT;
