#!/usr/bin/env bash
# Usage: ./smoke-test.sh <base-url> <user> <password>
# Checks health, login and /auth/me. Exits non-zero on any failure. Accepts self-signed certificates.
set -u
if [ $# -ne 3 ]; then echo "Usage: $0 <base-url> <user> <password>" >&2; exit 2; fi
BASE="${1%/}"; USER_NAME="$2"; PASS="$3"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

health=$(curl -ksS --max-time 15 "$BASE/actuator/health") || fail "health request failed"
echo "$health" | grep -q '"status":"UP"' || fail "health is not UP: $health"
echo "OK: health UP"

code=$(curl -ksS --max-time 15 -o /dev/null -w '%{http_code}' -c "$JAR" -b "$JAR" "$BASE/api/v1/auth/csrf") || fail "csrf request failed"
[ "$code" = "204" ] || [ "$code" = "200" ] || fail "csrf returned $code"
TOKEN=$(awk '$6=="XSRF-TOKEN"{print $7}' "$JAR" | tail -n1)
[ -n "$TOKEN" ] || fail "no XSRF-TOKEN cookie"
echo "OK: csrf cookie"

# JSON-escape backslashes and double quotes so any password can be sent.
json_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }
body=$(printf '{"username":"%s","password":"%s"}' "$(json_escape "$USER_NAME")" "$(json_escape "$PASS")")
code=$(curl -ksS --max-time 15 -o /dev/null -w '%{http_code}' -c "$JAR" -b "$JAR" \
  -H "X-XSRF-TOKEN: $TOKEN" -H 'Content-Type: application/json' -d "$body" "$BASE/api/v1/auth/login") || fail "login request failed"
[ "$code" = "200" ] || fail "login returned $code"
echo "OK: login 200"

code=$(curl -ksS --max-time 15 -o /dev/null -w '%{http_code}' -c "$JAR" -b "$JAR" "$BASE/api/v1/auth/me") || fail "me request failed"
[ "$code" = "200" ] || fail "me returned $code"
echo "OK: me 200"

# Log out again so the test leaves no session behind (login replaced the CSRF token, so read it again).
TOKEN=$(awk '$6=="XSRF-TOKEN"{print $7}' "$JAR" | tail -n1)
code=$(curl -ksS --max-time 15 -o /dev/null -w '%{http_code}' -c "$JAR" -b "$JAR" -X POST \
  -H "X-XSRF-TOKEN: $TOKEN" "$BASE/api/v1/auth/logout") || fail "logout request failed"
[ "$code" = "204" ] || fail "logout returned $code"
echo "OK: logout 204"
echo "SMOKE TEST PASSED"
