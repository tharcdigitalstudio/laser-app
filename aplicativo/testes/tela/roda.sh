#!/bin/bash
# roda grupos ao mesmo tempo, cada um com limite de 58 s: roda.sh t2:igual t3:monta t4:384x832
cd /tmp/claude-0/s/409297747384/scratchpad/ap
for n in "$@"; do timeout 58 node ${n%%:*}.js ${n##*:} > r_${n/:/_}.txt 2>&1 & done; wait
for n in "$@"; do f=r_${n/:/_}.txt; echo "$n: $(grep -c '^ok' $f) ok $(grep -v '^ok' $f | cut -c1-230 | head -5)"; done
