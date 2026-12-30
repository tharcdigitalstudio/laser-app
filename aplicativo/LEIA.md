# Zirtuno Laser

Aplicativo Android para gravar chapas e cartões na DAJA DJ6, por Bluetooth. Sem bibliotecas e sem internet.
O pacote é `com.zirtuno.laser` desde a 1.0: cada versão entra por cima da anterior e mantém os cartões.

- `assets/app/`: a tela (HTML, CSS e JavaScript).
  - `desenho.js`: da forma aos pontos do laser, e as texturas. `padroes.js`: os fundos. `linha.js`: a linha contínua, que o laser percorre em vez de varrer.
  - `imagem.js`: foto ou logo → fundo, negativo, tons, recorte. `qr.js`: QR Code. `icones.js`: os ícones.
  - `cartoes.js`: cartões prontos (Zirtuno, The Moment), camadas livres, letras e a posição da chapa. `montagem.js`: o Montar (dados → modelo, letra, símbolo, fundo e verso).
  - `teste.js`: as amostras. `cena.js`: a chapa em 3D. `dj6.js`: a máquina em 3D. `pecas.js`: botões, réguas, folhas e os ícones da interface. `app.js`: as telas.
  - `moment.js`: cartões do The Moment já na malha de 0,05 mm. `LICENCAS.txt`: de onde vêm letras e ícones.
- `java/`: `Protocolo` e `Motor` falam com a máquina e `Meio` guarda o trabalho em andamento (Java puro); `Radio` é o Bluetooth; `Servico` segura a conexão com a tela apagada; `Arquivos` abre imagem, SVG, PDF e letras; `Vitrine` empresta a imagem ao enviar; `Tela` abre a página.
- `testes/`: uma DJ6 de mentira, que cai, para, reinicia e pisca, e os testes do motor.
- `monta.sh`: gera o APK assinado. Precisa do JDK, do build-tools do Android (`BT`) e do `android.jar` (`JAR`). `CODIGO` e `VERSAO` numeram a versão.
- `chave/zirtuno.jks`: a assinatura. **Guarde**: sem ela, uma versão nova não atualiza a que já está no celular.

## Usar enquanto grava

A tela da gravação encolhe numa faixa no alto. O andamento mostrado é o do trabalho todo, pesado pelo tempo de cada parte; o da parte aparece ao lado do nome dela.
A notificação leva de volta à gravação.

## Quanto falta

`tempo.js` estima pelo tamanho do desenho (cerca de 2,5 ms por ponto a velocidade 40, ajustado a duas leituras da DJ6) e aprende com cada parte gravada; `Prazo.java` corrige pelo ritmo da parte em andamento. A tela, a faixa e a notificação mostram o mesmo número.

## Salvar

O cartão aberto só vai para o celular depois de **Salvar**. Ao sair com mudanças, o aplicativo pergunta. Cartão novo não existe até ser salvo.

## Quando algo cai

A máquina grava sozinha o que está na memória dela. O aplicativo acompanha e manda a parte seguinte.

- **Acabou ou parou?** O último aviso de uma parte pequena pode vir em 97%. Vale como fim o que a máquina mostrou mais o ritmo em que ela vinha.
- **A conexão caiu:** insiste em voltar e, antes de mandar qualquer coisa, olha. Se ela seguiu gravando, só acompanha. Se parou, envia o resto do desenho, da linha em que parou.
- **A máquina desligou, ou passaram mais de cinco minutos:** guarda o ponto e espera uma pessoa mandar continuar. O laser não liga sozinho nesses casos.
- **O aplicativo foi fechado:** o pedido inteiro fica em `meio/trabalho.json` e o ponto em `meio/ponto.json`. O Android recria o serviço e ele retoma, se foi há menos de cinco minutos.

## Medidas

Pontos de 0,05 mm. O canto da chapa fica no ponto (40, 220) da área da máquina, o mesmo do contorno queimado no papelão. Outra posição se salva em **Máquina → Mesa**.
Cartão novo sem versão nova: um SVG de 86 × 54 mm, com um grupo com nome para cada parte (preto = queima), entra por **+ → Arquivo** e cada grupo vira uma parte.
