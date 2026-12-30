#!/bin/bash
# Monta a versao por link em web/site: o motor Java compilado para JavaScript mais as telas do aplicativo.
set -e
AQUI=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d)
mkdir -p "$T/fontes/com/zirtuno/laser"
cp "$AQUI"/../java/com/zirtuno/laser/{Protocolo,Motor,Prazo,Comandos}.java "$AQUI"/java/com/zirtuno/laser/{Web,Meio}.java "$T/fontes/com/zirtuno/laser/"
cp "$AQUI/pom.xml" "$T/"
(cd "$T" && mvn -q -B -Dfontes="$T/fontes" package)
rm -rf "$AQUI/site"
mkdir "$AQUI/site"
cp -r "$AQUI"/../assets/app/. "$AQUI/site/"
cp "$T/target/js/motor.js" "$AQUI/ponte.js" "$AQUI/manifest.json" "$AQUI"/icone-*.png "$AQUI/site/"
python3 - "$AQUI/site" <<'PY'
import sys
s = sys.argv[1]
def troca(arq, a, b, n=None):
    p = f'{s}/{arq}'
    t = open(p, encoding='utf-8').read()
    assert t.count(a) == n if n else a in t, (arq, a, t.count(a))
    open(p, 'w', encoding='utf-8').write(t.replace(a, b))
troca('index.html', '<script src="app.js"></script>', '<script src="motor.js"></script>\n<script src="ponte.js"></script>', 1)
troca('index.html', '<title>Zirtuno Laser</title>', '''<title>Zirtuno Laser</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#090a0b">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="apple-touch-icon" href="icone-180.png">
<link rel="manifest" href="manifest.json">''', 1)
PY
rm -rf "$T"
echo "site pronto: $(du -sh "$AQUI/site" | cut -f1)"
