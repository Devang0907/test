require("dotenv").config();

const cors = require("cors");
const http = require("http");
const express = require("express");
const { setupRealtime } = require("./realtime");
const { prisma } = require("./prismaClient");
const { enqueueCriticalAlert } = require("./queue");
const {
  isNonEmptyString,
  validateSeverity,
  isValidName,
  validateStatus,
  SEVERITIES,
} = require("./validation");

const PORT = Number(process.env.PORT || 4000);

function serializeIncident(i) {
  return {
    id: i.id,
    title: i.title,
    severity: i.severity,
    status: i.status,
    assignedEngineer: i.assignedEngineer ?? null,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  };
}

function errorMiddleware(err, req, res, next) {
  console.error(err);
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: "Internal Server Error" });
}

async function main() {
  const app = express();
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || "http://localhost:3000",
      methods: ["GET", "POST", "PATCH"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json());

  const server = http.createServer(app);
  const realtime = setupRealtime(server);

  // Health check
  app.get("/health", async (req, res) => {
    await prisma.$queryRaw`select 1`;
    res.json({ ok: true });
  });

  // Create an incident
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
  
    try {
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
    } catch (e) {
      throw e;
    }
  });

  // Get all incidents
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

  // Update the status of an incident
  app.patch("/incidents/:id", async (req, res) => {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!isNonEmptyString(id)) return res.status(404).json({ error: "Not found" });
    const stv = validateStatus(status);
    if (!stv.ok) return res.status(400).json({ error: stv.message });

    try {
      const updated = await prisma.incident.update({
        where: { id },
        data: { status },
      });
      realtime.broadcast({
        type: "incidents_changed",
        action: "status_updated",
        id,
      });
      return res.json(serializeIncident(updated));
    } catch (e) {
      if (e && e.code === "P2025") {
        return res.status(404).json({ error: "Not found" });
      }
      throw e;
    }
  });

  // Assign an engineer to an incident
  app.post("/incidents/:id/assign", async (req, res) => {
    const { id } = req.params;
    const { engineer } = req.body || {};

    if (!isNonEmptyString(id)) return res.status(404).json({ error: "Not found" });
    if (!isNonEmptyString(engineer)) {
      return res.status(400).json({ error: "Engineer is required" });
    }
    if (!isValidName(engineer)) {
        return res.status(400).json({ error: "Engineer is should be valid name without numbers" });
      }

    try {
      const updated = await prisma.incident.update({
        where: { id },
        data: { assignedEngineer: engineer.trim() },
      });
      realtime.broadcast({ type: "incidents_changed", action: "assigned", id });
      return res.json(serializeIncident(updated));
    } catch (e) {
      if (e && e.code === "P2025") {
        return res.status(404).json({ error: "Not found" });
      }
      throw e;
    }
  });

  app.use(errorMiddleware);

  server.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Backend listening on http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
    console.log(`WebSocket on ws://localhost:${PORT}/ws`);
  });
}

main().catch((e) => {
  console.error(e);
  prisma
    .$disconnect()
    .catch((err) => console.error(err));
  process.exitCode = 1;
});
