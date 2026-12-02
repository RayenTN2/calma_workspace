"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  CalendarDays,
  Check,
  Download,
  DoorOpen,
  FileCheck2,
  Monitor,
  RefreshCw,
  X,
} from "lucide-react";

import Brand from "@/components/Brand";
import LogoutButton from "@/components/auth/LogoutButton";
import styles from "./ParentalAuthorizationReview.module.css";
import managerStyles from "@/components/gerant/RoomsDashboard.module.css";

function formatDate(value) {
  if (!value) return "Date inconnue";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date inconnue";
  return date.toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Tunis",
  });
}

function formatSize(value) {
  if (!Number.isFinite(value)) return "Taille inconnue";
  return `${(value / (1024 * 1024)).toFixed(value >= 1024 * 1024 ? 1 : 2)} Mio`;
}

function roleLabel(role) {
  if (role === "GERANT") return "Gérant";
  if (role === "AGENT_PAIEMENT") return "Agent de paiement";
  return "Agent de suivi";
}

const PARENTAL_LINK = { href: "/autorisations-parentales", label: "Autorisations parentales", icon: FileCheck2 };

// Menu de la page selon le rôle : chaque agent retrouve les liens de son propre espace.
// (Avant, tous les rôles voyaient le menu du gérant, sans accès au planning de l'agent
// de suivi, et « Salles » menait les agents à « Accès refusé ».)
export const NAV_BY_ROLE = Object.freeze({
  GERANT: {
    label: "ESPACE DE GESTION",
    links: [
      { href: "/gerant/salles", label: "Salles", icon: DoorOpen, count: "rooms" },
      { href: "/gerant/salles", label: "Équipements", icon: Monitor, count: "equipment" },
      PARENTAL_LINK,
    ],
  },
  AGENT_SUIVI: {
    label: "ESPACE ACCUEIL",
    links: [
      { href: "/agent-suivi", label: "Planning du jour", icon: CalendarDays },
      PARENTAL_LINK,
      { href: "/rooms", label: "Disponibilité salles", icon: DoorOpen },
    ],
  },
  AGENT_PAIEMENT: {
    label: "ESPACE CAISSE",
    links: [
      { href: "/agent-paiement", label: "Encaissement & Reçus", icon: Banknote },
      { href: "/agent-paiement/salles", label: "Disponibilité salles", icon: DoorOpen },
      PARENTAL_LINK,
    ],
  },
});

function navForRole(role) {
  return NAV_BY_ROLE[role] ?? { label: "ESPACE DE GESTION", links: [PARENTAL_LINK] };
}

export default function ParentalAuthorizationReview({ user }) {
  const [authorizations, setAuthorizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("TOUS");
  const [roomCount, setRoomCount] = useState(null);
  const [equipmentCount, setEquipmentCount] = useState(null);

  const loadAuthorizations = useCallback(async ({ refresh = false } = {}) => {
    if (refresh) {
      setLoading(true);
      setError("");
    }
    try {
      const response = await fetch("/api/parental-authorizations/review", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Impossible de charger les autorisations.");
      setAuthorizations(data.authorizations || []);
    } catch (loadError) {
      setError(loadError.message || "Impossible de charger les autorisations en attente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthorizations();
  }, [loadAuthorizations]);

  useEffect(() => {
    if (user?.role !== "GERANT") return;

    let cancelled = false;
    Promise.all([
      fetch("/api/gerant/rooms", { credentials: "same-origin", cache: "no-store" }).then((response) => response.json()),
      fetch("/api/gerant/equipment", { credentials: "same-origin", cache: "no-store" }).then((response) => response.json()),
    ]).then(([rooms, equipment]) => {
      if (cancelled) return;
      if (Array.isArray(rooms.rooms)) setRoomCount(rooms.rooms.length);
      if (Array.isArray(equipment.equipment)) setEquipmentCount(equipment.equipment.length);
    }).catch(() => {});

    return () => { cancelled = true; };
  }, [user?.role]);

  async function submitDecision(id, status) {
    const reason = rejectionReason.trim();
    if (status === "REFUSEE" && !reason) {
      setError("Indiquez le motif du refus avant de confirmer.");
      return;
    }

    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/parental-authorizations/${id}/decision`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          rejectionReason: status === "REFUSEE" ? reason : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Impossible d’enregistrer la décision.");

      setAuthorizations((current) => current.map((authorization) => (
        authorization.id === id
          ? { ...authorization, ...data.authorization }
          : authorization
      )));
      setRejectingId(null);
      setRejectionReason("");
      setNotice(status === "VALIDEE"
        ? "L’autorisation a été validée."
        : "L’autorisation a été refusée et le motif a été transmis au client.");
    } catch (decisionError) {
      setError(decisionError.message || "Impossible d’enregistrer la décision.");
      if (decisionError.message?.includes("déjà été traitée")) loadAuthorizations({ refresh: true });
    } finally {
      setBusyId(null);
    }
  }

  const filteredAuthorizations = statusFilter === "TOUS"
    ? authorizations
    : authorizations.filter((authorization) => authorization.status === statusFilter);

  const nav = navForRole(user?.role);

  return (
    <main className={styles.shell}>
      <aside className={managerStyles.sidebar}>
        <Brand />
        <div className={managerStyles.workspaceLabel}>{nav.label}</div>
        <nav className={managerStyles.nav} aria-label="Navigation principale">
          {nav.links.map(({ href, label, icon: Icon, count }) => {
            const active = href === PARENTAL_LINK.href;
            const countValue = count === "rooms" ? roomCount : count === "equipment" ? equipmentCount : null;
            return (
              <Link
                key={label}
                className={`${managerStyles.navLink} ${active ? managerStyles.navActive : ""}`}
                href={href}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{label}</span>
                {countValue !== null && <span className={managerStyles.navCount}>{countValue}</span>}
              </Link>
            );
          })}
        </nav>
        <div className={managerStyles.sidebarBottom}>
          <div className={managerStyles.profileCard}>
            <span className={managerStyles.avatar} aria-hidden="true">
              {[user?.firstName, user?.lastName].filter(Boolean).map((part) => part[0]).join("").toLocaleUpperCase("fr") || "P"}
            </span>
            <span className={managerStyles.profileText}>
              <strong>{user?.role === "GERANT" ? "Gérant" : roleLabel(user?.role)}</strong>
              <small>{[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Utilisateur"}</small>
            </span>
          </div>
          <LogoutButton className={managerStyles.logoutLink} />
        </div>
      </aside>

      <section className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}>{user?.role === "GERANT" ? "Espace gérant" : "Espace du personnel"} <span>/</span> <strong>Autorisations parentales</strong></div>
        </header>

        <div className={styles.content}>
          <section className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>SUIVI DES DOSSIERS</p>
              <h1>Autorisations parentales</h1>
              <p className={styles.pageLead}>Consultez les formulaires reçus et filtrez-les par statut.</p>
            </div>
            <button className={styles.refreshButton} type="button" onClick={() => loadAuthorizations({ refresh: true })} disabled={loading}>
              <RefreshCw size={16} className={loading ? styles.spinning : ""} />
              Actualiser
            </button>
          </section>

          {error && <p className={styles.alertError} role="alert"><AlertCircle size={17} />{error}</p>}
          {notice && <p className={styles.alertSuccess} role="status"><Check size={17} />{notice}</p>}

          <section className={styles.listCard} aria-labelledby="pending-title" aria-busy={loading}>
            <div className={styles.listHeader}>
              <h2 id="pending-title">Toutes les autorisations</h2>
              <div className={styles.listControls}>
                <label className={styles.filterLabel} htmlFor="authorization-status-filter">Statut</label>
                <select
                  id="authorization-status-filter"
                  className={styles.statusFilter}
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="TOUS">Tous</option>
                  <option value="EN_ATTENTE">En attente</option>
                  <option value="VALIDEE">Validées</option>
                  <option value="REFUSEE">Refusées</option>
                </select>
                <span className={styles.count}>{filteredAuthorizations.length}</span>
              </div>
            </div>

            {loading ? (
              <p className={styles.emptyState} role="status">Chargement des dossiers…</p>
            ) : filteredAuthorizations.length === 0 ? (
              <div className={styles.emptyState}>
                <FileCheck2 size={26} aria-hidden="true" />
                <strong>{authorizations.length === 0 ? "Aucune autorisation enregistrée" : "Aucun dossier pour ce statut"}</strong>
                <span>{authorizations.length === 0 ? "Les autorisations déposées apparaîtront ici." : "Choisissez un autre statut pour consulter les dossiers."}</span>
              </div>
            ) : (
              <ul className={styles.authorizationList}>
                {filteredAuthorizations.map((authorization) => {
                  const clientName = [authorization.client?.firstName, authorization.client?.lastName]
                    .filter(Boolean)
                    .join(" ") || "Client sans nom";
                  const isBusy = busyId === authorization.id;
                  const isRejecting = rejectingId === authorization.id;

                  return (
                    <li className={styles.authorizationItem} key={authorization.id}>
                      <div className={styles.itemHeader}>
                        <div>
                          <h3>{clientName}</h3>
                          <p className={styles.email}>{authorization.client?.email}</p>
                        </div>
                        <span className={`${styles.statusBadge} ${styles[`status${authorization.status}`] || ""}`}>
                          {authorization.status === "VALIDEE" ? "Validée" : authorization.status === "REFUSEE" ? "Refusée" : "En attente"}
                        </span>
                      </div>

                      <div className={styles.metadata}>
                        <span>Déposé le {formatDate(authorization.submittedAt)}</span>
                        {authorization.decidedAt && <span>Traité le {formatDate(authorization.decidedAt)}</span>}
                        <span>{authorization.fileMimeType}</span>
                        <span>{formatSize(authorization.fileSizeBytes)}</span>
                      </div>

                      {authorization.status === "REFUSEE" && authorization.rejectionReason && (
                        <div className={styles.rejection}>
                          <strong>Motif du refus</strong>
                          <p>{authorization.rejectionReason}</p>
                        </div>
                      )}

                      <a
                        className={styles.fileLink}
                        href={`/api/parental-authorizations/${authorization.id}/file`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Download size={16} /> Télécharger le formulaire pour le consulter
                      </a>

                      {authorization.status === "EN_ATTENTE" && <div className={styles.actions}>
                        <button
                          className={styles.approveButton}
                          type="button"
                          onClick={() => submitDecision(authorization.id, "VALIDEE")}
                          disabled={isBusy}
                        >
                          <Check size={16} /> {isBusy ? "Enregistrement…" : "Valider"}
                        </button>
                        {!isRejecting && (
                          <button
                            className={styles.rejectButton}
                            type="button"
                            onClick={() => { setRejectingId(authorization.id); setRejectionReason(""); setError(""); }}
                            disabled={isBusy}
                          >
                            <X size={16} /> Refuser
                          </button>
                        )}
                      </div>}

                      {isRejecting && authorization.status === "EN_ATTENTE" && (
                        <form
                          className={styles.rejectionForm}
                          onSubmit={(event) => { event.preventDefault(); submitDecision(authorization.id, "REFUSEE"); }}
                        >
                          <label htmlFor={`rejection-reason-${authorization.id}`}>Motif du refus</label>
                          <textarea
                            id={`rejection-reason-${authorization.id}`}
                            value={rejectionReason}
                            onChange={(event) => setRejectionReason(event.target.value)}
                            maxLength={2000}
                            rows={3}
                            required
                            placeholder="Expliquez au client ce qu’il doit corriger…"
                            disabled={isBusy}
                          />
                          <div className={styles.rejectionActions}>
                            <button className={styles.rejectButton} type="submit" disabled={isBusy || !rejectionReason.trim()}>
                              Confirmer le refus
                            </button>
                            <button className={styles.cancelButton} type="button" onClick={() => setRejectingId(null)} disabled={isBusy}>
                              Annuler
                            </button>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
