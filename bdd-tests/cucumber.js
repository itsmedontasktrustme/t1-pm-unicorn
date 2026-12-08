const fs = require("fs");
const path = require("path");

const reportsDir = path.join(__dirname, "reports");
fs.mkdirSync(reportsDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");

module.exports = {
  default: {
    require: ["support/**/*.js", "steps/**/*.js"],
    format: [
      "progress-bar",
      "summary",
      `html:reports/cucumber-report-${stamp}.html`,
      `./formatters/json-no-binary-formatter.js:reports/cucumber-report-${stamp}.json`
    ]
  }
};
