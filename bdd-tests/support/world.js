const { setWorldConstructor, World } = require("@cucumber/cucumber");
const { chromium } = require("playwright");
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

class HomekeeperWorld extends World {
  constructor(options) {
    super(options);
    this.baseUrl = process.env.BASE_URL || "http://localhost:80";
    this.oidcAdminUrl = process.env.OIDC_ADMIN_URL || "http://localhost:8080";
    this.accounts = new Map();
    this.households = new Map();
    this.housemates = new Map();
    this.invitations = new Map();
    this.tasks = new Map();
    this.constants = new Map();
    this.residentIds = new Map();
    this.householdIds = new Map();
    this.taskIds = new Map();
    this.previousInvitationCodes = new Map();
    this.currentAccount = null;
    this.currentSessionId = null;
    this.auditStartId = 0;
    this.lastApiResponse = null;
    this.hasHouseholdDescriptionColumn = null;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.db = null;
  }

  async init() {
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== "false"
    });
    this.context = await this.browser.newContext();
    this.page = await this.context.newPage();

    this.db = await mysql.createConnection({
      host: process.env.DATABASE_HOST || "127.0.0.1",
      port: Number(process.env.DATABASE_PORT || 3306),
      user: process.env.DATABASE_USER || "root",
      password: process.env.DATABASE_PASSWORD || fs.readFileSync(path.join(__dirname, "../../db/password.txt"), "utf8").trim(),
      database: process.env.DATABASE_DB || "homekeeper",
      timezone: "Z"
    });

    const [[auditRow]] = await this.db.execute("SELECT COALESCE(MAX(id), 0) AS maxId FROM audit");
    this.auditStartId = Number(auditRow?.maxId) || 0;

    const [descCols] = await this.db.execute(
      `SELECT 1 FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'household' AND COLUMN_NAME = 'description'`
    );
    this.hasHouseholdDescriptionColumn = descCols.length > 0;
  }

  async cleanup() {
    if (this.context) await this.context.close();
    if (this.browser) await this.browser.close();
    if (this.db) await this.db.end();
  }

  getAccount(alias) {
    const account = this.accounts.get(alias);
    if (!account) {
      throw new Error(`Unknown Google account alias "${alias}". Define it in Background.`);
    }
    return account;
  }

  getHousehold(alias) {
    const household = this.households.get(alias);
    if (!household) {
      throw new Error(`Unknown household alias "${alias}". Define it in Background.`);
    }
    return household;
  }

  getHousemate(alias) {
    const housemate = this.housemates.get(alias);
    if (!housemate) {
      throw new Error(`Unknown housemate alias "${alias}". Define it in Background.`);
    }
    return housemate;
  }

  getInvitation(alias) {
    const invitation = this.invitations.get(alias);
    if (!invitation) {
      throw new Error(`Unknown invitation alias "${alias}". Define it in Background.`);
    }
    return invitation;
  }

  getTask(alias) {
    const task = this.tasks.get(alias);
    if (!task) {
      throw new Error(`Unknown task alias "${alias}". Define it in Background.`);
    }
    return task;
  }

  /**
   * Replaces {constantName} from Background constants and {alias.field} from Background accounts, households, invitations, or tasks.
   */
  resolvePlaceholders(text) {
    return text.replace(/\{([^}]+)\}/g, (match, expr) => {
      const trimmed = expr.trim();
      const repeatMatch = /^repeat:(\d+):(.)$/i.exec(trimmed);
      if (repeatMatch) {
        return repeatMatch[2].repeat(Number(repeatMatch[1]));
      }
      if (this.constants.has(trimmed)) {
        return this.constants.get(trimmed);
      }

      const dotIndex = trimmed.lastIndexOf(".");
      if (dotIndex !== -1) {
        const alias = trimmed.slice(0, dotIndex).trim();
        const field = trimmed.slice(dotIndex + 1).trim();
        const source = this.accounts.has(alias)
          ? this.accounts.get(alias)
          : this.households.has(alias)
            ? this.households.get(alias)
            : this.housemates.has(alias)
              ? this.housemates.get(alias)
              : this.invitations.has(alias)
                ? this.invitations.get(alias)
                : this.tasks.has(alias)
                  ? this.tasks.get(alias)
                  : null;
        if (!source) {
          throw new Error(`Unknown alias "${alias}". Define it in Background.`);
        }
        if (!(field in source)) {
          throw new Error(`Unknown field "${field}" for alias "${alias}".`);
        }
        return source[field];
      }

      throw new Error(`Unknown placeholder "{${trimmed}}". Define it in Background constants, accounts, households, invitations, or tasks.`);
    });
  }

  /**
   * Configures the identity that the local OIDC mock server (e.g. oauth2-mock-server)
   * will issue in the next JWT token (sub, name, email).
   */
  async selectOidcAccount(account) {
    const res = await fetch(`${this.oidcAdminUrl}/test/next-user`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sub: account.sub,
        name: account.name || null,
        email: account.email,
        createdAt: account.createdAt || null
      })
    });
    if (!res.ok) {
      throw new Error(`OIDC mock server rejected next-user (${res.status})`);
    }
  }
}

setWorldConstructor(HomekeeperWorld);
