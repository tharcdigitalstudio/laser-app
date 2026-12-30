#!/bin/bash
# compila o aplicativo atual e roda uma classe de teste numa versao do Android: roda.sh TelaTest 35
J=/tmp/claude-0/s/409297747384/scratchpad; cd $J/robo; CP=$(ls $PWD/lib/*.jar | tr '\n' ':'); P=$J/plat/android-35/android.jar; A=${APP:-/home/user/zirtuno-cartao/aplicativo}; B=$J/xapk/bt/android-15; O=$J/robo/o_$1_$2; rm -rf $O; mkdir -p $O/r $O/c $O/g $O/t
cp -r r/* $O/r/ 2>/dev/null; $B/aapt2 compile --dir $A/res -o $O/res.zip && $B/aapt2 link -o $O/res.apk -I $P --manifest $A/AndroidManifest.xml -A $A/assets --java $O/g --min-sdk-version 28 --target-sdk-version 35 --version-code 1 --version-name 1.0 $O/res.zip
sed "s/sdk = {[0-9]*}/sdk = {$2}/" t*/com/zirtuno/laser/$1.java > $O/t/$1.java
sed -i "s#$J/robo/res.apk#$O/res.apk#" $(grep -rl "robo/res.apk" $O/r 2>/dev/null) /dev/null 2>/dev/null
javac -nowarn -encoding UTF-8 -d $O/c -cp "$P:$CP" $(find $A/java $O/g $O/t -name "*.java") 2>&1 | grep -A3 error
timeout ${3:-100} java --add-opens java.base/java.io=ALL-UNNAMED --add-opens java.base/java.lang=ALL-UNNAMED -Drobolectric.dependency.repo.url=https://maven-central.storage-download.googleapis.com/maven2 -Drobolectric.dependency.repo.id=google-maven-central -cp "$O/c:$O/r:$CP:$P" org.junit.runner.JUnitCore com.zirtuno.laser.$1 > $O/saida.txt 2>&1; echo "$1 $2: $(grep -E "^OK|^Tests run|^[0-9]+\) |AssertionError|Error:|Exception:" $O/saida.txt | head -${4:-14} | cut -c1-420)"
