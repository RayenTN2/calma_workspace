"use client";

import { CheckCircle2, Printer, Receipt, X } from "lucide-react";
import styles from "./PaymentAgentDashboard.module.css";

const PURPOSE_LABELS = {
  PERSONAL_REVISION: "Révision personnelle",
  PERSONAL_TASK: "Travail personnel",
  MEETING: "Réunion",
  GROUP_TRAINING: "Formation de groupe",
};

function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Tunis",
  });
}

function formatSlot(startAt, endAt) {
  if (!startAt || !endAt) return "—";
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

export default function PaymentReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;

  function handlePrint() {
    // Open a print-only window with just the receipt content
    const printWindow = window.open("", "_blank", "width=800,height=600");
    if (!printWindow) {
      // Fallback if popup blocked
      window.print();
      return;
    }

    const receiptHtml = document.getElementById("printable-receipt")?.outerHTML || "";
    const styles = Array.from(document.styleSheets)
      .filter(sheet => {
        try {
          return sheet.href?.includes("PaymentAgentDashboard") || sheet.href?.includes("PaymentReceiptModal");
        } catch {
          return false;
        }
      })
      .map(sheet => {
        try {
          return Array.from(sheet.cssRules || sheet.rules || [])
            .map(rule => rule.cssText)
            .join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <title>Reçu ${receipt.receiptNumber}</title>
        <style>
          ${styles}
          @media print {
            body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; }
            .receiptDocument { border: none; box-shadow: none; padding: 0; }
          }
          @page { margin: 15mm; }
        </style>
      </head>
      <body>
        ${receiptHtml}
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    
    // Wait for content to load, then print
    printWindow.onload = () => {
      printWindow.print();
      // Close after print dialog closes (user prints or cancels)
      printWindow.onafterprint = () => {
        printWindow.close();
      };
      // Fallback: close after 5 seconds if onafterprint doesn't fire
      setTimeout(() => printWindow.close(), 5000);
    };
  }

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      data-testid="payment-receipt-modal"
    >
      <div className={styles.receiptCard}>
        <div className={styles.modalHeaderNoPrint}>
          <div className={styles.modalTitleGroup}>
            <span className={styles.modalIcon} aria-hidden="true">
              <Receipt size={20} />
            </span>
            <div>
              <h2 id="receipt-modal-title">Reçu de paiement</h2>
              <p className={styles.modalSubtitle}>
                Preuve officielle de règlement — Calma Workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Fermer le reçu"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.receiptDocument} id="printable-receipt">
          <div className={styles.receiptTop}>
            <div>
              <p className={styles.receiptBrand}>CALMA WORKSPACE</p>
              <h3 className={styles.receiptHeading}>REÇU DE PAIEMENT</h3>
            </div>
            <div className={styles.receiptMeta}>
              <span className={styles.receiptBadge}>
                <CheckCircle2 size={14} />
                PAYÉ & CONFIRMÉ
              </span>
              <strong data-testid="receipt-number">{receipt.receiptNumber}</strong>
              <small>Émis le {formatDateTime(receipt.paidAt)}</small>
            </div>
          </div>

          <div className={styles.receiptGrid}>
            <div className={styles.receiptBox}>
              <span className={styles.receiptLabel}>CLIENT</span>
              <strong>{receipt.client?.fullName || "Client"}</strong>
              <small>{receipt.client?.email || "—"}</small>
            </div>
            <div className={styles.receiptBox}>
              <span className={styles.receiptLabel}>AGENT DE PAIEMENT</span>
              <strong>{receipt.agent?.fullName || "Agent"}</strong>
              <small>{receipt.agent?.email || "—"}</small>
            </div>
          </div>

          <div className={styles.receiptSection}>
            <span className={styles.receiptLabel}>DÉTAILS DE LA RÉSERVATION</span>
            <dl className={styles.receiptDetails}>
              <div>
                <dt>Salle</dt>
                <dd>{receipt.reservation?.room?.name || "—"}</dd>
              </div>
              <div>
                <dt>Créneau</dt>
                <dd>
                  {formatSlot(
                    receipt.reservation?.startAt,
                    receipt.reservation?.endAt
                  )}
                </dd>
              </div>
              <div>
                <dt>Motif</dt>
                <dd>
                  {PURPOSE_LABELS[receipt.reservation?.purpose] ||
                    receipt.reservation?.purpose ||
                    "—"}
                </dd>
              </div>
              <div>
                <dt>Participants</dt>
                <dd>{receipt.reservation?.participants ?? "—"}</dd>
              </div>
            </dl>
          </div>

          <div className={styles.receiptSection}>
            <span className={styles.receiptLabel}>DÉTAILS DU RÈGLEMENT</span>
            <dl className={styles.receiptDetails}>
              <div>
                <dt>Mode de paiement</dt>
                <dd>{receipt.methodLabel || receipt.method}</dd>
              </div>
              {receipt.reference && (
                <div>
                  <dt>Référence</dt>
                  <dd>{receipt.reference}</dd>
                </div>
              )}
              {receipt.notes && (
                <div>
                  <dt>Notes</dt>
                  <dd>{receipt.notes}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className={styles.receiptTotalRow}>
            <span>Montant total réglé</span>
            <strong data-testid="receipt-amount">
              {receipt.formattedAmount || `${Number(receipt.amount).toFixed(2)} DT`}
            </strong>
          </div>
        </div>

        <div className={styles.modalFooterNoPrint}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onClose}
          >
            Fermer
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handlePrint}
          >
            <Printer size={16} />
            Imprimer / Télécharger PDF
          </button>
        </div>
      </div>
    </div>
  );
}
