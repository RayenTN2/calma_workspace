-- Contraintes que Prisma ne sait pas exprimer (US-04, S1-T17).
-- À exécuter une fois la table "reservations" créée. Le script peut être relancé.
ALTER TABLE reservations
  DROP CONSTRAINT IF EXISTS reservations_end_after_start,
  DROP CONSTRAINT IF EXISTS reservations_participants_positive;

ALTER TABLE reservations
  ADD CONSTRAINT reservations_end_after_start CHECK (end_at > start_at),
  ADD CONSTRAINT reservations_participants_positive CHECK (participants > 0);
