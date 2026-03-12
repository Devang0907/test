const nodemailer = require("nodemailer");

function makeTransport() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const secure = process.env.SMTP_SECURE === "true";

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }

  // Mock transport (still uses nodemailer API) if SMTP not configured.
  return nodemailer.createTransport({ jsonTransport: true });
}

const transport = makeTransport();

async function sendCriticalIncidentEmail({ to, incident }) {
  const subject = `[CRITICAL] Incident created: ${incident.title}`;
  const text = [
    "A critical incident was created.",
    "",
    `Title: ${incident.title}`,
    `Severity: ${incident.severity}`,
    `Status: ${incident.status}`,
    `Assigned: ${incident.assignedEngineer || "Unassigned"}`,
    `Created: ${incident.createdAt}`,
    `ID: ${incident.id}`,
  ].join("\n");

  const info = await transport.sendMail({
    from: process.env.MAIL_FROM || "incident-dashboard@local",
    to,
    subject,
    text,
  });

  return info;
}

module.exports = { sendCriticalIncidentEmail };

