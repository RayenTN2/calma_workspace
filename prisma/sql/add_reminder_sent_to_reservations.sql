-- Notification de rappel de réservation
-- Ajout de la colonne reminder_sent_at pour éviter d'envoyer plusieurs rappels
-- pour la même réservation (un rappel envoyé avant le créneau).
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ(6);
