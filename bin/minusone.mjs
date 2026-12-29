#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { hints, parse, shortest } from "../site/quality.js";

const HELP = `minusone [FILE ...] [--least NUMBER]     how short may a new password be?

  minusone                                  the settings of this machine
  minusone pwquality.conf --least 14

Without FILE it reads /etc/security/pwquality.conf.d, /etc/security/pwquality.conf and the lines with
pam_pwquality.so in /etc/pam.d. Files are only read, and it never asks for a password. - is the standard input.

  --least  so many characters are wanted; without it the number behind minlen
  --json   print the result as JSON
  --help   show this

Exit code: 0 no shorter password passes, 1 a shorter one does or a line stops the reading, 2 could not run`;

const stop = (why) => { console.error(`minusone: ${why}`); process.exit(2); };
let o;
try { o = parseArgs({ allowPositionals: true, options: { least: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean" } } }); } catch (e) { stop(e.message); }
if (o.values.help) { console.log(HELP); process.exit(0); }
if (o.values.least !== undefined && !/^\d{1,3}$/.test(o.values.least)) stop("--least needs a whole number");

const CONF = "/etc/security/pwquality.conf", PAM = "/etc/pam.d";
let files = o.positionals, own = !files.length;
if (own) {
  const inside = (dir, fits) => (existsSync(dir) ? readdirSync(dir).sort().filter(fits).map((f) => `${dir}/${f}`) : []);
  const uses = (f) => { try { return /^[^#\n]*\bpassword\b.*\bpam_pwquality\.so\b/m.test(readFileSync(f, "utf8")); } catch { return false; } };
  const pam = inside(PAM, () => true).filter(uses);
  if (!pam.length) console.error("minusone: no file in /etc/pam.d uses pam_pwquality.so, so these settings may have no effect");
  files = [...inside(`${CONF}.d`, (f) => f.endsWith(".conf")), CONF, ...pam.slice(0, 1)].filter((f) => existsSync(f));
}
const lines = [];
try { for (const f of files) readFileSync(f === "-" ? 0 : f, "utf8").replace(/\n$/, "").split("\n").forEach((text, i) => lines.push({ at: `${f}:${i + 1}`, text })); } catch (e) { stop(e.message); }
if (!lines.length) stop("there are no settings to read");

const file = parse(lines.map((l) => l.text).join("\n")), { set } = file;
if (set.minlen > 200 || [set.dcredit, set.ucredit, set.lcredit, set.ocredit].some((c) => c < -50)) stop("these numbers are too large to work with");
const s = shortest(set), want = Number(o.values.least ?? set.minlen), tips = hints(file).map((h) => ({ at: lines[h.line - 1].at, text: h.text }));
if (o.values.json) console.log(JSON.stringify({ minlen: set.minlen, shortest: s.n, example: s.example, wanted: want, hints: tips }, null, 2));
else {
  console.log(`minlen says ${set.minlen}. The shortest password that passes has ${s.n} characters${s.example ? `, for example ${s.example}` : ""}.`);
  for (const t of tips) console.log(`\n${t.at}: ${t.text}`);
  if (own && !set.enforce_for_root) console.log("\nroot may set any password for others: enforce_for_root is not there.");
}
process.exitCode = s.n < want || file.broken ? 1 : 0;
