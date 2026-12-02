"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  DoorOpen,
  FileCheck2,
  RefreshCw,
  Users,
} from "lucide-react";

import Brand from "@/components/Brand";
import LogoutButton from "@/components/auth/LogoutButton";
import { TIME_STATUS_LABELS } from "@/features/planning/config";
import {
  computeRoomOccupancy,
  countByTimeStatus,
  filterByTimeStatus,
  getCenterDateKey,
  getTimeStatus,
  shiftDateKey,
} from "@/features/planning/utils/planning-day";

const TIME_ZONE = "Africa/Tunis";

export const PLANNING_MESSAGES = Object.freeze({
  loadError: "Impossible de charger le planning.",
  network: "Impossible de joindre le serveur. Vérifiez votre connexion.",
  empty: "Aucune réservation pour cette journée.",
  emptyFilter: "Aucune réservation ne correspond à ce filtre.",
});

const FILTER_TABS = [
  { key: "ALL", label: "Toutes" },
  { key: "UPCOMING", label: "À venir" },
  { key: "IN_PROGRESS", label: "En cours" },
  { key: "FINISHED", label: "Terminées" },
  { key: "CANCELLED", label: "Annulées" },
];

const TIME_STATUS_STYLES = {
  UPCOMING: "border-[#c9d7e8] bg-[#eef3fa] text-[#2f4f7a]",
  IN_PROGRESS: "border-[#b9d6c4] bg-[#e6f1e9] text-[#245641]",
  FINISHED: "border-[#dde4de] bg-[#f4f7f4] text-[#6b7a72]",
  CANCELLED: "border-[#e6bfb5] bg-[#fff0ee] text-[#a2473e]",
};

const PURPOSE_LABELS = {
  PERSONAL_REVISION: "Révision personnelle",
  PERSONAL_TASK: "Tâche personnelle",
  MEETING: "Réunion",
  GROUP_TRAINING: "Formation de groupe",
};

const PROFILE_LABELS = {
  STUDENT: "Étudiant",
  PUPIL: "Élève",
  DEVELOPER: "Développeur",
  ENTREPRENEUR: "Entrepreneur",
  PERSONNEL: "Personnel",
};

const ROOM_TYPE_LABELS = {
  INDIVIDUAL: "Individuelle",
  MEETING: "Réunion",
  TRAINING: "Formation",
};

function formatTime(value) {
  return new Date(value).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
}

function formatLongDate(dateKey) {
  return new Date(`${dateKey}T12:00:00+01:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE,
  });
}

function roomTypeLabel(room) {
  if (!room) return "";
  if (room.roomType === "OTHER") return room.customRoomType || "Autre";
  return ROOM_TYPE_LABELS[room.roomType] ?? room.roomType;
}

/** Appel à l'API du planning, sans effet sur l'état React. */
async function fetchPlanning(dateKey) {
  try {
    const response = await fetch(
      `/api/agent-suivi/planning?date=${encodeURIComponent(dateKey)}`,
      { credentials: "same-origin", cache: "no-store" },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, message: data.message || PLANNING_MESSAGES.loadError };
    }
    return { ok: true, planning: data };
  } catch {
    return { ok: false, message: PLANNING_MESSAGES.network };
  }
}

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TIME_STATUS_STYLES[status]}`}
    >
      {TIME_STATUS_LABELS[status]}
    </span>
  );
}

/**
 * Planning du jour de l'agent de suivi (US-10, S3-T12) : liste chronologique des
 * réservations, filtres par statut et occupation des salles en temps réel.
 */
export default function DailyPlanning({
  user,
  initialDate,
  refreshIntervalMs = 60 * 1000,
  clockIntervalMs = 30 * 1000,
}) {
  const [date, setDate] = useState(() => initialDate ?? getCenterDateKey());
  const [planning, setPlanning] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [now, setNow] = useState(() => new Date());
  // Incrémenté par le bouton « Actualiser » pour relancer le chargement.
  const [reloadToken, setReloadToken] = useState(0);
  // État pour l'envoi des rappels
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderResult, setReminderResult] = useState(null);

  async function sendReminders() {
    setSendingReminders(true);
    setReminderResult(null);
    try {
      const response = await fetch("/api/reservations/reminders", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Erreur lors de l'envoi des rappels.");
      setReminderResult({ success: true, processed: data.processed, results: data.results });
    } catch (err) {
      setReminderResult({ success: false, message: err.message });
    } finally {
      setSendingReminders(false);
      // Effacer le message après 5 secondes
      setTimeout(() => setReminderResult(null), 5000);
    }
  }

  // Chargement initial, au changement de jour, sur « Actualiser », puis automatiquement.
  useEffect(() => {
    let cancelled = false;

    function load() {
      fetchPlanning(date).then((result) => {
        // Réponse arrivée après un changement de jour : ignorée.
        if (cancelled) return;
        if (result.ok) {
          setPlanning(result.planning);
          setError("");
          setNow(new Date());
        } else {
          setError(result.message);
        }
      });
    }

    load();
    const refreshId = window.setInterval(load, refreshIntervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, [date, reloadToken, refreshIntervalMs]);

  // Les statuts (à venir, en cours, terminée) évoluent avec l'heure, sans rechargement.
  useEffect(() => {
    const clockId = window.setInterval(() => setNow(new Date()), clockIntervalMs);
    return () => window.clearInterval(clockId);
  }, [clockIntervalMs]);

  // Chargement en cours tant que le planning affiché n'est pas celui du jour demandé.
  const loading = !error && planning?.date !== date;
  const reservations = useMemo(() => planning?.reservations ?? [], [planning]);
  const isToday = planning?.date === getCenterDateKey(now);
  const counts = useMemo(() => countByTimeStatus(reservations, now), [reservations, now]);
  const visible = useMemo(
    () => filterByTimeStatus(reservations, filter, now),
    [reservations, filter, now],
  );
  const rooms = useMemo(
    () => computeRoomOccupancy(planning?.rooms ?? [], reservations, now),
    [planning, reservations, now],
  );
  const occupiedCount = isToday ? rooms.filter((room) => room.occupied).length : 0;

  const initials =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .toLocaleUpperCase("fr") || "AS";

  function changeDate(nextDate) {
    if (!nextDate || nextDate === date) return;
    setFilter("ALL");
    setDate(nextDate);
  }

  return (
    <main className="flex min-h-screen bg-[#f4f7f4] font-[system-ui,-apple-system,'Segoe_UI',Roboto,Arial,sans-serif] text-[15px] text-[#1f3128]">
      <aside className="sticky top-0 hidden h-screen w-[260px] flex-none flex-col border-r border-[#e4e9e5] bg-white px-[18px] pb-[18px] pt-[26px] lg:flex">
        <Brand />
        <div className="mb-2 mt-7 px-2 text-[11px] font-bold tracking-[0.12em] text-[#6b7a72]">
          ESPACE ACCUEIL
        </div>
        <nav className="flex flex-col gap-1" aria-label="Navigation agent de suivi">
          <Link
            href="/agent-suivi"
            aria-current="page"
            className="flex items-center gap-2.5 rounded-[9px] bg-[#edf4ef] px-3 py-2.5 font-semibold text-[#245641]"
          >
            <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
            Planning du jour
          </Link>
          <Link
            href="/autorisations-parentales"
            className="flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 text-[#4a5b52] hover:bg-[#f4f7f4] hover:text-[#1f3128]"
          >
            <FileCheck2 size={18} strokeWidth={1.8} aria-hidden="true" />
            Autorisations parentales
          </Link>
        </nav>
        <div className="mt-auto flex flex-col gap-3 border-t border-[#e4e9e5] pt-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 place-items-center rounded-full bg-[#2f6b53] text-sm font-bold text-white"
            >
              {initials}
            </span>
            <span className="flex flex-col leading-tight">
              <strong className="text-sm">Agent de suivi</strong>
              <small className="text-xs text-[#6b7a72]">
                {[user?.firstName, user?.lastName].filter(Boolean).join(" ")}
              </small>
            </span>
          </div>
          <LogoutButton className="flex items-center gap-1.5 text-sm font-medium text-[#4a5b52] hover:text-[#1f3128]" />
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-[#e4e9e5] bg-white px-4 py-3 sm:px-8">
          <div className="text-sm text-[#6b7a72]">
            Agent de suivi <span className="mx-1">/</span>
            <strong className="text-[#1f3128]">Planning du jour</strong>
          </div>
          <div className="lg:hidden">
            <LogoutButton className="flex items-center gap-1.5 text-sm font-medium text-[#4a5b52]" />
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8">
          <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.12em] text-[#2f6b53]">ACCUEIL DES CLIENTS</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-[28px]">Planning du jour</h1>
              <p className="mt-1 text-sm capitalize text-[#4a5b52]" data-testid="planning-date">
                {formatLongDate(planning?.date ?? date)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => changeDate(shiftDateKey(date, -1))}
                aria-label="Jour précédent"
                className="grid h-9 w-9 place-items-center rounded-lg border border-[#dde4de] bg-white hover:bg-[#f4f7f4]"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <label className="sr-only" htmlFor="planning-date-input">Choisir une date</label>
              <input
                id="planning-date-input"
                type="date"
                value={date}
                onChange={(event) => changeDate(event.target.value)}
                className="h-9 rounded-lg border border-[#dde4de] bg-white px-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => changeDate(shiftDateKey(date, 1))}
                aria-label="Jour suivant"
                className="grid h-9 w-9 place-items-center rounded-lg border border-[#dde4de] bg-white hover:bg-[#f4f7f4]"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => changeDate(getCenterDateKey())}
                className="h-9 rounded-lg border border-[#dde4de] bg-white px-3 text-sm font-medium hover:bg-[#f4f7f4]"
              >
                Aujourd&apos;hui
              </button>
              <button
                type="button"
                onClick={() => setReloadToken((token) => token + 1)}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2f6b53] px-3 text-sm font-semibold text-white hover:bg-[#245641]"
              >
                <RefreshCw size={15} aria-hidden="true" /> Actualiser
              </button>
              <button
                type="button"
                onClick={sendReminders}
                disabled={sendingReminders}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#4a5b52] px-3 text-sm font-semibold text-white hover:bg-[#3d4a42] disabled:opacity-70 disabled:cursor-wait"
                title="Envoyer les rappels par email pour les réservations dans les 24h"
              >
                <Bell size={15} aria-hidden="true" />
                {sendingReminders ? "Envoi…" : "Rappels"}
              </button>
            </div>
          </section>

          {error ? (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#e6bfb5] bg-[#fff0ee] px-3.5 py-3 text-sm text-[#a2473e]">
              <AlertCircle size={18} className="mt-px shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : null}

          {reminderResult ? (
            <p
              role={reminderResult.success ? "status" : "alert"}
              className={`flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm ${
                reminderResult.success
                  ? "border border-[#b9d6c4] bg-[#e6f1e9] text-[#245641]"
                  : "border border-[#e6bfb5] bg-[#fff0ee] text-[#a2473e]"
              }`}
            >
              {reminderResult.success ? (
                <>
                  <CheckCircle2 size={18} className="mt-px shrink-0" aria-hidden="true" />
                  <span>
                    {reminderResult.processed} réservation(s) traitée(s), {reminderResult.results?.filter(r => r.sent).length || 0} rappel(s) envoyé(s).
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle size={18} className="mt-px shrink-0" aria-hidden="true" />
                  <span>{reminderResult.message}</span>
                </>
              )}
            </p>
          ) : null}

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Indicateurs du jour">
            {[
              { label: "Réservations", value: counts.ALL - counts.CANCELLED, testId: "stat-total" },
              { label: "En cours", value: counts.IN_PROGRESS, testId: "stat-in-progress" },
              { label: "À venir", value: counts.UPCOMING, testId: "stat-upcoming" },
              {
                label: "Salles occupées",
                value: isToday ? `${occupiedCount} / ${rooms.length}` : "—",
                testId: "stat-occupied",
              },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-[#e4e9e5] bg-white p-4 shadow-[0_1px_2px_rgba(31,49,40,0.05)]">
                <span className="text-xs font-medium text-[#6b7a72]">{stat.label}</span>
                <strong className="mt-1 block text-2xl font-bold" data-testid={stat.testId}>
                  {stat.value}
                </strong>
              </div>
            ))}
          </section>

          <section aria-labelledby="occupancy-heading" className="rounded-2xl border border-[#e4e9e5] bg-white p-4 shadow-[0_1px_2px_rgba(31,49,40,0.05),0_4px_14px_rgba(31,49,40,0.06)] sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="occupancy-heading" className="text-base font-bold">Occupation des salles</h2>
              {isToday ? (
                <span className="flex items-center gap-1.5 text-xs text-[#6b7a72]">
                  <span className="h-2 w-2 rounded-full bg-[#2f6b53]" aria-hidden="true" />
                  En direct · {formatTime(now)}
                </span>
              ) : null}
            </div>

            {!isToday ? (
              <p className="text-sm text-[#6b7a72]">
                L&apos;occupation en temps réel s&apos;affiche uniquement pour aujourd&apos;hui.
              </p>
            ) : rooms.length === 0 ? (
              <p className="text-sm text-[#6b7a72]">Aucune salle active.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {rooms.map((room) => (
                  <li
                    key={room.id}
                    data-testid={`room-${room.id}`}
                    data-occupied={room.occupied}
                    className={`rounded-xl border p-3.5 ${
                      room.occupied ? "border-[#e6bfb5] bg-[#fff7f5]" : "border-[#d3e5d9] bg-[#f6faf7]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{room.name}</p>
                        <p className="text-xs text-[#6b7a72]">
                          {roomTypeLabel(room)} · {room.capacity} places
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          room.occupied ? "bg-[#a2473e] text-white" : "bg-[#2f6b53] text-white"
                        }`}
                      >
                        {room.occupied ? "Occupée" : "Libre"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[#4a5b52]">
                      {room.occupied
                        ? `${room.currentReservation.client?.fullName ?? "Client"} · ${room.currentReservation.participants} pers. · jusqu'à ${formatTime(room.currentReservation.endAt)}`
                        : room.nextReservation
                          ? `Prochaine réservation à ${formatTime(room.nextReservation.startAt)}`
                          : "Aucune autre réservation aujourd'hui"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="reservations-heading" className="rounded-2xl border border-[#e4e9e5] bg-white shadow-[0_1px_2px_rgba(31,49,40,0.05),0_4px_14px_rgba(31,49,40,0.06)]">
            <div className="flex flex-col gap-3 border-b border-[#e4e9e5] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <h2 id="reservations-heading" className="text-base font-bold">Réservations de la journée</h2>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par statut">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.key}
                    onClick={() => setFilter(tab.key)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      filter === tab.key
                        ? "bg-[#2f6b53] text-white"
                        : "bg-[#f4f7f4] text-[#4a5b52] hover:bg-[#edf0ed]"
                    }`}
                  >
                    {tab.label} <span className="opacity-75">({counts[tab.key]})</span>
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="p-6 text-center text-sm text-[#6b7a72]">Chargement du planning…</p>
            ) : visible.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#6b7a72]">
                {reservations.length === 0 ? PLANNING_MESSAGES.empty : PLANNING_MESSAGES.emptyFilter}
              </p>
            ) : (
              <ol className="divide-y divide-[#edf0ed]" aria-label="Réservations par ordre chronologique">
                {visible.map((reservation) => {
                  const timeStatus = getTimeStatus(reservation, now);
                  return (
                    <li
                      key={reservation.id}
                      data-testid="planning-row"
                      className={`grid gap-3 p-4 sm:grid-cols-[110px_1fr_auto] sm:items-center sm:px-5 ${
                        timeStatus === "IN_PROGRESS" ? "bg-[#f6faf7]" : ""
                      } ${timeStatus === "CANCELLED" || timeStatus === "FINISHED" ? "opacity-75" : ""}`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold tabular-nums">
                        <Clock3 size={15} className="text-[#6b7a72]" aria-hidden="true" />
                        {formatTime(reservation.startAt)} – {formatTime(reservation.endAt)}
                      </div>

                      <div className="grid min-w-0 gap-1 sm:grid-cols-2 sm:gap-4">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{reservation.client?.fullName ?? "Client inconnu"}</p>
                          <p className="truncate text-xs text-[#6b7a72]">
                            {reservation.client?.email}
                            {reservation.client?.profileType
                              ? ` · ${PROFILE_LABELS[reservation.client.profileType] ?? reservation.client.profileType}`
                              : ""}
                          </p>
                        </div>
                        <div className="min-w-0 text-sm text-[#4a5b52]">
                          <p className="flex items-center gap-1.5 truncate">
                            <DoorOpen size={14} aria-hidden="true" /> {reservation.room?.name}
                          </p>
                          <p className="flex items-center gap-1.5 truncate">
                            <Users size={14} aria-hidden="true" /> {reservation.participants} pers. ·{" "}
                            {PURPOSE_LABELS[reservation.purpose] ?? reservation.purpose}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                        {reservation.status !== "CANCELLED" ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              reservation.paid
                                ? "bg-[#e6f1e9] text-[#245641]"
                                : "bg-[#f8f2e8] text-[#8f6a3a]"
                            }`}
                          >
                            {reservation.paid ? "Payée" : "Paiement en attente"}
                          </span>
                        ) : null}
                        <StatusBadge status={timeStatus} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
