#!/usr/bin/env bash
# What the README says about PAM, tried on the real pam_pwquality. Needs root and pamtester.
# The real settings are covered in a mount namespace and not touched. No password is changed.
set -euo pipefail
[ "${1:-}" = in ] || { id minusone >/dev/null 2>&1 || useradd -M minusone; exec unshare -m "$0" in; }
mount -t tmpfs none /etc/security
printf 'password requisite pam_pwquality.so\npassword required pam_permit.so\n' >/etc/security/one
printf 'password requisite pam_pwquality.so minlen=8\npassword required pam_permit.so\n' >/etc/security/eight
cp /etc/security/one /etc/security/eight /etc/pam.d/
trap 'rm -f /etc/pam.d/one /etc/pam.d/eight' EXIT
bad=0
# wanted (taken or refused), user or root, service, password, settings
ask() {
  local got=refused run=(setpriv --reuid minusone --regid minusone --init-groups)
  [ "$2" = root ] && run=()
  printf '%b\n' "$5" >/etc/security/pwquality.conf
  if printf '%s\n%s\n' "$4" "$4" | "${run[@]}" pamtester "$3" minusone chauthtok 2>&1 | grep -q successfully; then got=taken; fi
  [ "$got" = "$1" ] || bad=1
  printf '%-8s %-8s %-5s %-6s %-12s %s\n' "$got" "$([ "$got" = "$1" ] && echo as said || echo WRONG)" "$2" "$3" "$4" "$5"
}
ask taken user one 'Kq7!vX2m' 'minlen=12\ndcredit=1\nucredit=1\nlcredit=1\nocredit=1'
ask refused user one 'Kq7!vX2' 'minlen=12\ndcredit=1\nucredit=1\nlcredit=1\nocredit=1'
ask refused user one 'Kq7!vX2m' 'minlen=12\ndcredit=-1'
ask taken user one 'Kq7!vX2m' 'minlenght=14\nminlen=14'
ask refused user one 'Kq7!vX2m' 'minlen=14\nminlenght=14'
ask taken user one 'şğöç' 'minlen=8'
ask taken user eight 'Kq7!vX2m' 'minlen=14'
ask taken root one 'abc' 'minlen=14'
ask refused root one 'abc' 'minlen=14\nenforce_for_root'
ask taken user one 'abc' 'minlen=14\nenforcing=0'
exit "$bad"
