/** Reads the settings of pam_pwquality and applies them to a password like libpwquality 1.4.5. */

const NUMBERS = { difok: 1, minlen: 8, dcredit: 0, ucredit: 0, lcredit: 0, ocredit: 0, minclass: 0, maxrepeat: 0, maxclassrepeat: 0, maxsequence: 0, gecoscheck: 0, dictcheck: 1, usercheck: 1, usersubstr: 0, enforcing: 1, retry: 1 };
const TEXTS = { badwords: "", dictpath: "" };
const FLAGS = { enforce_for_root: false, local_users_only: false };
export const DEFAULTS = { ...NUMBERS, ...TEXTS, ...FLAGS };

/** Lines of pwquality.conf, and lines of /etc/pam.d with pam_pwquality.so. What stands on the PAM line wins. */
export function parse(source) {
  const set = { ...DEFAULTS }, from = {}, errors = [], later = [];
  let broken = 0;
  /** True if the library takes the line. */
  const put = (word, value, line) => {
    const name = word.toLowerCase();
    if (name in NUMBERS) {
      if (!/^[+-]?\d+$/.test(value ?? "") || Math.abs(Number(value)) > 2147483647) return `${word} needs a whole number and nothing behind it`;
      const n = Number(value);
      if (name === "minlen" && n < 6) errors.push({ line, text: "minlen is never less than 6, so 6 is used." });
      set[name] = name === "minlen" ? Math.max(6, n) : name === "minclass" ? Math.min(4, n) : n;
    } else if (name in TEXTS) set[name] = value ?? "";
    else if (name in FLAGS) set[name] = true;
    else return `${word} is not a setting`;
    from[name] = line;
    return "";
  };
  source.split(/\r?\n/).forEach((raw, i) => {
    const text = raw.replace(/#.*/, "").trim(), line = i + 1;
    if (!text) return;
    const pam = /\bpam_pwquality\.so\b(.*)$/.exec(text);
    if (pam) { for (const word of pam[1].trim().split(/\s+/).filter(Boolean)) { const [name, ...value] = word.split("="); later.push([name, value.length ? value.join("=") : undefined, line]); } return; }
    if (/^-?(auth|account|password|session)\s/.test(text) || text.startsWith("@include") || broken) return;
    const m = /^([^\s=]+)\s*=?\s*(.*)$/.exec(text), why = m ? put(m[1], m[2], line) : "This is not a setting";
    if (why) { broken = line; errors.push({ line, text: `${why}. The reading stops here, and nothing below this line counts.` }); }
  });
  for (const x of later) put(...x);
  return { set, from, errors, broken };
}

const CREDIT = { digit: "dcredit", upper: "ucredit", lower: "lcredit", other: "ocredit" };
const NAMES = { digit: ["a digit", "digits"], upper: ["a capital letter", "capital letters"], lower: ["a small letter", "small letters"], other: ["a sign", "signs"] };
const kind = (b) => (b >= 48 && b <= 57 ? "digit" : b >= 65 && b <= 90 ? "upper" : b >= 97 && b <= 122 ? "lower" : "other");
const low = (b) => (b >= 65 && b <= 90 ? b + 32 : b);
const has = (all, part) => { for (let i = 0; i + part.length <= all.length; i++) if (part.every((b, k) => all[i + k] === b)) return true; return false; };
const both = (all, word) => has(all, word) || has(all, [...word].reverse());

/** The first rule that refuses it, or null. Everything is counted in bytes, as the library does. */
export function refuse(set, password, user = "") {
  const bytes = [...new TextEncoder().encode(password)], mono = bytes.map(low);
  if (!bytes.length) return { rule: "empty", text: "it is empty" };
  const count = { digit: 0, upper: 0, lower: 0, other: 0 };
  for (const b of bytes) count[kind(b)]++;
  const row = (same) => { let most = 1; for (let i = 1, n = 1; i < bytes.length; i++) most = Math.max(most, (n = same(i) ? n + 1 : 1)); return most; };
  if (set.maxclassrepeat > 1 && row((i) => kind(bytes[i]) === kind(bytes[i - 1])) > set.maxclassrepeat) return { rule: "maxclassrepeat", text: `more than ${set.maxclassrepeat} characters of one kind in a row` };
  let size = set.minlen;
  for (const k of ["digit", "upper", "lower", "other"]) {
    const c = set[CREDIT[k]];
    if (c >= 0) size -= Math.min(c, count[k]);
    else if (count[k] < -c) return { rule: CREDIT[k], text: `it needs ${-c === 1 ? NAMES[k][0] : `${-c} ${NAMES[k][1]}`}` };
  }
  if (size > bytes.length) return { rule: "minlen", text: `it is ${size - bytes.length} too short` };
  if (Object.values(count).filter(Boolean).length < set.minclass) return { rule: "minclass", text: `it needs ${set.minclass} kinds of characters` };
  if (mono.every((b, i) => b === mono[mono.length - 1 - i])) return { rule: "palindrome", text: "it reads the same backwards" };
  if (set.maxrepeat > 0 && row((i) => bytes[i] === bytes[i - 1]) > set.maxrepeat) return { rule: "maxrepeat", text: `more than ${set.maxrepeat} times the same character in a row` };
  if (set.maxsequence > 0) for (const step of [1, -1]) if (row((i) => bytes[i] === bytes[i - 1] + step) > set.maxsequence) return { rule: "maxsequence", text: `more than ${set.maxsequence} characters in order, such as 1234` };
  const name = [...new TextEncoder().encode(user)].map(low);
  if (set.usercheck && name.length) {
    if (name.length > 3 && both(mono, name)) return { rule: "usercheck", text: "the user name is in it" };
    if (set.usersubstr > 3) for (let i = 0; i + set.usersubstr <= name.length; i++) if (both(mono, name.slice(i, i + set.usersubstr))) return { rule: "usercheck", text: "a part of the user name is in it" };
  }
  for (const word of set.badwords.split(/\s+/)) { const w = [...new TextEncoder().encode(word)].map(low); if (w.length > 3 && both(mono, w)) return { rule: "badwords", text: `"${word}" is in it` }; }
  return null;
}

const POOL = { digit: "7294638", upper: "KVTRXHW", lower: "qxmzkvp", other: "!?+%=:/" };
const KINDS = ["digit", "upper", "lower", "other"];

/** The fewest characters with which a password passes: { n, example, credits }. The example is null if none was found. */
export function shortest(set) {
  const credit = KINDS.map((k) => Math.max(0, set[CREDIT[k]])), need = KINDS.map((k) => Math.max(0, -set[CREDIT[k]]));
  const least = Math.max(set.dictcheck ? 6 : 1, need.reduce((a, b) => a + b, 0), set.minclass, set.minlen - credit.reduce((a, b) => a + b, 0));
  for (let n = least; ; n++) {
    let best = null;
    for (let d = need[0]; d <= n; d++) for (let u = need[1]; d + u <= n; u++) for (let l = need[2]; d + u + l <= n; l++) {
      const count = [d, u, l, n - d - u - l];
      if (count[3] < need[3] || count.filter(Boolean).length < set.minclass) continue;
      const got = count.reduce((sum, c, i) => sum + Math.min(c, credit[i]), 0);
      if (n + got < set.minlen) continue;
      const even = Math.max(...count) - Math.min(...count);
      if (!best || even < best.even) best = { count, got, even };
    }
    if (best) return { n, credits: best.got, example: example(set, best.count) };
  }
}
/** Puts the characters in turn, so that no rule about rows is in the way. */
function example(set, count) {
  const left = [...count], used = [0, 0, 0, 0];
  let out = "", last = -1;
  while (left.some(Boolean)) {
    const order = [1, 2, 0, 3].filter((i) => left[i]).sort((a, b) => (a === last) - (b === last) || left[b] - left[a]);
    last = order[0];
    left[last]--;
    const pool = POOL[KINDS[last]];
    out += pool[used[last]++ % pool.length];
  }
  return refuse(set, out) ? null : out;
}

/** What the settings do that people may not expect. */
export function hints({ set, from, errors }) {
  const out = [...errors], names = { dcredit: "digit", ucredit: "capital letter", lcredit: "small letter", ocredit: "sign" };
  for (const [name, what] of Object.entries(names)) if (set[name] > 0) out.push({ line: from[name], text: `${name} = ${set[name]} does not ask for a ${what}. It lets a password with ${set[name] === 1 ? `a ${what}` : `up to ${set[name]} ${what}s`} be ${set[name] === 1 ? 1 : `up to ${set[name]}`} shorter. To ask for one, write -1.` });
  if (!set.enforcing) out.push({ line: from.enforcing, text: "With enforcing = 0 a bad password gets a warning and is taken." });
  if (set.maxclassrepeat === 1) out.push({ line: from.maxclassrepeat, text: "maxclassrepeat = 1 does nothing. The rule begins with 2." });
  if (set.usersubstr > 0 && set.usersubstr < 4) out.push({ line: from.usersubstr, text: `usersubstr = ${set.usersubstr} does nothing. The rule begins with 4.` });
  if (!set.dictcheck) out.push({ line: from.dictcheck, text: "The dictionary is off, so ordinary words pass." });
  return out.sort((a, b) => a.line - b.line);
}
