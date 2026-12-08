const { JsonFormatter } = require("@cucumber/cucumber");

function isTextAttachment(attachment) {
  const mimeType = String(attachment?.mediaType || attachment?.mime_type || "").toLowerCase();
  return mimeType.startsWith("text/") || mimeType === "application/json";
}

class JsonNoBinaryFormatter extends JsonFormatter {
  getStepData(options) {
    const filteredAttachments = (options.testStepAttachments || []).filter(isTextAttachment);
    return super.getStepData({
      ...options,
      testStepAttachments: filteredAttachments
    });
  }
}

module.exports = JsonNoBinaryFormatter;
