#!/bin/bash
# Monta o APK sem Gradle. Precisa de: JDK, build-tools do Android (BT) e android.jar (JAR).
set -e
cd "$(dirname "$0")"; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
: "${BT:?pasta do build-tools}" "${JAR:?android.jar}"
S=$(mktemp -d); NOME=${1:-Zirtuno-Laser.apk}
$BT/aapt2 compile --dir res -o $S/res.zip
$BT/aapt2 link -o $S/base.apk -I $JAR --manifest AndroidManifest.xml -A assets --java $S/gen --min-sdk-version 28 --target-sdk-version 35 --version-code ${CODIGO:-1} --version-name ${VERSAO:-1.0} $S/res.zip
mkdir $S/cls && javac -nowarn -encoding UTF-8 -source 17 -target 17 -cp $JAR -d $S/cls $(find java $S/gen -name "*.java") 2>&1 | grep -v "warning: \[options\]\|^1 warning\|^Note" || true
java -cp $BT/lib/d8.jar com.android.tools.r8.R8 --release --min-api 28 --lib $JAR --pg-conf regras.txt --output $S $(find $S/cls -name "*.class") 2>&1 | grep -v "^Info" || true
(cd $S && zip -q base.apk classes.dex)
$BT/zipalign -f -P 16 4 $S/base.apk $S/al.apk
[ -f chave/zirtuno.jks ] || { mkdir -p chave; keytool -genkeypair -keystore chave/zirtuno.jks -storepass zirtuno-laser -keypass zirtuno-laser -alias zirtuno -keyalg RSA -keysize 3072 -validity 20000 -dname "CN=Zirtuno" 2>/dev/null; }
java -jar $BT/lib/apksigner.jar sign --ks chave/zirtuno.jks --ks-pass pass:zirtuno-laser --ks-key-alias zirtuno --min-sdk-version 28 --v1-signing-enabled false --out "$NOME" $S/al.apk
rm -f "$NOME.idsig"; java -jar $BT/lib/apksigner.jar verify "$NOME" && ls -l "$NOME" | awk '{print $5, $9}'; rm -rf $S
