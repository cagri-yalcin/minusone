# MinusOne

[![tests](https://github.com/cagri-yalcin/minusone/actions/workflows/tests.yml/badge.svg)](https://github.com/cagri-yalcin/minusone/actions/workflows/tests.yml)

**You asked for 12 characters. 8 are enough.**

Linux servers check new passwords with pam_pwquality. In its settings `dcredit = 1` does not ask for a digit. It makes every password with a digit one character shorter. Only `-1` asks for one. MinusOne reads the settings and shows the shortest password that passes.

**[Try it in your browser](https://cagri-yalcin.github.io/minusone/)**. Nothing you type is sent anywhere.

![minlen is 12 and four credits are 1, so a password with 8 characters passes](docs/demo.png)

## On your server

You need Node.js 20 or newer. There is nothing else to install. Files are only read, and it never asks for a password.

```console
$ npx github:cagri-yalcin/minusone --least 12
minlen says 12. The shortest password that passes has 11 characters, for example Kq!Vx7?Tm2+.

/etc/security/pwquality.conf:4: dcredit = 1 does not ask for a digit. It lets a password with a digit be 1 shorter. To ask for one, write -1.
…
```

It reads `pwquality.conf`, the folder `pwquality.conf.d` and the line in `/etc/pam.d`. The exit code is 1 if a password shorter than wanted passes, so it can stand in a check.

## What the numbers mean

| Settings | Shortest password |
|---|---|
| `minlen = 12` | 12 |
| `minlen = 12`, `dcredit = -1` | 12, with a digit |
| `minlen = 12`, `dcredit = 1` | 11 |
| `minlen = 12`, all four credits 1 | 8 |
| `minlenght = 14`, then `minlen = 14` | 8, because the reading stops at the typing error |

## What is easy to miss

- **One typing error switches off the rest.** At a word that it does not know, or a number that is none, the library stops reading. Everything below that line is lost, also in the files that come later.
- **Bytes are counted, not characters.** `ş`, `ü` and `é` count twice and an emoji four times. `şğöç` has 4 letters and passes as 8. [NIST](https://pages.nist.gov/800-63-4/sp800-63b/authenticators) wants each to be counted once.
- **root is only warned.** If root sets a password for somebody, a bad one is taken, unless `enforce_for_root` is there.
- **The line in `/etc/pam.d` wins** over the file.
- **`enforce_for_root = 0` switches it on.** The word alone counts, not the number.
- **`maxclassrepeat = 1` and `usersubstr` below 4 do nothing**, and a user name of three letters may stand in the password.

## What to do

1. **Leave the credits at 0**, or write them with a minus. Then `minlen` means what it says.
2. **Prefer length to signs.** NIST does not want rules about kinds of characters any more.
3. **Keep the dictionary on**, and set `enforce_for_root`.
4. **Try it as an ordinary user** after every change, with a password that must fail.

## How it is checked

`bench/real.py` gives random passwords, settings and user names to the real libpwquality 1.4.5. The tool has to give the same reason for each refusal. It also writes random settings files with typing errors, and both have to read the same values.

In the last large runs that was 9,000,000 passwords and 450,000 files, with no difference. Every push takes 1,000,000 new passwords and 50,000 files on GitHub.

`bench/pam.sh` goes the whole way over PAM, as an ordinary user and as root, for what is said above about typing errors, letters with two bytes, root and the line in `/etc/pam.d`.

## Limits

- The dictionary is not in here. It refuses some more passwords, and none with fewer than 6 characters passes it.
- `difok` and the other comparisons with the old password are not in here, nor is `gecoscheck`.
- Other modules in `/etc/pam.d` can have rules of their own, such as `pam_unix` or `pam_pwhistory`.
- Only the first file in `/etc/pam.d` with `pam_pwquality.so` is read.
- A password that passes is not a good one. The examples are there to show the rules, not to be used.

## Before this

`pwscore` comes with the library and judges one password. It does not say how short one may be. The [manual of pwquality.conf](https://manpages.ubuntu.com/manpages/noble/man5/pwquality.conf.5.html) explains every word.

The fonts are Instrument Sans and Inconsolata (OFL).

## Türkçe özet

Linux sunucularda yeni parolaları pam_pwquality denetler. Ayarlarda `dcredit = 1` yazmak rakam zorunlu demek değildir; içinde rakam olan parolanın bir karakter daha kısa olmasına izin verir. Zorunlu tutmak için `-1` yazılır. Bu yüzden `minlen = 12` ve dört tane `1` ile 8 karakterlik parola geçer. MinusOne ayarları okur ve geçebilen en kısa parolayı gösterir. Ayar dosyasındaki tek bir yazım hatası altındaki bütün satırları devre dışı bırakır, `şğöç` gibi dört harfli bir parola da 8 bayt olduğu için 8 karakter sayılır. Gerçek kütüphaneyle 9.000.000 parola ve 450.000 ayar dosyası karşılaştırıldı, fark çıkmadı. Sözlük denetimi ve eski parolayla karşılaştırma kapsam dışıdır.

## Licence

MIT. Developed with Claude (AI) by İbrahim Çağrı Yalçın.
