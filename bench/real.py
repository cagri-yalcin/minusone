"""Gives random passwords, random settings and random files to the real libpwquality and to the tool.

python3 bench/real.py [--asks 100000] [--seed 1]

The dictionary is switched off in both, because it is a list of words and not a rule.
"""

import argparse
import collections
import ctypes
import json
import pathlib
import random
import subprocess
import sys
import tempfile

SITE = pathlib.Path(__file__).parent.parent / "site" / "quality.js"
RULES = {
    0: None,
    -10: "dcredit",
    -11: "ucredit",
    -12: "lcredit",
    -13: "ocredit",
    -14: "minlen",
    -15: "palindrome",
    -18: "minclass",
}
RULES |= {-19: "maxrepeat", -20: "empty", -25: "usercheck", -27: "maxclassrepeat", -28: "badwords", -29: "maxsequence"}
READ = {
    "difok": 1,
    "minlen": 3,
    "dcredit": 4,
    "ucredit": 5,
    "lcredit": 6,
    "ocredit": 7,
    "minclass": 8,
    "maxrepeat": 9,
    "maxclassrepeat": 11,
}
READ |= {
    "maxsequence": 14,
    "dictcheck": 15,
    "usercheck": 16,
    "enforcing": 17,
    "retry": 18,
    "enforce_for_root": 19,
    "usersubstr": 21,
}
CODE = f"""import {{ parse, refuse }} from "{SITE.resolve().as_uri()}"; import {{ readFileSync }} from "node:fs";
const q = JSON.parse(readFileSync(0, "utf8")), sets = q.sets.map((s) => parse(s.join("\\n")).set);
console.log(JSON.stringify([q.asks.map(([s, p, u]) => refuse(sets[s], p, u)?.rule ?? null),
  q.files.map((f) => {{ const {{ set, broken }} = parse(f); return [broken > 0, ...q.names.map((n) => Number(set[n]))]; }})]));"""

lib = ctypes.CDLL("libpwquality.so.1")
lib.pwquality_default_settings.restype = ctypes.c_void_p
lib.pwquality_set_option.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
lib.pwquality_check.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_void_p]


lib.pwquality_read_config.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_void_p]
lib.pwquality_get_int_value.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p]


def config(r: random.Random) -> str:
    """A file with the mistakes that people make."""
    out = []
    for _ in range(r.randrange(1, 9)):
        name = r.choice([*READ, "minlen", "minlen", "dcredit"])
        if r.random() < 0.06:
            name = r.choice([name.upper(), name + "s", "minlenght", "pam", "-", "="])
        value = r.choice(
            [str(r.randrange(-3, 25))] * 12 + ["+7", "007", "0x9", "8 9", "", "x", "1.5", "99999999999", "= 9"]
        )
        line = (
            r.choice(["", "", "  ", "\t"])
            + name
            + r.choice(["=", " = ", " ", "\t=\t", " =", "= "])
            + value
            + r.choice(["", "", " ", " # why", "#1"])
        )
        out.append(r.choice([line] * 9 + ["", "# " + line, "#" + line]))
    return "\n".join(out) + "\n"


def read(text: str, path: str) -> list:
    pathlib.Path(path).write_text(text)
    q, more, n = ctypes.c_void_p(lib.pwquality_default_settings()), ctypes.c_void_p(), ctypes.c_int()
    out = [lib.pwquality_read_config(q, path.encode(), ctypes.byref(more)) != 0]
    for number in READ.values():
        lib.pwquality_get_int_value(q, number, ctypes.byref(n))
        out.append(n.value)
    lib.pwquality_free_settings(q)
    return out


def settings(r: random.Random) -> list[str]:
    out = [f"minlen={r.choice([0, 6, 7, 8, 8, 9, 10, 12, 12, 14, 16, 20])}"] if r.random() < 0.85 else []
    out += [f"{c}credit={r.choice([-3, -2, -1, -1, -1, 0, 1, 1, 1, 2, 3, 9])}" for c in "dulo" if r.random() < 0.6]
    some = {
        "minclass": [0, 1, 2, 3, 4, 4, 5],
        "maxrepeat": [0, 1, 2, 3],
        "maxclassrepeat": [0, 1, 2, 3, 4],
        "maxsequence": [0, 1, 2, 3, 4],
    }
    out += [f"{k}={r.choice(v)}" for k, v in some.items() if r.random() < 0.3]
    out += ["usercheck=0"] * (r.random() < 0.1) + [f"usersubstr={r.randrange(1, 6)}"] * (r.random() < 0.3)
    out += [f"badwords={r.choice(['acme', 'Acme berlin', 'abc xyz', 'a', 'ab12'])}"] * (r.random() < 0.3)
    r.shuffle(out)
    return out


def password(r: random.Random, user: str) -> str:
    kinds = r.choice(
        [
            "ab",
            "abcxyz",
            "abcXYZ",
            "aB3!",
            "abcdefgh",
            "abcdeABCDE01234!?.-",
            "0123456789",
            "ABCdef123_ ",
            "aşÖ1",
            "ü😀z9",
        ]
    )
    t = "".join(r.choice(kinds) for _ in range(r.choice([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 18])))
    if r.random() < 0.25:
        n = r.randrange(len(t) + 1)
        word = r.choice(
            [
                user,
                user.upper(),
                user[::-1],
                user[1:4],
                "acme",
                "EMCA",
                "berlin",
                "ab12",
                "12345",
                "dcba",
                "aaaa",
                "XYZ",
            ]
        )
        t = t[:n] + word + t[n:]
    return t + t[::-1] if r.random() < 0.03 else t


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--asks", type=int, default=100000)
    p.add_argument("--seed", type=int, default=1)
    a = p.parse_args()
    r = random.Random(a.seed)
    sets = [settings(r) for _ in range(max(1, a.asks // 40))]
    asks, real = [], []
    for n, s in enumerate(sets):
        q = ctypes.c_void_p(lib.pwquality_default_settings())
        for o in [*s, "dictcheck=0"]:
            if lib.pwquality_set_option(q, o.encode()):
                sys.exit(f"{o} is not taken")
        for _ in range(40):
            user = r.choice(["ann", "Benjamin", "x", "çağrı", "root", "ab", ""])
            pw, more = password(r, user), ctypes.c_void_p()
            code = lib.pwquality_check(q, pw.encode(), None, user.encode() or None, ctypes.byref(more))
            asks.append([n, pw, user])
            real.append(RULES[min(code, 0)])
        lib.pwquality_free_settings(q)
    files = [config(r) for _ in range(a.asks // 20)]
    with tempfile.TemporaryDirectory() as d:
        there = [read(f, f"{d}/conf") for f in files]
    done = subprocess.run(
        ["node", "--input-type=module", "-e", CODE],
        input=json.dumps({"sets": sets, "asks": asks, "files": files, "names": [*READ]}),
        capture_output=True,
        text=True,
        check=True,
    )
    here, files_here = json.loads(done.stdout)
    off = [(x, y, z) for x, y, z in zip(asks, real, here, strict=True) if y != z]
    for (n, pw, user), y, z in off[:15]:
        print(f"{pw!r} of {user!r} with {' '.join(sets[n])}\n    really {y}, the tool {z}")
    print(f"{len(asks) - len(off)} of {len(asks)} the same, {dict(collections.Counter(map(str, real)).most_common())}")
    odd = [(f, x, y) for f, x, y in zip(files, there, files_here, strict=True) if x != y]
    for f, x, y in odd[:8]:
        print(repr(f), {k: (v, w) for k, v, w in zip(["broken", *READ], x, y, strict=True) if v != w})
    print(
        f"{len(files) - len(odd)} of {len(files)} files read the same, {sum(x[0] for x in there)} of them with a line that stops the reading"
    )
    sys.exit(bool(off or odd))


if __name__ == "__main__":
    main()
