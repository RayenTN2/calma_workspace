// Données de démonstration du sprint (S2-T16).
//
//   npm run seed:demo
//
// Crée (ou recrée) sur la base DATABASE_URL :
//   - un compte vérifié par rôle et par profil utile à la démo ;
//   - les salles et équipements du centre ;
//   - les réservations d'AUJOURD'HUI et de demain (heure de Tunis), payées ou non,
//     dont une annulée : la démo est donc la même quel que soit le jour où on la lance.
// Les comptes de démo utilisent le domaine réservé @calma-demo.test. Relancer le
// script remet leurs réservations à zéro sans toucher aux autres données.

import "dotenv/config";
import bcrypt from "bcryptjs";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL est requis (voir .env.example).");
  process.exit(1);
}

// Mot de passe commun des comptes de démo (valeur de test, jamais un vrai mot de passe).
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "Calma-Demo-2026";
const DOMAIN = "calma-demo.test";

const ACCOUNTS = [
  { key: "sarra", firstName: "Sarra", lastName: "Ben Ali", profileType: "STUDENT", role: "USER" },
  { key: "karim", firstName: "Karim", lastName: "Trabelsi", profileType: "ENTREPRENEUR", role: "USER" },
  { key: "yassine", firstName: "Yassine", lastName: "Haddad", profileType: "PUPIL", role: "USER" },
  { key: "gerant", firstName: "Leila", lastName: "Mansour", profileType: "PERSONNEL", role: "GERANT" },
  { key: "paiement", firstName: "Omar", lastName: "Jaziri", profileType: "PERSONNEL", role: "AGENT_PAIEMENT" },
  { key: "accueil", firstName: "Nour", lastName: "Kefi", profileType: "PERSONNEL", role: "AGENT_SUIVI" },
];

const EQUIPMENT = ["Wifi", "Projecteur", "Tableau"];

const ROOMS = [
  { key: "calmeA", name: "Bureau Calme A", capacity: 2, roomType: "INDIVIDUAL", equipment: ["Wifi"] },
  { key: "calmeB", name: "Bureau Calme B", capacity: 1, roomType: "INDIVIDUAL", equipment: ["Wifi"] },
  { key: "atlas", name: "Salle de Réunion Atlas", capacity: 8, roomType: "MEETING", equipment: ["Wifi", "Projecteur", "Tableau"] },
  { key: "oasis", name: "Salle de Formation Oasis", capacity: 20, roomType: "TRAINING", equipment: ["Wifi", "Projecteur", "Tableau"] },
];

// Tarifs par défaut (src/features/reservations/pricing.config.js).
const HOURLY = { INDIVIDUAL: 10, MEETING: 25, TRAINING: 25 };

// Jour au centre (Tunis, UTC+1 sans heure d'été).
function centerDay(offsetDays = 0) {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

const at = (day, time) => new Date(`${day}T${time}:00+01:00`);

const today = centerDay(0);
const tomorrow = centerDay(1);

const RESERVATIONS = [
  { user: "karim", room: "atlas", purpose: "MEETING", day: today, start: "09:00", end: "10:30", participants: 5, paid: "CASH" },
  { user: "sarra", room: "calmeA", purpose: "PERSONAL_REVISION", day: today, start: "11:00", end: "13:00", participants: 1, paid: null },
  { user: "sarra", room: "atlas", purpose: "MEETING", day: today, start: "13:00", end: "14:00", participants: 3, cancelled: true },
  { user: "karim", room: "oasis", purpose: "GROUP_TRAINING", day: today, start: "14:00", end: "17:00", participants: 12, paid: "CARD" },
  { user: "sarra", room: "atlas", purpose: "MEETING", day: today, start: "17:00", end: "18:00", participants: 4, paid: null },
  { user: "karim", room: "atlas", purpose: "MEETING", day: tomorrow, start: "10:00", end: "12:00", participants: 6, paid: null },
];

const client = new pg.Client({ connectionString });

async function upsertAccount(account, passwordHash) {
  const { rows } = await client.query(
    `INSERT INTO users (id, first_name, last_name, email, password_hash, profile_type, email_verified, role)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, $6)
     ON CONFLICT (email) DO UPDATE SET
       first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name,
       password_hash = EXCLUDED.password_hash, profile_type = EXCLUDED.profile_type,
       email_verified = true, role = EXCLUDED.role, updated_at = now()
     RETURNING id`,
    [account.firstName, account.lastName, `${account.key}@${DOMAIN}`, passwordHash, account.profileType, account.role],
  );
  return rows[0].id;
}

async function upsertRoom(room, equipmentIds) {
  const { rows } = await client.query(
    `INSERT INTO rooms (name, capacity, room_type, is_active) VALUES ($1, $2, $3, true)
     ON CONFLICT (name) DO UPDATE SET capacity = EXCLUDED.capacity, room_type = EXCLUDED.room_type, is_active = true
     RETURNING id`,
    [room.name, room.capacity, room.roomType],
  );
  for (const name of room.equipment) {
    await client.query(
      `INSERT INTO room_equipment (room_id, equipment_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [rows[0].id, equipmentIds[name]],
    );
  }
  return rows[0].id;
}

try {
  await client.connect();
  await client.query("BEGIN");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const userIds = {};
  for (const account of ACCOUNTS) userIds[account.key] = await upsertAccount(account, passwordHash);

  const equipmentIds = {};
  for (const name of EQUIPMENT) {
    const { rows } = await client.query(
      `INSERT INTO equipment (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [name],
    );
    equipmentIds[name] = rows[0].id;
  }

  const roomIds = {};
  const roomTypes = {};
  for (const room of ROOMS) {
    roomIds[room.key] = await upsertRoom(room, equipmentIds);
    roomTypes[room.key] = room.roomType;
  }

  // Remise à zéro des réservations des comptes de démo uniquement (paiements en cascade).
  await client.query(`DELETE FROM reservations WHERE user_id = ANY($1::uuid[])`, [Object.values(userIds)]);

  let receipt = 1;
  for (const r of RESERVATIONS) {
    const startAt = at(r.day, r.start);
    const endAt = at(r.day, r.end);
    const hours = (endAt - startAt) / 3_600_000;
    const amount = Math.round(hours * HOURLY[roomTypes[r.room]] * 100) / 100;
    const status = r.cancelled ? "CANCELLED" : r.paid ? "CONFIRMED" : "PENDING_PAYMENT";

    const { rows } = await client.query(
      `INSERT INTO reservations (user_id, room_id, purpose, status, start_at, end_at, participants, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [userIds[r.user], roomIds[r.room], r.purpose, status, startAt, endAt, r.participants, amount],
    );

    if (r.paid) {
      await client.query(
        `INSERT INTO payments (reservation_id, agent_id, amount, method, receipt_number, paid_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [rows[0].id, userIds.paiement, amount, r.paid, `REC-DEMO-${today.replaceAll("-", "")}-${receipt++}`, startAt],
      );
    }
  }

  await client.query("COMMIT");

  console.log(`Données de démonstration prêtes (aujourd'hui = ${today}, heure de Tunis).`);
  console.log(`Mot de passe de tous les comptes : ${DEMO_PASSWORD}`);
  console.table(
    ACCOUNTS.map((a) => ({ email: `${a.key}@${DOMAIN}`, rôle: a.role, profil: a.profileType })),
  );
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Échec du chargement des données de démonstration :", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
