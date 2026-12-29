import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { hints, parse, refuse, shortest } from "../site/quality.js";

const rule = (conf, password, user) => refuse(parse(conf.split("; ").join("\n")).set, password, user)?.rule ?? null;
const least = (conf) => shortest(parse(conf.split("; ").join("\n")).set).n;

test("the shortest password", () => {
  for (const [conf, n] of [["", 8], ["minlen=12", 12], ["minlen=12; dcredit=1; ucredit=1; lcredit=1; ocredit=1", 8], ["minlen=12; dcredit=-1; ucredit=-1", 12], ["minlen=12; dcredit=3", 9], ["minlen=6; dcredit=5", 6], ["minlen=6; dcredit=5; dictcheck=0", 3], ["minlen=6; dcredit=-4; ucredit=-4", 8], ["minlenght=14; minlen=14", 8]]) assert.equal(least(conf), n, conf);
});

test("the example passes, and one character less never does", () => {
  for (const conf of ["", "minlen=12; dcredit=1; ocredit=2", "minlen=15; ucredit=-2; minclass=4", "minlen=10; maxrepeat=1; maxclassrepeat=2; maxsequence=2"]) {
    const { set } = parse(conf.split("; ").join("\n")), { n, example } = shortest(set);
    assert.equal(example.length, n);
    assert.equal(refuse(set, example), null);
    assert.ok(refuse(set, example.slice(1)) && refuse(set, example.slice(0, -1)), conf);
  }
});

test("rules, as measured on the real library", () => {
  for (const [conf, password, want, user] of [
    ["", "Kq7!vX2m", null], ["", "Kq7!vX2", "minlen"], ["", "şğöç", null], ["", "🐘🦊", null], ["", "", "empty"], ["dcredit=-1", "abcdefgh", "dcredit"], ["minclass=5", "aB3!aB3!", null], ["minclass=3", "abcdefg1", "minclass"],
    ["", "abcddcba", "palindrome"], ["maxrepeat=2", "aaabcdefg", "maxrepeat"], ["maxclassrepeat=1", "abcdefgh", null], ["maxclassrepeat=2", "abc1defg", "maxclassrepeat"], ["maxsequence=3", "x1234yzq", "maxsequence"], ["maxsequence=3", "x4321yzq", "maxsequence"],
    ["", "xxBenjaminxx", "usercheck", "benjamin"], ["", "xxnimajnebxx", "usercheck", "Benjamin"], ["", "xxannxxxx", null, "ann"], ["usercheck=0", "xxbenjamin", null, "benjamin"], ["usersubstr=4", "xxbenjxxx", "usercheck", "benjamin"], ["usersubstr=3", "xxbenxxxx", null, "benjamin"], ["badwords=acme berlin", "xxNILREBxx", "badwords"],
  ]) assert.equal(rule(conf, password, user), want, `${conf} ${password}`);
});

test("reading the file", () => {
  const read = (t) => parse(t).set;
  for (const t of ["minlen=12", "minlen 12", " MINLEN\t=\t12 # why", "minlen = 12#x", "minlen=+12", "minlen=9\nminlen=12", "minlen=12\nfoo=1\nminlen=9", "minlen=12\nminlen=9 9\nminlen=8"]) assert.equal(read(t).minlen, 12, t);
  for (const t of ["minlen=0x9", "minlen", "minlen=", "minlen==9", "x\nminlen=12"]) assert.equal(parse(t).broken, 1, t);
  assert.equal(read("minlen=3").minlen, 6);
  assert.equal(read("enforce_for_root = 0").enforce_for_root, true);
  assert.equal(read("password requisite pam_pwquality.so retry=3 minlen=8 authtok_type=\nauth required pam_unix.so\nminlen=14").minlen, 8);
});

test("hints name the line", () => {
  assert.deepEqual(hints(parse("minlen=12\ndcredit=1\nocredit=-1\nenforcing=0\nmaxclassrepeat=1")).map((h) => h.line), [2, 4, 5]);
  assert.match(hints(parse("minlen=12\nminlenght=9"))[0].text, /stops here/);
});

test("the command line", () => {
  const cli = (input, ...a) => spawnSync(process.execPath, [fileURLToPath(new URL("../bin/minusone.mjs", import.meta.url)), ...a], { encoding: "utf8", input });
  assert.equal(cli("minlen=12\n", "-").status, 0);
  assert.equal(cli("minlen=12\n", "-", "--least", "14").status, 1);
  const r = cli("minlen=12\ndcredit=1\n", "-", "--json");
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).shortest, 11);
  assert.equal(JSON.parse(r.stdout).hints[0].at, "-:2");
  assert.equal(cli("minlen=8\nfoo\n", "-").status, 1);
  for (const bad of [["/no/such"], ["--no"], ["-", "--least", "x"]]) assert.equal(cli("minlen=8\n", ...bad).status, 2, bad.join());
});
