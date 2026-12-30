#!/bin/bash
cd "$(dirname "$0")"
for n in "$@"; do timeout 70 node ${n%%:*}.js ${n##*:} > r_${n/:/_}.txt 2>&1 & done; wait
for n in "$@"; do f=r_${n/:/_}.txt; echo "$n: $(grep -c '^ok' $f) ok $(grep -v '^ok\|^JAVA\|^Picked\|^$' $f | cut -c1-200 | head -4)"; done
