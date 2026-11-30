// Applique les scripts SQL complémentaires (prisma/sql) dans le bon ordre, après
// `prisma db push`. Chaque script peut être relancé sans erreur.
//
//   npm run db:setup        (prisma db push + ce script, base de DATABASE_URL)
//
// Base visée : DATABASE_URL (lu depuis .env via prisma/config ou l'environnement).

import "dotenv/config";
import { readFile } from "node:fs/promises";
import pg from "pg";

// Ordre important : les contraintes et le garde portent sur la table reservations.
const SCRIPTS = [
  "prisma/sql/reservations_checks.sql",
  "prisma/sql/add_total_amount_to_reservations.sql",
  "prisma/sql/add_reminder_sent_to_reservations.sql",
  "prisma/sql/add_payments_table.sql",
  "prisma/sql/reservation_overlap_guard.sql",
];

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL est requis (voir .env.example).");
  process.exit(1);
}

const client = new pg.Client({ connectionString });

try {
  await client.connect();
  for (const file of SCRIPTS) {
    await client.query(await readFile(file, "utf8"));
    console.log(`✓ ${file}`);
  }
  const { rows } = await client.query("SELECT buffer_minutes FROM reservation_settings WHERE id = 1");
  console.log(`Temps de battement appliqué par la base : ${rows[0]?.buffer_minutes} min`);
} catch (error) {
  console.error("Échec de l'application des scripts SQL :", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
