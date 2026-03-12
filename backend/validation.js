const SEVERITIES = new Set(["low", "medium", "critical"]);
const STATUSES = new Set(["open", "investigating", "resolved", "closed"]);

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function isValidName(name) {
  return /^[a-zA-Z]+$/.test(name);
}

function validateSeverity(severity) {
  if (!SEVERITIES.has(severity)) {
    return {
      ok: false,
      message: "Severity must be low, medium, or critical",
    };
  }
  return { ok: true };
}

function validateStatus(status) {
  if (!STATUSES.has(status)) {
    return {
      ok: false,
      message: "Invalid status",
    };
  }
  return { ok: true };
}

module.exports = {
  SEVERITIES,
  STATUSES,
  isNonEmptyString,
  validateSeverity,
  validateStatus,
  isValidName,
};

