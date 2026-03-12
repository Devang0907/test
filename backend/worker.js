require("dotenv").config();

const { Worker } = require("bullmq");
const { redisConnection } = require("./queue");
const { sendCriticalIncidentEmail } = require("./email");

const connection = redisConnection();

function slackMock(message) {
  // eslint-disable-next-line no-console
  console.log(`[SLACK_MOCK] ${message}`);
}

const worker = new Worker(
  "incident-alerts",
  async (job) => {
    if (job.name !== "critical-incident-created") return;

    const to = "rakholiyadevang1712@gmail.com";
    const { incident } = job.data || {};
    if (!incident || !incident.id) {
      throw new Error("Missing incident payload");
    }

    await sendCriticalIncidentEmail({ to, incident });
    slackMock(`Critical incident created: ${incident.title} (${incident.id})`);
  },
  { connection }
);

worker.on("failed", (job, err) => {
  // eslint-disable-next-line no-console
  console.error(`[worker] job failed`, job?.id, err);
});

worker.on("completed", (job) => {
  // eslint-disable-next-line no-console
  console.log(`[worker] job completed`, job.id);
});

