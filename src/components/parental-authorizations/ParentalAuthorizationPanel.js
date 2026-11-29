"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, FileCheck2, Upload, XCircle } from "lucide-react";

import styles from "./ParentalAuthorizationPanel.module.css";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

const STATUS_LABELS = {
  EN_ATTENTE: "En attente de validation",
  VALIDEE: "Autorisation validée",
  REFUSEE: "Autorisation refusée",
};

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Tunis",
  });
}

function getFrenchError(message) {
  if (message === "Only PDF, JPG, and PNG files are accepted.") {
    return "Choisissez un fichier PDF, JPG ou PNG.";
  }
  if (message === "The uploaded file must not exceed 5 MB.") {
    return "Le fichier ne doit pas dépasser 5 Mio.";
  }
  if (message === "The file content does not match its declared type.") {
    return "Le contenu du fichier ne correspond pas à son type. Vérifiez le document sélectionné.";
  }
  return message || "Le dépôt du document a échoué. Réessayez.";
}

export default function ParentalAuthorizationPanel() {
  const [authorization, setAuthorization] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      try {
        const response = await fetch("/api/parental-authorizations", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Impossible de charger le statut de l’autorisation.");
        }
        if (!cancelled) setAuthorization(data.authorization ?? null);
      } catch {
        if (!cancelled) setError("Impossible de charger le statut de l’autorisation parentale.");
      } finally {
        if (!cancelled) setLoadingStatus(false);
      }
    }

    loadStatus();
    return () => { cancelled = true; };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    // currentTarget n'est défini que pendant l'événement React. Le conserver
    // avant le fetch, car la mise à jour du statut peut démonter le formulaire.
    const form = event.currentTarget;
    setError("");
    setNotice("");

    if (!selectedFile) {
      setError("Sélectionnez le formulaire d’autorisation parentale.");
      return;
    }
    if (!ACCEPTED_FILE_TYPES.has(selectedFile.type)) {
      setError("Choisissez un fichier PDF, JPG ou PNG.");
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE_BYTES) {
      setError("Le fichier ne doit pas dépasser 5 Mio.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const response = await fetch("/api/parental-authorizations", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(getFrenchError(data.message));
      }

      setAuthorization(data.authorization);
      setSelectedFile(null);
      setNotice("Votre formulaire a été déposé. Il est en attente de validation.");
      form.reset();
    } catch (uploadError) {
      setError(uploadError.message || "Le dépôt du document a échoué. Réessayez.");
    } finally {
      setUploading(false);
    }
  }

  const status = authorization?.status;
  const submittedAt = formatDate(authorization?.submittedAt);
  const decidedAt = formatDate(authorization?.decidedAt);
  const canUpload = !authorization || status === "REFUSEE";

  return (
    <section className={styles.panel} aria-labelledby="parental-authorization-title">
      <div className={styles.header}>
        <span className={styles.icon} aria-hidden="true"><FileCheck2 size={20} /></span>
        <div>
          <p className={styles.eyebrow}>DOCUMENT REQUIS</p>
          <h2 id="parental-authorization-title">Autorisation parentale</h2>
          <p className={styles.description}>
            Déposez le formulaire signé pour permettre la validation de vos réservations.
          </p>
        </div>
      </div>

      {loadingStatus ? (
        <p className={styles.loading} role="status">Chargement du statut…</p>
      ) : authorization ? (
        <div className={styles.statusBlock}>
          <p className={`${styles.status} ${styles[`status${status}`] || ""}`} role="status">
            {status === "VALIDEE" ? <CheckCircle2 size={17} /> : status === "REFUSEE" ? <XCircle size={17} /> : <Clock3 size={17} />}
            {STATUS_LABELS[status] || "Statut indisponible"}
          </p>
          {submittedAt && <p className={styles.date}>Déposé le {submittedAt}</p>}
          {decidedAt && <p className={styles.date}>Décision le {decidedAt}</p>}
          {status === "REFUSEE" && (
            <div className={styles.rejection}>
              <strong>Motif du refus</strong>
              <p>{authorization.rejectionReason || "Aucun motif n’a été communiqué."}</p>
            </div>
          )}
          {status === "EN_ATTENTE" && (
            <p className={styles.helper}>Vous pourrez réserver une fois le document validé.</p>
          )}
        </div>
      ) : (
        <p className={styles.helper}>Aucun formulaire n’a encore été déposé.</p>
      )}

      {error && <p className={styles.error} role="alert"><AlertCircle size={16} />{error}</p>}
      {notice && <p className={styles.notice} role="status"><CheckCircle2 size={16} />{notice}</p>}

      {!loadingStatus && canUpload && (
        <form className={styles.form} onSubmit={handleSubmit}>
          {status === "REFUSEE" && <p className={styles.helper}>Vous pouvez déposer un nouveau formulaire après avoir corrigé le document.</p>}
          <label className={styles.fileLabel} htmlFor="parental-authorization-file">
            Sélectionner un formulaire (PDF, JPG ou PNG, 5 Mio maximum)
          </label>
          <input
            id="parental-authorization-file"
            className={styles.fileInput}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] || null);
              setError("");
              setNotice("");
            }}
            disabled={uploading}
          />
          {selectedFile && <p className={styles.selectedFile}>Document sélectionné : {selectedFile.name}</p>}
          <button className={styles.submit} type="submit" disabled={uploading || !selectedFile}>
            <Upload size={17} />
            {uploading ? "Dépôt en cours…" : status === "REFUSEE" ? "Déposer un nouveau formulaire" : "Déposer le formulaire"}
          </button>
        </form>
      )}
    </section>
  );
}
