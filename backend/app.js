const express = require("express");
const cors = require("cors");

const {
  isNonEmptyString,
  validateSeverity,
  validateStatus,
  SEVERITIES,
  isValidName,
} = require("./validation");

function serializeIncident(i) {
  return {
    id: i.id,
    title: i.title,
    severity: i.severity,
    status: i.status,
    assignedEngineer: i.assignedEngineer ?? null,
    version: i.version,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  };
}

function createApp({ prisma, realtime, enqueueCriticalAlert }) {
  const app = express();
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || "http://localhost:3000",
      methods: ["GET", "POST", "PATCH"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json());

  app.get("/health", async (req, res) => {
    await prisma.$queryRaw`select 1`;
    res.json({ ok: true });
  });

  app.post("/incidents", async (req, res) => {
    const { title, severity, status, assignedEngineer } = req.body || {};

    if (!isNonEmptyString(title)) {
      return res.status(400).json({ error: "Title is required" });
    }

    const sev = validateSeverity(severity);
    if (!sev.ok) return res.status(400).json({ error: sev.message });

    const st = status ?? "open";
    const stv = validateStatus(st);
    if (!stv.ok) return res.status(400).json({ error: stv.message });

    const existing = await prisma.incident.findFirst({
      where: {
        title: {
          equals: title.trim(),
          mode: "insensitive",
        },
      },
    });

    if (existing) {
      return res.status(400).json({
        error: "Incident title must be unique",
      });
    }

    const created = await prisma.incident.create({
      data: {
        title: title.trim(),
        severity,
        status: st,
        assignedEngineer: assignedEngineer ?? null,
      },
    });

    realtime.broadcast({ type: "incidents_changed", action: "created" });

    if (created.severity === "critical") {
      enqueueCriticalAlert({ incident: serializeIncident(created) }).catch(
        (err) => {
          console.error("Failed to enqueue alert job", err);
        }
      );
    }

    return res.status(201).json(serializeIncident(created));
  });

  app.get("/incidents", async (req, res) => {
    const severity = req.query.severity;
    const q = req.query.q;

    if (severity !== undefined && !SEVERITIES.has(String(severity))) {
      return res.status(400).json({
        error: "Severity must be low, medium, or critical",
      });
    }

    const incidents = await prisma.incident.findMany({
      where: {
        ...(severity !== undefined ? { severity: String(severity) } : {}),
        ...(q !== undefined && String(q).trim() !== ""
          ? { title: { contains: String(q).trim(), mode: "insensitive" } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json(incidents.map(serializeIncident));
  });

  app.patch("/incidents/:id", async (req, res) => {
    const { id } = req.params;
    const { status, version } = req.body || {};

    if (!isNonEmptyString(id)) return res.status(404).json({ error: "Not found" });
    if (!Number.isInteger(version)) {
      return res.status(400).json({ error: "version is required" });
    }
    const stv = validateStatus(status);
    if (!stv.ok) return res.status(400).json({ error: stv.message });

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.incident.updateMany({
        where: { id, version },
        data: { status, version: { increment: 1 } },
      });
      if (r.count === 0) return null;
      return await tx.incident.findUnique({ where: { id } });
    });

    if (!updated) {
      return res.status(409).json({
        error: "Conflict: incident was modified by another update",
      });
    }
    realtime.broadcast({
      type: "incidents_changed",
      action: "status_updated",
      id,
    });
    return res.json(serializeIncident(updated));
  });

  app.post("/incidents/:id/assign", async (req, res) => {
    const { id } = req.params;
    const { engineer, version } = req.body || {};

    if (!isNonEmptyString(id)) return res.status(404).json({ error: "Not found" });
    if (!isNonEmptyString(engineer)) {
      return res.status(400).json({ error: "Engineer is required" });
    }
    if (!isValidName(engineer)) {
      return res
        .status(400)
        .json({ error: "Engineer is should be valid name without numbers" });
    }
    if (!Number.isInteger(version)) {
      return res.status(400).json({ error: "version is required" });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.incident.updateMany({
        where: { id, version },
        data: { assignedEngineer: engineer.trim(), version: { increment: 1 } },
      });
      if (r.count === 0) return null;
      return await tx.incident.findUnique({ where: { id } });
    });

    if (!updated) {
      return res.status(409).json({
        error: "Conflict: incident was modified by another update",
      });
    }
    realtime.broadcast({ type: "incidents_changed", action: "assigned", id });
    return res.json(serializeIncident(updated));
  });

  // error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Internal Server Error" });
  });

  return app;
}

module.exports = { createApp };

