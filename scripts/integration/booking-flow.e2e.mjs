// Vérification d'intégration du parcours « recherche → réservation » (S2-T16).
//
// Teste l'application réelle, de bout en bout : serveur Next.js en marche, vraie
// connexion (/api/auth/login, cookies JWT), Prisma et PostgreSQL. Aucun mock.
//
// Prérequis (détails dans docs/INTEGRATION.md) :
//   1. une base PostgreSQL de TEST, avec le schéma Prisma et les scripts prisma/sql ;
//   2. l'application démarrée sur cette base (npm run build && npm start) ;
//   3. DATABASE_URL_TEST = cette base, BASE_URL = l'adresse de l'application.
//
// Lancement :  npm run test:integration
//
// Les utilisateurs, salles et réservations créés portent un suffixe unique et sont
// supprimés à la fin, même en cas d'échec.

import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const DATABASE_URL = process.env.DATABASE_URL_TEST;

if (!DATABASE_URL) {
  console.error("DATABASE_URL_TEST est requis (base de TEST, jamais la base de démonstration).");
  process.exit(1);
}

// Jour loin dans le futur : aucune donnée existante ne peut interférer.
const DAY = "2031-03-10";
const SUFFIX = randomUUID().slice(0, 8);
const PASSWORD = `Integration-${SUFFIX}!`;

const db = new pg.Pool({ connectionString: DATABASE_URL });
const created = { userIds: [], roomIds: [], equipmentIds: [] };
const sessions = new Map();
const users = {};
const rooms = {};

// ---------- préparation des données ----------

async function createUser(key, profileType = "ENTREPRENEUR") {
  const email = `${key}-${SUFFIX}@integration.test`;
  const { rows } = await db.query(
    `INSERT INTO users (id, first_name, last_name, email, password_hash, profile_type, email_verified, role)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, 'USER') RETURNING id, email`,
    [key, `Integration-${SUFFIX}`, email, await bcrypt.hash(PASSWORD, 10), profileType],
  );
  created.userIds.push(rows[0].id);
  users[key] = rows[0];
}

async function createRoom(key, capacity, roomType, equipmentIds = []) {
  const { rows } = await db.query(
    `INSERT INTO rooms (name, capacity, room_type, is_active) VALUES ($1, $2, $3, true) RETURNING id, name`,
    [`IT ${key} ${SUFFIX}`, capacity, roomType],
  );
  for (const equipmentId of equipmentIds) {
    await db.query(`INSERT INTO room_equipment (room_id, equipment_id) VALUES ($1, $2)`, [rows[0].id, equipmentId]);
  }
  created.roomIds.push(rows[0].id);
  rooms[key] = rows[0];
}

async function cleanup() {
  await db.query(`DELETE FROM reservations WHERE room_id = ANY($1::uuid[])`, [created.roomIds]);
  await db.query(`DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])`, [created.userIds]);
  await db.query(`DELETE FROM room_equipment WHERE room_id = ANY($1::uuid[])`, [created.roomIds]);
  await db.query(`DELETE FROM rooms WHERE id = ANY($1::uuid[])`, [created.roomIds]);
  await db.query(`DELETE FROM equipment WHERE id = ANY($1::uuid[])`, [created.equipmentIds]);
  await db.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [created.userIds]);
}

// ---------- appels HTTP ----------

async function login(key) {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: users[key].email, password: PASSWORD }),
  });
  assert.equal(response.status, 200, `connexion de ${key} : ${response.status}`);
  const accessCookie = response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .find((cookie) => cookie.startsWith("accessToken="));
  assert.ok(accessCookie, "cookie accessToken absent après connexion");
  sessions.set(key, accessCookie);
}

function authHeaders(key) {
  return key ? { cookie: sessions.get(key) } : {};
}

async function search(key, params) {
  const query = new URLSearchParams({ date: DAY, purpose: "MEETING", ...params });
  const response = await fetch(`${BASE_URL}/api/rooms/availability?${query}`, { headers: authHeaders(key) });
  const body = await response.json();
  return { status: response.status, body, names: (body.rooms ?? []).map((room) => room.name) };
}

async function book(key, payload) {
  const response = await fetch(`${BASE_URL}/api/reservations`, {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders(key) },
    body: JSON.stringify({ date: DAY, purpose: "MEETING", participants: 4, roomId: rooms.atlas.id, ...payload }),
  });
  return { status: response.status, body: await response.json() };
}

async function cancel(key, id) {
  const response = await fetch(`${BASE_URL}/api/reservations/${id}`, {
    method: "DELETE",
    headers: authHeaders(key),
  });
  return { status: response.status, body: await response.json() };
}

async function countReservations(roomKey) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM reservations WHERE room_id = $1 AND status <> 'CANCELLED'`,
    [rooms[roomKey].id],
  );
  return rows[0].n;
}

// ---------- scénarios ----------

describe(`Parcours recherche → réservation (${BASE_URL})`, () => {
  before(async () => {
    const health = await fetch(`${BASE_URL}/login`).catch(() => null);
    assert.ok(health?.ok, `l'application ne répond pas sur ${BASE_URL}`);

    const { rows } = await db.query(`INSERT INTO equipment (name) VALUES ($1) RETURNING id`, [`Projecteur ${SUFFIX}`]);
    created.equipmentIds.push(rows[0].id);

    await createUser("alice");
    await createUser("bob");
    await createUser("eleve", "PUPIL");
    await createRoom("atlas", 8, "MEETING", [rows[0].id]);
    await createRoom("calme", 2, "INDIVIDUAL");

    for (const key of Object.keys(users)) await login(key);
  });

  after(async () => {
    await cleanup();
    await db.end();
  });

  beforeEach(async () => {
    await db.query(`DELETE FROM reservations WHERE room_id = ANY($1::uuid[])`, [created.roomIds]);
  });

  test("accès refusé sans session (recherche et réservation)", async () => {
    assert.equal((await search(null, { startTime: "10:00", endTime: "12:00", participants: "4" })).status, 401);
    assert.equal((await book(null, { startTime: "10:00", endTime: "12:00" })).status, 401);
  });

  test("parcours complet : rechercher, réserver, la salle disparaît de la recherche", async () => {
    const before = await search("alice", {
      startTime: "10:00",
      endTime: "12:00",
      participants: "4",
      equipment: `Projecteur ${SUFFIX}`,
    });
    assert.equal(before.status, 200);
    assert.ok(before.names.includes(rooms.atlas.name), "Atlas devrait être proposée");
    assert.ok(!before.names.includes(rooms.calme.name), "Calme ne correspond pas au type/équipement");

    const booking = await book("alice", { startTime: "10:00", endTime: "12:00" });
    assert.equal(booking.status, 201, JSON.stringify(booking.body));
    assert.equal(booking.body.reservation.status, "PENDING_PAYMENT");
    assert.equal(booking.body.reservation.roomId, rooms.atlas.id);
    assert.ok(Number(booking.body.reservation.totalAmount) > 0, "le montant doit être calculé");

    // 10:00 à Tunis = 09:00 UTC.
    const { rows } = await db.query(`SELECT start_at, end_at FROM reservations WHERE id = $1`, [booking.body.reservation.id]);
    assert.equal(rows[0].start_at.toISOString(), `${DAY}T09:00:00.000Z`);
    assert.equal(rows[0].end_at.toISOString(), `${DAY}T11:00:00.000Z`);

    const after = await search("bob", { startTime: "10:30", endTime: "11:30", participants: "2" });
    assert.ok(!after.names.includes(rooms.atlas.name), "Atlas ne doit plus être proposée");
  });

  test("temps de battement : même règle à la recherche et à la réservation", async () => {
    assert.equal((await book("alice", { startTime: "10:00", endTime: "12:00" })).status, 201);

    const tooEarly = await search("bob", { startTime: "12:10", endTime: "13:00", participants: "2" });
    assert.ok(!tooEarly.names.includes(rooms.atlas.name), "12:10 viole le battement : salle non proposée");
    const rejected = await book("bob", { startTime: "12:10", endTime: "13:00", participants: 2 });
    assert.equal(rejected.status, 409);

    const justAfter = await search("bob", { startTime: "12:15", endTime: "13:00", participants: "2" });
    assert.ok(justAfter.names.includes(rooms.atlas.name), "12:15 respecte le battement : salle proposée");
    assert.equal((await book("bob", { startTime: "12:15", endTime: "13:00", participants: 2 })).status, 201);
  });

  test("capacité : salle trop petite non proposée, réservation refusée, égalité acceptée", async () => {
    const tooMany = await search("alice", { startTime: "14:00", endTime: "15:00", participants: "9" });
    assert.ok(!tooMany.names.includes(rooms.atlas.name));
    assert.equal((await book("alice", { startTime: "14:00", endTime: "15:00", participants: 9 })).status, 400);
    assert.equal((await book("alice", { startTime: "14:00", endTime: "15:00", participants: 8 })).status, 201);
  });

  test("durée maximale et type de salle incompatible : refusés", async () => {
    assert.equal((await book("alice", { startTime: "08:00", endTime: "12:30" })).status, 400);
    assert.equal(
      (await book("alice", { roomId: rooms.calme.id, startTime: "09:00", endTime: "10:00", participants: 1 })).status,
      400,
    );
  });

  test("annulation : seul l'auteur annule, et le créneau redevient disponible", async () => {
    const booking = await book("alice", { startTime: "16:00", endTime: "17:00" });
    assert.equal(booking.status, 201);
    const id = booking.body.reservation.id;

    assert.equal((await cancel("bob", id)).status, 403);
    assert.equal((await cancel("alice", id)).status, 200);

    const again = await search("bob", { startTime: "16:00", endTime: "17:00", participants: "2" });
    assert.ok(again.names.includes(rooms.atlas.name));
    assert.equal((await book("bob", { startTime: "16:00", endTime: "17:00", participants: 2 })).status, 201);
  });

  test("un élève sans autorisation parentale validée ne peut pas réserver", async () => {
    const response = await book("eleve", { startTime: "09:00", endTime: "10:00", participants: 1 });
    assert.equal(response.status, 403);
  });

  test("deux demandes simultanées sur le même créneau : une seule réussit, l'autre 409", async () => {
    const results = await Promise.all([
      book("alice", { startTime: "18:00", endTime: "19:00" }),
      book("bob", { startTime: "18:00", endTime: "19:00" }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409], JSON.stringify(results.map((r) => r.body)));
    assert.equal(await countReservations("atlas"), 1);
  });

  test("deux demandes simultanées qui violent le battement : une seule réussit", async () => {
    const results = await Promise.all([
      book("alice", { startTime: "18:00", endTime: "19:00" }),
      book("bob", { startTime: "19:05", endTime: "20:00" }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409], JSON.stringify(results.map((r) => r.body)));
    assert.equal(await countReservations("atlas"), 1);
  });
});
