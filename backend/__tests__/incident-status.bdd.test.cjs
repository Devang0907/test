const request = require("supertest");
const { createApp } = require("../app");

function makeFakePrisma() {
  const incidents = new Map();

  function now() {
    return new Date("2026-03-12T00:00:00.000Z");
  }

  const incidentModel = {
    async findFirst({ where }) {
      const equals = where?.title?.equals;
      if (!equals) return null;
      const target = String(equals).toLowerCase();
      for (const i of incidents.values()) {
        if (i.title.toLowerCase() === target) return i;
      }
      return null;
    },
    async create({ data }) {
      const id = "00000000-0000-0000-0000-000000000001";
      const createdAt = now();
      const incident = {
        id,
        title: data.title,
        severity: data.severity,
        status: data.status,
        assignedEngineer: data.assignedEngineer ?? null,
        version: 0,
        createdAt,
        updatedAt: createdAt,
      };
      incidents.set(id, incident);
      return incident;
    },
    async findMany() {
      return Array.from(incidents.values());
    },
    async findUnique({ where }) {
      return incidents.get(where.id) || null;
    },
    async updateMany({ where, data }) {
      const current = incidents.get(where.id);
      if (!current) return { count: 0 };
      if (current.version !== where.version) return { count: 0 };

      if (data.status !== undefined) current.status = data.status;
      if (data.assignedEngineer !== undefined)
        current.assignedEngineer = data.assignedEngineer;
      if (data.version?.increment) current.version += data.version.increment;
      current.updatedAt = now();
      return { count: 1 };
    },
  };

  const tx = { incident: incidentModel };

  return {
    incident: incidentModel,
    $queryRaw: async () => 1,
    $transaction: async (fn) => fn(tx),
  };
}

describe("Incident lifecycle (BDD)", () => {
  it("Given an incident exists, when an engineer resolves it, then the status should become resolved", async () => {
    const prisma = makeFakePrisma();
    const realtime = { broadcast: () => {} };
    const enqueueCriticalAlert = async () => {};
    const app = createApp({ prisma, realtime, enqueueCriticalAlert });

    const created = await request(app).post("/incidents").send({
      title: "Payments API latency spike",
      severity: "medium",
    });

    expect(created.statusCode).toBe(201);
    expect(created.body.status).toBe("open");
    expect(created.body.version).toBe(0);

    const resolved = await request(app)
      .patch(`/incidents/${created.body.id}`)
      .send({ status: "resolved", version: created.body.version });

    expect(resolved.statusCode).toBe(200);
    expect(resolved.body.status).toBe("resolved");
    expect(resolved.body.version).toBe(1);
  });
});

