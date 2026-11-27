#!/usr/bin/env bash
# Stops the review server and removes the two review containers. All review data is deleted with them.
STATE="${LOL_REVIEW_HOME:-$HOME/.lol-review}"
[ -f "$STATE/server.pid" ] && kill "$(cat "$STATE/server.pid")" 2>/dev/null; rm -f "$STATE/server.pid"
docker rm -f lol-review-pg lol-review-redis >/dev/null 2>&1
# They belong to the removed data; the next start makes new ones.
rm -f "$STATE/db-password" "$STATE/demo-password"
echo "Stopped. Review data removed (secrets and logs remain in $STATE; delete that folder if you like)."
