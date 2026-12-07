-- OP-EVO-2026-12-07-02 §3: private decision rounds on an existing collaborative plan.
-- A round shortlists 2 to 8 plan items, collects yes/maybe/no answers per option plus optional practical
-- constraints, scores options deterministically and ends with one confirmed plan revision and a receipt.
-- Constraints are temporary: they are deleted when the round closes, is cancelled or confirmed, and when a
-- participant leaves, is removed or is blocked. No free-text reasons are stored anywhere. Additive only.

-- Optimistic concurrency for plan writes (bumped by item and decision writes).
ALTER TABLE plans ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;

-- Which invite link a member joined through, so revoking that link removes the access it granted.
ALTER TABLE plan_members ADD COLUMN IF NOT EXISTS invite_id uuid REFERENCES plan_invites(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS plan_members_invite ON plan_members(invite_id) WHERE invite_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS plan_decision_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  opened_by uuid REFERENCES users(id) ON DELETE SET NULL,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed', 'cancelled', 'confirmed')),
  deadline timestamptz NOT NULL,
  min_responses smallint NOT NULL DEFAULT 2,
  -- Budget answers are compared only with prices in this currency; other currencies stay unknown.
  currency text NOT NULL DEFAULT 'EUR' CHECK (length(currency) = 3),
  chosen_option_id uuid,
  confirm_key text,
  receipt jsonb,
  responded_frozen integer,
  eligible_frozen integer,
  -- Set when someone who had responded leaves the round (withdraws, leaves the plan, is removed or blocked).
  -- From then on totals, fit and requirement labels stay hidden for this round, so nobody can work out the
  -- departed person's answers by comparing totals before and after.
  aggregates_suppressed boolean NOT NULL DEFAULT false,
  closed_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE plan_decision_rounds ADD COLUMN IF NOT EXISTS aggregates_suppressed boolean NOT NULL DEFAULT false;
-- A decision needs at least two people; one person alone could otherwise confirm.
ALTER TABLE plan_decision_rounds DROP CONSTRAINT IF EXISTS plan_decision_rounds_min_responses_check;
ALTER TABLE plan_decision_rounds ADD CONSTRAINT plan_decision_rounds_min_responses_check CHECK (min_responses BETWEEN 2 AND 50);
CREATE UNIQUE INDEX IF NOT EXISTS plan_decision_rounds_one_open ON plan_decision_rounds(plan_id) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS plan_decision_rounds_plan ON plan_decision_rounds(plan_id, created_at DESC);
CREATE INDEX IF NOT EXISTS plan_decision_rounds_deadline ON plan_decision_rounds(deadline) WHERE state = 'open';

-- Shortlisted options. item_id becomes NULL when the item is removed from the plan (the option then shows as
-- unavailable). event_revision is the event revision at shortlist time, to show changes made afterwards.
-- *_frozen columns keep the option-level aggregates from the moment the round ends: individual answers and
-- constraints are deleted then, so a later departure cannot change (and reveal through) the final tallies.
CREATE TABLE IF NOT EXISTS plan_decision_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES plan_decision_rounds(id) ON DELETE CASCADE,
  item_id uuid REFERENCES plan_items(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('event', 'place')),
  ref_id uuid NOT NULL,
  event_revision integer,
  position smallint NOT NULL DEFAULT 0,
  fit_frozen boolean,
  affected_frozen text[],
  yes_frozen integer,
  maybe_frozen integer,
  no_frozen integer,
  UNIQUE (round_id, item_id)
);
CREATE INDEX IF NOT EXISTS plan_decision_options_round ON plan_decision_options(round_id, position);
-- Options are only deleted together with their round, so SET NULL never fires on a live confirmed round.
ALTER TABLE plan_decision_rounds DROP CONSTRAINT IF EXISTS plan_decision_rounds_chosen_option_fk;
ALTER TABLE plan_decision_rounds ADD CONSTRAINT plan_decision_rounds_chosen_option_fk FOREIGN KEY (chosen_option_id) REFERENCES plan_decision_options(id) ON DELETE SET NULL;

-- One row per participant who responded (answers can be edited until the round closes).
CREATE TABLE IF NOT EXISTS plan_decision_responses (
  round_id uuid NOT NULL REFERENCES plan_decision_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  responded_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (round_id, user_id)
);

CREATE TABLE IF NOT EXISTS plan_decision_answers (
  round_id uuid NOT NULL REFERENCES plan_decision_rounds(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES plan_decision_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice text NOT NULL CHECK (choice IN ('yes', 'maybe', 'no')),
  PRIMARY KEY (option_id, user_id)
);
CREATE INDEX IF NOT EXISTS plan_decision_answers_round ON plan_decision_answers(round_id, user_id);

-- Optional practical requirements. Never a reason, never free text. Deleted when the round ends.
CREATE TABLE IF NOT EXISTS plan_decision_constraints (
  round_id uuid NOT NULL REFERENCES plan_decision_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  earliest_start time,
  latest_end time,
  max_budget numeric(10, 2) CHECK (max_budget IS NULL OR max_budget >= 0),
  needs_step_free boolean NOT NULL DEFAULT false,
  PRIMARY KEY (round_id, user_id)
);

-- Leaving, removal, blocking (which deletes the membership) or declining drops a participant's decision data
-- and plan alert subscription everywhere, whatever code path made the change.
CREATE OR REPLACE FUNCTION plan_members_drop_decision_data() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pid uuid; uid uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN pid := OLD.plan_id; uid := OLD.user_id;
  ELSIF NEW.status <> 'accepted' AND OLD.status = 'accepted' THEN pid := NEW.plan_id; uid := NEW.user_id;
  ELSE RETURN NEW;
  END IF;
  -- A respondent leaving would let others subtract their answers from the totals: hide totals for the round.
  UPDATE plan_decision_rounds r SET aggregates_suppressed = true WHERE r.plan_id = pid AND r.state = 'open' AND NOT r.aggregates_suppressed
    AND EXISTS (SELECT 1 FROM plan_decision_responses x WHERE x.round_id = r.id AND x.user_id = uid);
  DELETE FROM plan_decision_constraints c USING plan_decision_rounds r WHERE c.round_id = r.id AND r.plan_id = pid AND c.user_id = uid;
  DELETE FROM plan_decision_answers a USING plan_decision_rounds r WHERE a.round_id = r.id AND r.plan_id = pid AND a.user_id = uid;
  DELETE FROM plan_decision_responses x USING plan_decision_rounds r WHERE x.round_id = r.id AND r.plan_id = pid AND x.user_id = uid;
  DELETE FROM plan_alert_subs WHERE plan_id = pid AND user_id = uid;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS plan_members_drop_decision_data ON plan_members;
CREATE TRIGGER plan_members_drop_decision_data AFTER DELETE OR UPDATE OF status ON plan_members
  FOR EACH ROW EXECUTE FUNCTION plan_members_drop_decision_data();
