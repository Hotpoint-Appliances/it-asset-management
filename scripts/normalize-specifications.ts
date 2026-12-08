// Splits each asset's old free-text Specifications ("i5/8GB/256GB SSD/Win 10/Office 2016 HB")
// into the four Settings -> Specifications options (RAM, storage, processor, operating system),
// keeping whatever the lists don't cover (Office version, screen size, DVD-RW...) as Other
// details. The original text is backed up in assets.specifications_legacy.
//
//   npm run specs:normalize -- [--report <file.md>]
//       Dry run: changes nothing, prints a summary and writes the full report (default
//       specifications-report.md in the current folder) for review.
//   npm run specs:normalize -- --apply --as <admin email> [--report <file.md>]
//       Applies the same plan in one transaction, writing an audit-log entry per changed field
//       credited to that user.
//
// Run it once, right after migration 016 is deployed. It only touches assets that still have
// Specifications text, no specification options and no legacy backup, so a re-run skips rows it
// already did. A value it can't read at all is left exactly as it is and listed in the report.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Pool } from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));

type Kind = "ram" | "storage" | "processor" | "os";
const KINDS: Kind[] = ["ram", "storage", "processor", "os"];
const KIND_LABEL: Record<Kind, string> = {
  ram: "RAM",
  storage: "Storage",
  processor: "Processor",
  os: "OS",
};
const KIND_COLUMN: Record<Kind, string> = {
  ram: "ram_option_id",
  storage: "storage_option_id",
  processor: "processor_option_id",
  os: "os_option_id",
};

/** Values agreed by hand, by asset tag, for text that holds no specifications at all. Applied
 * only while the asset still has the text listed here. */
const OVERRIDES: Record<string, { was: string; use: string }> = {
  reserved7: { was: "11/25/2026", use: "i5/16GB/256GB SSD" },
};

export interface ParsedSpecs {
  ram: string | null;
  storage: string | null;
  processor: string | null;
  os: string | null;
  /** What becomes Other details; null when nothing is left over. */
  extras: string | null;
  /** Guesses and corrections worth a human look. */
  notes: string[];
}

export interface SourceRow {
  id: string;
  tag: string;
  category: string;
  specifications: string;
}

export interface PlannedRow extends SourceRow {
  /** True when nothing could be read: the asset is left exactly as it is. */
  skipped: boolean;
  parsed: ParsedSpecs;
  optionIds: Record<Kind, number | null>;
}

const MOBILE_CATEGORY = /phone|tablet/i;

function cleanText(text: string): string {
  return text
    .replace(/[“”″�]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/(\d)\s+"/g, '$1"')
    .trim();
}

function sizeLabel(value: number, unit: "GB" | "TB"): string {
  return `${value}${unit}`;
}

/** Reads one Specifications value. Pure: option ids are resolved later. */
export function parseSpecifications(text: string, category: string): ParsedSpecs {
  const source = cleanText(text);
  const notes: string[] = [];
  const extras: { at: number; text: string }[] = [];
  let work = source;
  let ram: string | null = null;
  let storage: string | null = null;
  let processor: string | null = null;
  let os: string | null = null;

  /** Runs `pattern` over what's still unread, hands each match to `take` and blanks it out so
   * later patterns and the leftovers never see it again. */
  const consume = (pattern: RegExp, take: (m: RegExpExecArray) => void) => {
    const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
    let m: RegExpExecArray | null;
    const hits: RegExpExecArray[] = [];
    while ((m = re.exec(work))) hits.push(m);
    for (const hit of hits) {
      take(hit);
      work = work.slice(0, hit.index) + "\u0001".repeat(hit[0].length) + work.slice(hit.index + hit[0].length);
    }
  };

  // Office first: its "H/B" would otherwise split on the slash.
  consume(/\b(?:ms\s+)?(?:office|off)\s*(?:20)?(\d{2})\s*(h\s*\/\s*[bso]|h[bso])?(?![a-z])/i, (m) => {
    const edition = m[2] ? ` H/${m[2].slice(-1).toUpperCase()}` : "";
    extras.push({ at: m.index, text: `Office 20${m[1]}${edition}` });
  });
  consume(/\b20(\d{2})\s+MS\b/i, (m) => {
    extras.push({ at: m.index, text: `Office 20${m[1]}` });
    notes.push(`"${m[0]}" read as Office 20${m[1]}`);
  });
  consume(/\b\d+(?:\.\d+)?\s*GHz(?:\s+\w+\s+core)?/i, (m) => {
    extras.push({ at: m.index, text: m[0] });
  });

  consume(/\bwin(?:dows)?\s*(7|8\.1|10|11)(?:\s*pro)?\b/i, (m) => {
    const version = m[1];
    const name = version === "10" || version === "11" ? `Windows ${version} Pro` : `Windows ${version}`;
    if (os && os !== name) notes.push(`Second OS "${m[0]}" ignored`);
    os ??= name;
  });

  const setProcessor = (name: string, raw: string) => {
    if (processor && processor !== name) notes.push(`Second processor "${raw}" ignored`);
    processor ??= name;
  };
  consume(/\b(?:intel|interl)?\s*core\s+(i[357])\b/i, (m) => setProcessor(`Intel Core ${m[1].toLowerCase()}`, m[0]));
  consume(/\b(i[357])(?:-(\d{4,5}[a-z]*))?\b/i, (m) => {
    setProcessor(`Intel Core ${m[1].toLowerCase()}`, m[0]);
    if (m[2]) extras.push({ at: m.index, text: `${m[1].toLowerCase()}-${m[2].toUpperCase()}` });
  });
  consume(/\bm1\s*pro\b/i, (m) => setProcessor("Apple M1 Pro", m[0]));
  consume(/\bm([34])\b/i, (m) => setProcessor(`Apple M${m[1]}`, m[0]));

  // Storage that says its drive type.
  consume(/\b(\d+)\s*(GB|TB)?\s*(SSD|HDD)\b/i, (m) => {
    let value = Number(m[1]);
    const unit = (m[2]?.toUpperCase() as "GB" | "TB" | undefined) ?? "GB";
    const type = m[3].toUpperCase();
    if (value === 250 && unit === "GB" && type === "SSD") {
      value = 256;
      notes.push(`250GB SSD read as 256GB SSD`);
    }
    if (!m[2]) notes.push(`"${m[0]}" read as ${value}GB ${type}`);
    const name = `${sizeLabel(value, unit)} ${type}`;
    if (storage) {
      notes.push(`Second drive "${m[0]}" kept in Other details`);
      extras.push({ at: m.index, text: name });
    } else storage = name;
  });

  // A size that says it's RAM ("8 GB RAM").
  consume(/\b(\d+)\s*GB\s*(?:of\s+)?RAM\b/i, (m) => {
    if (ram) notes.push(`Second RAM "${m[0]}" ignored`);
    ram ??= sizeLabel(Number(m[1]), "GB");
  });

  // Every other size, in the order written.
  const sizes: { at: number; raw: string; value: number; unit: "GB" | "TB"; unitWritten: boolean }[] = [];
  consume(/\b(\d+)\s*(GB|TB)?(?![\w."])/i, (m) => {
    const unit = (m[2]?.toUpperCase() as "GB" | "TB" | undefined) ?? "GB";
    sizes.push({ at: m.index, raw: m[0], value: Number(m[1]), unit, unitWritten: !!m[2] });
  });

  if (MOBILE_CATEGORY.test(category)) {
    // Phones and tablets: the smaller number is RAM, the larger is storage, and storage has no
    // drive type. "32GB/3GB" is 3GB RAM, 32GB storage.
    const sorted = [...sizes].sort((a, b) => a.value * (a.unit === "TB" ? 1024 : 1) - b.value * (b.unit === "TB" ? 1024 : 1));
    if (sorted.length >= 2) {
      ram ??= sizeLabel(sorted[0].value, sorted[0].unit);
      storage ??= sizeLabel(sorted[sorted.length - 1].value, sorted[sorted.length - 1].unit);
      if (sizes[0] !== sorted[0]) notes.push(`Written storage first: RAM taken as the smaller number`);
      for (const extra of sorted.slice(1, -1)) extras.push({ at: extra.at, text: extra.raw });
    } else if (sorted.length === 1) {
      const only = sorted[0];
      if (only.value >= 16) {
        storage ??= sizeLabel(only.value, only.unit);
        notes.push(`Single size ${only.raw} taken as storage`);
      } else {
        ram ??= sizeLabel(only.value, only.unit);
        notes.push(`Single size ${only.raw} taken as RAM`);
      }
    }
  } else {
    for (const size of sizes) {
      if (!ram && size.unit === "GB" && size.unitWritten && size.value <= 64) {
        ram = sizeLabel(size.value, size.unit);
        continue;
      }
      if (storage) {
        notes.push(`Extra size "${size.raw}" kept in Other details`);
        extras.push({ at: size.at, text: size.raw });
        continue;
      }
      // No drive type written: 128/256/512GB are SSD sizes; 320/500GB and 1TB are HDD sizes on
      // the older laptops that write them bare.
      const type = size.unit === "GB" && [128, 256, 512].includes(size.value) ? "SSD" : "HDD";
      storage = `${sizeLabel(size.value, size.unit)} ${type}`;
      notes.push(`"${size.raw}" inferred as ${storage}`);
    }
  }

  // Whatever is left, piece by piece.
  const leftover = /[^\/,\u0001]+/g;
  let piece: RegExpExecArray | null;
  while ((piece = leftover.exec(work))) {
    let text = piece[0].trim();
    if (!text || /^["'\-.]+$/.test(text)) continue;
    text = text
      .replace(/^dvd\s*-?\s*rw$/i, "DVD-RW")
      .replace(/^touch\s*screen$/i, "Touchscreen");
    extras.push({ at: piece.index, text });
  }

  extras.sort((a, b) => a.at - b.at);
  return {
    ram,
    storage,
    processor,
    os,
    extras: extras.length ? extras.map((e) => e.text).join(", ") : null,
    notes,
  };
}

/** Names to ids, case-insensitively, per kind. */
export type OptionIndex = Record<Kind, Map<string, number>>;

export function planNormalization(rows: SourceRow[], options: OptionIndex): PlannedRow[] {
  return rows.map((row) => {
    const override = OVERRIDES[row.tag];
    const useOverride = override && cleanText(row.specifications) === override.was;
    const parsed = parseSpecifications(useOverride ? override.use : row.specifications, row.category);
    if (useOverride) parsed.notes.unshift(`Agreed by hand: "${override.use}"`);

    const optionIds = { ram: null, storage: null, processor: null, os: null } as Record<Kind, number | null>;
    const missing: string[] = [];
    for (const kind of KINDS) {
      const name = parsed[kind];
      if (!name) continue;
      const id = options[kind].get(name.toLowerCase());
      if (id == null) {
        parsed.notes.push(`No ${KIND_LABEL[kind]} option "${name}": kept in Other details`);
        missing.push(name);
        parsed[kind] = null;
      } else optionIds[kind] = id;
    }
    if (missing.length) parsed.extras = [...missing, parsed.extras].filter(Boolean).join(", ");

    const skipped = KINDS.every((kind) => optionIds[kind] == null);
    if (skipped) parsed.notes.push("Nothing recognised: left as it is");
    return { ...row, skipped, parsed, optionIds };
  });
}

function cell(value: string | null): string {
  return (value ?? "–").replace(/\|/g, "\\|");
}

/** The review report: one line per distinct value (with every asset tag when it needs a look). */
export function renderReport(plan: PlannedRow[], title: string): string {
  const groups = new Map<string, PlannedRow[]>();
  for (const row of plan) {
    const key = `${row.category}\u0000${row.specifications}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const header =
    "| Assets | Category | Specifications now | RAM | Storage | Processor | OS | Other details | Notes |\n" +
    "|---|---|---|---|---|---|---|---|---|";
  const line = (rows: PlannedRow[], withTags: boolean) => {
    const { parsed, category, specifications } = rows[0];
    const assets = withTags ? rows.map((r) => r.tag).join(", ") : String(rows.length);
    return `| ${cell(assets)} | ${cell(category)} | ${cell(specifications)} | ${cell(parsed.ram)} | ${cell(parsed.storage)} | ${cell(parsed.processor)} | ${cell(parsed.os)} | ${cell(parsed.extras)} | ${cell(parsed.notes.join("; ") || null)} |`;
  };
  const sorted = [...groups.values()].sort(
    (a, b) => a[0].category.localeCompare(b[0].category) || a[0].specifications.localeCompare(b[0].specifications),
  );
  const flagged = sorted.filter((rows) => rows[0].parsed.notes.length);
  const clean = sorted.filter((rows) => !rows[0].parsed.notes.length);
  const skipped = plan.filter((r) => r.skipped).length;

  return [
    `# ${title}`,
    "",
    `${plan.length} assets with Specifications text: ${plan.length - skipped} to split, ${skipped} left as they are.`,
    "",
    `## Needs a look (${flagged.reduce((n, rows) => n + rows.length, 0)} assets)`,
    "",
    "Guesses, typo fixes and anything left as it is, with every asset tag.",
    "",
    header,
    ...flagged.map((rows) => line(rows, true)),
    "",
    `## Read as written (${clean.reduce((n, rows) => n + rows.length, 0)} assets)`,
    "",
    header,
    ...clean.map((rows) => line(rows, false)),
    "",
  ].join("\n");
}

function loadEnvLocal() {
  const envPath = resolve(__dirname, "..", ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    const value = rawValue.split("#")[0].trim();
    if (value && !process.env[key]) process.env[key] = value;
  }
}

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const asEmail = argValue(args, "--as");
  const reportPath = resolve(argValue(args, "--report") ?? "specifications-report.md");
  if (apply && !asEmail) {
    console.error("--apply needs --as <admin email>: the audit log credits the changes to that user.");
    process.exit(1);
  }

  loadEnvLocal();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set (checked the environment and .env.local).");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    const optionRows = await client.query<{ id: number; kind: Kind; name: string }>(
      "SELECT id, kind, name FROM specification_options",
    );
    const options: OptionIndex = { ram: new Map(), storage: new Map(), processor: new Map(), os: new Map() };
    for (const o of optionRows.rows) options[o.kind]?.set(o.name.toLowerCase(), o.id);

    const source = await client.query<SourceRow>(
      `SELECT a.id, a.asset_tag AS tag, c.name AS category, a.specifications
         FROM assets a JOIN categories c ON c.id = a.category_id
        WHERE btrim(coalesce(a.specifications, '')) <> ''
          AND a.specifications_legacy IS NULL
          AND a.ram_option_id IS NULL AND a.storage_option_id IS NULL
          AND a.processor_option_id IS NULL AND a.os_option_id IS NULL
        ORDER BY a.asset_tag`,
    );
    const plan = planNormalization(source.rows, options);
    const title = `Specifications normalization: ${apply ? "applied" : "dry run"} ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
    writeFileSync(reportPath, renderReport(plan, title), "utf8");

    const toApply = plan.filter((r) => !r.skipped);
    console.log(`${plan.length} assets with Specifications text; ${toApply.length} to split, ${plan.length - toApply.length} left as they are.`);
    console.log(`${plan.filter((r) => r.parsed.notes.length).length} need a look. Report: ${reportPath}`);
    if (!apply) {
      console.log("Dry run: nothing changed. Re-run with --apply --as <admin email> to apply.");
      return;
    }

    const actor = await client.query<{ id: string }>(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
        WHERE lower(u.email) = lower($1) AND r.name = 'admin' AND u.is_active`,
      [asEmail],
    );
    if (!actor.rows[0]) {
      console.error(`No admin user with the email ${asEmail}.`);
      process.exitCode = 1;
      return;
    }
    const performedBy = actor.rows[0].id;
    const note = "Split from the old Specifications text";

    await client.query("BEGIN");
    let done = 0;
    for (const row of toApply) {
      const { optionIds, parsed } = row;
      const updated = await client.query(
        `UPDATE assets
            SET ram_option_id = $2, storage_option_id = $3, processor_option_id = $4, os_option_id = $5,
                specifications = $6, specifications_legacy = specifications
          WHERE id = $1 AND specifications_legacy IS NULL AND specifications = $7`,
        [row.id, optionIds.ram, optionIds.storage, optionIds.processor, optionIds.os, parsed.extras, row.specifications],
      );
      if (updated.rowCount !== 1) continue; // changed since it was read
      const audit = async (field: string, oldValue: string | null, newValue: string | null) =>
        client.query(
          `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, new_value, note, performed_by)
             VALUES ($1, 'updated', $2, $3, $4, $5, $6)`,
          [row.id, field, oldValue, newValue, note, performedBy],
        );
      for (const kind of KINDS) {
        if (optionIds[kind] != null) await audit(KIND_COLUMN[kind], null, String(optionIds[kind]));
      }
      if (parsed.extras !== row.specifications) await audit("specifications", row.specifications, parsed.extras);
      done++;
    }
    await client.query("COMMIT");
    console.log(`Applied to ${done} assets.`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
