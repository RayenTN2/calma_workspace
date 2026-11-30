"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  DoorOpen,
  Receipt,
  RefreshCw,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import Brand from "@/components/Brand";
import LogoutButton from "@/components/auth/LogoutButton";
import PaymentReceiptModal from "./PaymentReceiptModal";
import styles from "./PaymentAgentDashboard.module.css";

const STATUS_TABS = [
  { key: "PENDING_PAYMENT", label: "À encaisser" },
  { key: "CONFIRMED", label: "Confirmées" },
  { key: "ALL", label: "Toutes" },
];

const STATUS_BADGE = {
  PENDING_PAYMENT: {
    label: "En attente de paiement",
    className: styles.statusPending,
  },
  CONFIRMED: {
    label: "Confirmée",
    className: styles.statusConfirmed,
  },
  CANCELLED: {
    label: "Annulée",
    className: styles.statusCancelled,
  },
};

const PAYMENT_METHOD_OPTIONS = [
  { value: "CASH", label: "Espèces" },
  { value: "CARD", label: "Carte bancaire" },
  { value: "BANK_TRANSFER", label: "Virement bancaire" },
  { value: "CHEQUE", label: "Chèque" },
];

function formatSlot(startAt, endAt) {
  const start = new Date(startAt);
  const end = new Date(endAt);

  const dateStr = start.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Tunis",
  });

  const startStr = start.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Tunis",
  });

  const endStr = end.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Tunis",
  });

  return `${dateStr} · ${startStr} – ${endStr}`;
}

function getReservationAmount(res) {
  if (res.totalAmount !== null && res.totalAmount !== undefined) {
    return Number(res.totalAmount);
  }
  return Number(res.cost?.amount || 0);
}

export default function PaymentAgentDashboard({ user }) {
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("PENDING_PAYMENT");
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Modal d'enregistrement du règlement
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  // Modal du reçu de paiement
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/agent-paiement/reservations");
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "Impossible de charger les réservations.");
        return;
      }
      setReservations(data.reservations || []);
    } catch {
      setError("Impossible de joindre le serveur. Vérifiez votre connexion.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const stats = useMemo(() => {
    const pendingCount = reservations.filter(
      (r) => r.status === "PENDING_PAYMENT"
    ).length;
    const confirmedCount = reservations.filter(
      (r) => r.status === "CONFIRMED"
    ).length;
    const totalCollected = reservations.reduce((sum, r) => {
      if (r.payment?.amount) {
        return sum + Number(r.payment.amount);
      }
      return sum;
    }, 0);

    return { pendingCount, confirmedCount, totalCollected };
  }, [reservations]);

  const filteredReservations = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return reservations.filter((res) => {
      if (statusFilter !== "ALL" && res.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      const clientName = `${res.user?.firstName || ""} ${res.user?.lastName || ""}`.toLowerCase();
      const email = (res.user?.email || "").toLowerCase();
      const roomName = (res.room?.name || "").toLowerCase();
      const receiptNum = (res.payment?.receiptNumber || "").toLowerCase();
      return (
        clientName.includes(term) ||
        email.includes(term) ||
        roomName.includes(term) ||
        receiptNum.includes(term) ||
        res.id.toLowerCase().includes(term)
      );
    });
  }, [reservations, statusFilter, searchQuery]);

  function openPaymentModal(res) {
    setSelectedReservation(res);
    setMethod("CASH");
    setReference("");
    setNotes("");
    setModalError("");
  }

  function closePaymentModal() {
    if (submitting) return;
    setSelectedReservation(null);
    setModalError("");
  }

  async function handlePaymentSubmit(event) {
    event.preventDefault();
    if (!selectedReservation) return;

    setSubmitting(true);
    setModalError("");
    setNotice("");
    setError("");

    try {
      const response = await fetch("/api/agent-paiement/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: selectedReservation.id,
          method,
          reference: reference.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setModalError(data.message || "Impossible d'enregistrer le règlement.");
        return;
      }

      setReservations((current) =>
        current.map((item) =>
          item.id === selectedReservation.id
            ? {
                ...item,
                status: "CONFIRMED",
                payment: data.payment,
              }
            : item
        )
      );

      setSelectedReservation(null);
      setNotice(
        `Règlement enregistré (${data.receipt?.receiptNumber}). Réservation confirmée !`
      );
      setActiveReceipt(data.receipt);
    } catch {
      setModalError("Erreur réseau lors de l'enregistrement du paiement.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenReceipt(res) {
    const targetId = res.payment?.id || res.id;
    setLoadingReceiptId(res.id);
    setError("");

    try {
      const response = await fetch(`/api/payments/${targetId}/receipt`);
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "Impossible de charger le reçu de paiement.");
        return;
      }
      setActiveReceipt(data.receipt);
    } catch {
      setError("Impossible de joindre le serveur pour afficher le reçu.");
    } finally {
      setLoadingReceiptId(null);
    }
  }

  const initials =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .toLocaleUpperCase("fr") || "AP";

  return (
    <main className={styles.shell}>
      <aside className={styles.sidebar}>
        <Brand />
        <div className={styles.workspaceLabel}>ESPACE DE GESTION</div>
        <nav className={styles.nav} aria-label="Navigation agent de paiement">
          <Link
            className={`${styles.navLink} ${styles.navActive}`}
            href="/agent-paiement"
            aria-current="page"
          >
            <Banknote size={18} strokeWidth={1.8} />
            <span>Encaissement & Reçus</span>
          </Link>
          <Link className={styles.navLink} href="/agent-paiement/salles">
            <DoorOpen size={18} strokeWidth={1.8} />
            <span>Disponibilité salles</span>
          </Link>
        </nav>

        <div className={styles.sidebarBottom}>
          <div className={styles.profileCard}>
            <span className={styles.avatar} aria-hidden="true">
              {initials}
            </span>
            <span className={styles.profileText}>
              <strong>Agent de paiement</strong>
              <small>
                {[user?.firstName, user?.lastName].filter(Boolean).join(" ")}
              </small>
            </span>
          </div>
          <LogoutButton className={styles.logoutLink} />
        </div>
      </aside>

      <section className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}>
            Agent de paiement <span>/</span>{" "}
            <strong>Encaissement & Reçus</strong>
          </div>
          <div className={styles.topbarRight}>
            <span className={styles.onlineDot} /> Espace sécurisé
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>VALIDATION DES RÉSERVATIONS</p>
              <h1>Enregistrement des règlements</h1>
              <p className={styles.pageLead}>
                Encaissez les règlements clients, confirmez définitivement les
                réservations et remettez un reçu officiel.
              </p>
            </div>
            <div className={styles.headingIcon} aria-hidden="true">
              <CreditCard size={28} strokeWidth={1.8} />
            </div>
          </section>

          <section className={styles.statsGrid} aria-label="Indicateurs de caisse">
            <div className={styles.statCard}>
              <span className={styles.statLabel}>En attente de paiement</span>
              <strong className={styles.statValue} data-testid="stat-pending">
                {stats.pendingCount}
              </strong>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Réservations confirmées</span>
              <strong className={styles.statValue} data-testid="stat-confirmed">
                {stats.confirmedCount}
              </strong>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Total encaissé</span>
              <strong className={styles.statValue} data-testid="stat-collected">
                {stats.totalCollected.toFixed(2)} DT
              </strong>
            </div>
          </section>

          {notice && (
            <p role="status" className={styles.alertSuccess}>
              <CheckCircle2 size={18} />
              <span>{notice}</span>
            </p>
          )}

          {error && (
            <p role="alert" className={styles.alertError}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </p>
          )}

          <section className={styles.card} aria-labelledby="reservations-heading">
            <div className={styles.toolbar}>
              <div className={styles.tabs} role="tablist" aria-label="Filtrer par statut">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab.key}
                    className={`${styles.tabBtn} ${
                      statusFilter === tab.key ? styles.tabActive : ""
                    }`}
                    onClick={() => setStatusFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: "8px", alignItems: "center", flex: 1, justifyContent: "flex-end" }}>
                <div className={styles.searchWrap}>
                  <Search size={16} className={styles.searchIcon} />
                  <input
                    type="search"
                    className={styles.searchInput}
                    placeholder="Rechercher client, salle, reçu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Rechercher une réservation"
                  />
                </div>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={loadReservations}
                  aria-label="Actualiser la liste"
                >
                  <RefreshCw size={15} />
                  Actualiser
                </button>
              </div>
            </div>

            {loading ? (
              <div className={styles.emptyState}>
                <p>Chargement des réservations…</p>
              </div>
            ) : filteredReservations.length === 0 ? (
              <div className={styles.emptyState}>
                <CalendarDays size={28} />
                <p>Aucune réservation trouvée pour ce filtre.</p>
              </div>
            ) : (
              <ul className={styles.list}>
                {filteredReservations.map((res) => {
                  const badge = STATUS_BADGE[res.status] || {
                    label: res.status,
                    className: "",
                  };
                  const amount = getReservationAmount(res);

                  return (
                    <li
                      key={res.id}
                      className={styles.listItem}
                      data-testid={`reservation-row-${res.id}`}
                    >
                      <div className={styles.itemMain}>
                        <div className={styles.itemHeader}>
                          <h3>{res.room?.name || "Salle"}</h3>
                          <span className={badge.className}>{badge.label}</span>
                          {res.payment?.receiptNumber && (
                            <small style={{ color: "#2f6b53", fontWeight: 700 }}>
                              {res.payment.receiptNumber}
                            </small>
                          )}
                        </div>
                        <div className={styles.itemMeta}>
                          <span>
                            <User size={14} />
                            {res.user
                              ? `${res.user.firstName} ${res.user.lastName} (${res.user.email})`
                              : "Client"}
                          </span>
                          <span>
                            <Clock size={14} />
                            {formatSlot(res.startAt, res.endAt)}
                          </span>
                          <span>
                            <Users size={14} />
                            {res.participants} participant
                            {res.participants > 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>

                      <div className={styles.itemRight}>
                        <div className={styles.amountBlock}>
                          <strong>{amount.toFixed(2)} DT</strong>
                          <small>
                            {res.payment
                              ? `Payé (${res.payment.methodLabel || res.payment.method})`
                              : "Montant dû"}
                          </small>
                        </div>

                        {res.status === "PENDING_PAYMENT" && (
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => openPaymentModal(res)}
                          >
                            <Banknote size={16} />
                            Enregistrer le règlement
                          </button>
                        )}

                        {res.status === "CONFIRMED" && res.payment && (
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => handleOpenReceipt(res)}
                            disabled={loadingReceiptId === res.id}
                          >
                            <Receipt size={16} />
                            {loadingReceiptId === res.id
                              ? "Chargement..."
                              : "Voir le reçu"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </section>

      {selectedReservation && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
          data-testid="record-payment-modal"
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleGroup}>
                <span className={styles.modalIcon} aria-hidden="true">
                  <Banknote size={20} />
                </span>
                <div>
                  <h2 id="payment-modal-title">Enregistrer le règlement</h2>
                  <p className={styles.modalSubtitle}>
                    La réservation sera immédiatement confirmée.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={closePaymentModal}
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.summaryBox}>
              <div>
                <strong>Client :</strong>{" "}
                {selectedReservation.user
                  ? `${selectedReservation.user.firstName} ${selectedReservation.user.lastName}`
                  : "Client"}
              </div>
              <div>
                <strong>Salle :</strong> {selectedReservation.room?.name}
              </div>
              <div>
                <strong>Créneau :</strong>{" "}
                {formatSlot(selectedReservation.startAt, selectedReservation.endAt)}
              </div>
              <div className={styles.summaryAmount}>
                <span>Montant à encaisser</span>
                <strong>{getReservationAmount(selectedReservation).toFixed(2)} DT</strong>
              </div>
            </div>

            {modalError && (
              <p role="alert" className={styles.alertError}>
                <AlertCircle size={16} />
                <span>{modalError}</span>
              </p>
            )}

            <form className={styles.form} onSubmit={handlePaymentSubmit}>
              <div className={styles.field}>
                <label htmlFor="payment-method">Mode de paiement</label>
                <select
                  id="payment-method"
                  className={styles.select}
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="payment-reference">
                  Référence de transaction (optionnel)
                </label>
                <input
                  id="payment-reference"
                  type="text"
                  className={styles.input}
                  placeholder="Ex: N° chèque, référence TPE ou virement"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  maxLength={100}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="payment-notes">Notes (optionnel)</label>
                <textarea
                  id="payment-notes"
                  className={styles.textarea}
                  placeholder="Remarque éventuelle sur l'encaissement..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={500}
                />
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={closePaymentModal}
                  disabled={submitting}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={submitting}
                >
                  <CheckCircle2 size={16} />
                  {submitting
                    ? "Enregistrement..."
                    : "Valider le paiement et confirmer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PaymentReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </main>
  );
}
