// Low-level Google Sheets client for the Vedantha College platform.
//
// The service account JSON comes from the GOOGLE_SERVICE_ACCOUNT_JSON
// environment variable (server-side only — never log it, never send it to
// the client). The spreadsheet id comes from GOOGLE_SHEETS_SPREADSHEET_ID
// (default: the "Vedantha College - Academic Database" workbook).
//
// The higher layers (sheets-map.ts, sheets-db.ts) only talk to the
// `SheetsClient` interface, so unit tests can substitute an in-memory
// fake without touching the real workbook.

import { google, type sheets_v4 } from "googleapis";

export const DEFAULT_SPREADSHEET_ID = "1xOMxnJUyiKHugk_ph770liv6Tway9-hmg6sbfLFZE5A";
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export function sheetsConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
}

export function getSpreadsheetId(): string {
  return process.env.GOOGLE_SHEETS_SPREADSHEET_ID || DEFAULT_SPREADSHEET_ID;
}

/** Error type for Sheets API failures — carries an HTTP status for the route layer. */
export class SheetsError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "SheetsError";
    this.status = status;
  }
}

export interface SheetsClient {
  /** Titles of all tabs in the workbook. */
  listSheets(): Promise<string[]>;
  /** Values of a range in A1 notation (e.g. `Users!A1:Q1000`). Empty when the range is blank. */
  getValues(range: string): Promise<string[][]>;
  /** Overwrite a range with the given rows. */
  updateValues(range: string, values: string[][]): Promise<void>;
  /**
   * Blank the cells in a range (values only, formatting untouched).
   * Needed because values.update only overwrites the cells it is given:
   * rewriting a tab with fewer rows leaves the old trailing rows in
   * place unless they are cleared explicitly.
   */
  clearValues(range: string): Promise<void>;
  /** Append rows at the end of a tab (range is the tab name, e.g. `Users`). */
  appendValues(range: string, values: string[][]): Promise<void>;
  /** Write several ranges in one request. */
  batchUpdateValues(data: { range: string; values: string[][] }[]): Promise<void>;
  /** Create a new tab with the given title. */
  addSheet(title: string): Promise<void>;
}

function quoteTab(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function rangeOf(title: string, range: string): string {
  return `${quoteTab(title)}!${range}`;
}

/** Parse the service-account JSON. Throws a readable error — never logs the JSON. */
export function parseServiceAccount(): { email: string; key: string } {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SheetsError(
      "GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON. Paste the full service-account JSON file contents as the Vercel env var (see backend/SHEETS_SETUP.md).",
      503,
    );
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.client_email !== "string" || typeof obj.private_key !== "string") {
    throw new SheetsError(
      "GOOGLE_SERVICE_ACCOUNT_JSON is missing client_email or private_key. Download the JSON key for the service account and paste the whole file as the Vercel env var (see backend/SHEETS_SETUP.md).",
      503,
    );
  }
  return { email: obj.client_email, key: obj.private_key };
}

class GoogleSheetsClient implements SheetsClient {
  private api: sheets_v4.Sheets;
  private spreadsheetId: string;

  constructor() {
    const { email, key } = parseServiceAccount();
    const auth = new google.auth.JWT({
      email,
      key,
      scopes: [SHEETS_SCOPE],
    });
    this.api = google.sheets({ version: "v4", auth });
    this.spreadsheetId = getSpreadsheetId();
  }

  private wrap(err: unknown): never {
    // googleapis errors carry .code (HTTP status) and a message that
    // often names the missing permission — surface it readably.
    const e = err as { code?: number; message?: string };
    const status = typeof e?.code === "number" ? e.code : 502;
    const detail = typeof e?.message === "string" ? e.message : "Google Sheets request failed.";
    throw new SheetsError(
      `Google Sheets error (${status}): ${detail} Check that the sheet is shared with the service account as Editor and that the Sheets API is enabled.`,
      status === 401 || status === 403 ? 503 : 502,
    );
  }

  async listSheets(): Promise<string[]> {
    try {
      const res = await this.api.spreadsheets.get({ spreadsheetId: this.spreadsheetId });
      return (res.data.sheets ?? [])
        .map((s) => s.properties?.title)
        .filter((t): t is string => Boolean(t));
    } catch (err) {
      this.wrap(err);
    }
  }

  async getValues(range: string): Promise<string[][]> {
    try {
      const res = await this.api.spreadsheets.values.get({
        spreadsheetId: this.spreadsheetId,
        range,
      });
      return (res.data.values ?? []).map((row) =>
        (row as unknown[]).map((c) => (c == null ? "" : String(c))),
      );
    } catch (err) {
      this.wrap(err);
    }
  }

  async updateValues(range: string, values: string[][]): Promise<void> {
    try {
      await this.api.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range,
        valueInputOption: "USER_ENTERED",
        requestBody: { values },
      });
    } catch (err) {
      this.wrap(err);
    }
  }

  async clearValues(range: string): Promise<void> {
    try {
      await this.api.spreadsheets.values.clear({
        spreadsheetId: this.spreadsheetId,
        range,
      });
    } catch (err) {
      this.wrap(err);
    }
  }

  async appendValues(range: string, values: string[][]): Promise<void> {
    try {
      await this.api.spreadsheets.values.append({
        spreadsheetId: this.spreadsheetId,
        range,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values },
      });
    } catch (err) {
      this.wrap(err);
    }
  }

  async batchUpdateValues(data: { range: string; values: string[][] }[]): Promise<void> {
    try {
      await this.api.spreadsheets.values.batchUpdate({
        spreadsheetId: this.spreadsheetId,
        requestBody: {
          valueInputOption: "USER_ENTERED",
          data: data.map((d) => ({ range: d.range, values: d.values })),
        },
      });
    } catch (err) {
      this.wrap(err);
    }
  }

  async addSheet(title: string): Promise<void> {
    try {
      await this.api.spreadsheets.batchUpdate({
        spreadsheetId: this.spreadsheetId,
        requestBody: { requests: [{ addSheet: { properties: { title } } }] },
      });
    } catch (err) {
      this.wrap(err);
    }
  }
}

/** Build the real Google Sheets client. Throws SheetsError when unconfigured. */
export function createSheetsClient(): SheetsClient {
  if (!sheetsConfigured()) {
    throw new SheetsError(
      "Google Sheets is not configured. Set GOOGLE_SERVICE_ACCOUNT_JSON (and optionally GOOGLE_SHEETS_SPREADSHEET_ID) in the Vercel project settings — see backend/SHEETS_SETUP.md.",
      503,
    );
  }
  return new GoogleSheetsClient();
}
