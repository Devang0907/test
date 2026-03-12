const { Queue } = require("bullmq");
const IORedis = require("ioredis");

function redisConnection() {
  const url = process.env.REDIS_URL || "redis://localhost:6379";
  return new IORedis(url, {
    maxRetriesPerRequest: null,
  });
}

const connection = redisConnection();

const alertQueue = new Queue("incident-alerts", {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: 200,
    removeOnFail: 200,
  },
});

async function enqueueCriticalAlert(payload) {
  return await alertQueue.add("critical-incident-created", payload);
}

module.exports = { alertQueue, enqueueCriticalAlert, redisConnection };

