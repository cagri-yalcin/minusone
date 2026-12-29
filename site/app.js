import { hints, parse, refuse, shortest } from "./quality.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const EXAMPLE = `# at least 12 characters, with a digit,
# a capital, a small letter and a sign
minlen = 12
dcredit = 1
ucredit = 1
lcredit = 1
ocredit = 1
`;

function go() {
  const file = parse($("config").value), { set } = file;
  const huge = set.minlen > 64 || ["dcredit", "ucredit", "lcredit", "ocredit"].some((k) => set[k] < -16);
  if (huge) { $("answer").textContent = "These numbers are too large to work with here."; $("row").replaceChildren(); $("why").textContent = ""; } else {
    const s = shortest(set), asked = set.minlen;
    $("answer").textContent = s.n < asked ? `You asked for ${asked}. ${s.n} are enough.` : s.n === asked ? `${asked} characters, as it says.` : `${s.n} characters, more than minlen says.`;
    const chars = [...(s.example ?? "•".repeat(s.n))];
    $("row").replaceChildren(...Array.from({ length: Math.max(asked, s.n) }, (_, i) => el("span", { className: i < s.n ? "" : "off", textContent: chars[i] ?? "" })));
    $("why").textContent = !s.example ? `${s.n} characters would do, but the other rules leave no simple example.` : s.n < asked ? `A password like ${s.example} passes. ${s.credits} characters are given away as credits.` : `The shortest password that passes looks like ${s.example}.`;
  }
  $("hints").replaceChildren(...hints(file).map((h) => el("li", {}, el("strong", { textContent: `Line ${h.line}. ` }), h.text)));
  const pw = $("try").value, no = refuse(set, pw);
  $("said").textContent = !pw ? "" : no ? `Refused: ${no.text}.` : new TextEncoder().encode(pw).length < 6 && set.dictcheck ? "Refused: the dictionary check wants 6 characters." : `Passes these rules.${set.dictcheck ? " The dictionary is not looked at here." : ""}`;
}
$("ask").addEventListener("input", go);
$("ask").addEventListener("submit", (e) => e.preventDefault());
$("config").value = EXAMPLE; $("try").value = "Kq7vX2mL";
go();
