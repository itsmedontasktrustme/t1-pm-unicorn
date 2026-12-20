/*
 * HK-280 Resident nickname (BR-RES-05 … 07): the name other residents see.
 * Default: the first word of the Google name, cut to 20 characters (an e-mail prefix or "Resident"
 * when the name is empty). Edited by the resident: 1–20 characters after trimming, not unique.
 */
const NICKNAME_MAX = 20;
const NICKNAME_MESSAGE = "Please enter a nickname (max 20 characters)";

/** Default nickname from the Google name (or the e-mail when there is no name). */
function nicknameOf(name, email) {
  const first = String(name || "").trim().split(/\s+/)[0];
  const fallback = typeof email === "string" && email.includes("@") ? email.split("@")[0].trim() : "";
  return Array.from(first || fallback || "Resident").slice(0, NICKNAME_MAX).join("");
}

/** The trimmed nickname, or null when it is empty or longer than 20 characters. */
function cleanNickname(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  return length >= 1 && length <= NICKNAME_MAX ? trimmed : null;
}

module.exports = { NICKNAME_MAX, NICKNAME_MESSAGE, nicknameOf, cleanNickname };
