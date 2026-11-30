
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function formatSlot(startAt, endAt) {
  const options = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  };
  const start = new Date(startAt).toLocaleString("fr-FR", options);
  const end = new Date(endAt).toLocaleString("fr-FR", options);
  return { start, end };
}

export async function sendVerificationEmail(email, code) {
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: "Verify your Calma Workspace account",

    text: `Your verification code is ${code}. It expires in 10 minutes.`,

    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
        <h2>Welcome to Calma Workspace!</h2>

        <p>Use this code to verify your email address:</p>

        <h1 style="letter-spacing: 8px;">${code}</h1>

        <p>This code expires in 10 minutes.</p>

        <p>If you did not request this code, ignore this email.</p>
      </div>
    `,
  });
}

export async function sendReservationConfirmationEmail({
  to,
  firstName,
  roomName,
  startAt,
  endAt,
  purpose,
  totalAmount,
  currency = "DT",
}) {
  const { start, end } = formatSlot(startAt, endAt);
  const amount = totalAmount !== undefined ? `${totalAmount} ${currency}` : "à confirmer";

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: "Votre réservation est confirmée - Calma Workspace",

    text: `Bonjour ${firstName},\n\nVotre réservation est confirmée.\nSalle : ${roomName}\nObjet : ${purpose}\nCréneau : du ${start} au ${end}\nMontant : ${amount}\n\nMerci de votre confiance.\n\nL'équipe Calma Workspace`,

    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
        <h2>Votre réservation est confirmée</h2>
        <p>Bonjour <strong>${firstName}</strong>,</p>
        <p>Nous avons bien pris en compte votre réservation chez Calma Workspace.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 4px 0;"><strong>Salle :</strong></td><td>${roomName}</td></tr>
          <tr><td style="padding: 4px 0;"><strong>Objet :</strong></td><td>${purpose}</td></tr>
          <tr><td style="padding: 4px 0;"><strong>Créneau :</strong></td><td>du ${start} au ${end}</td></tr>
          <tr><td style="padding: 4px 0;"><strong>Montant :</strong></td><td>${amount}</td></tr>
        </table>
        <p>Nous vous rappellerons avant votre créneau pour éviter tout oubli.</p>
        <p>Cordialement,<br/>L'équipe Calma Workspace</p>
      </div>
    `,
  });
}

export async function sendReservationReminderEmail({
  to,
  firstName,
  roomName,
  startAt,
  endAt,
}) {
  const { start, end } = formatSlot(startAt, endAt);

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: "Rappel : votre créneau approche - Calma Workspace",

    text: `Bonjour ${firstName},\n\nCeci est un rappel pour votre réservation chez Calma Workspace.\nSalle : ${roomName}\nCréneau : du ${start} au ${end}\n\nPensez à arriver à l'heure.\n\nL'équipe Calma Workspace`,

    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
        <h2>Rappel : votre créneau approche</h2>
        <p>Bonjour <strong>${firstName}</strong>,</p>
        <p>Votre réservation chez Calma Workspace commence bientôt.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 4px 0;"><strong>Salle :</strong></td><td>${roomName}</td></tr>
          <tr><td style="padding: 4px 0;"><strong>Créneau :</strong></td><td>du ${start} au ${end}</td></tr>
        </table>
        <p>Nous vous attendons à l'heure.</p>
        <p>Cordialement,<br/>L'équipe Calma Workspace</p>
      </div>
    `,
  });
}
