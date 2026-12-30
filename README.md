# Zirtuno Laser

Aplicativo próprio para a gravadora DAJA DJ6 (Bluetooth) e o material do cartão de visita de metal.

## Pastas

| Pasta | O que tem |
|---|---|
| `aplicativo/` | Código do app Android (Java em `java/`, telas em `assets/app/`). Detalhes em `aplicativo/LEIA.md`. |
| `aplicativo/web/` | Versão por link (Chrome e Bluefy): o mesmo motor compilado para JavaScript. `site/` é o resultado pronto. |
| `aplicativo/testes/` | Testes do motor, das telas, do Android e da versão por link. |
| `gravacao/`, `vetores/`, `imagens/` | Arquivos de gravação e fotos do cartão. |
| `pagina/`, `tutorial/` | Página de apresentação do cartão e tutorial da DJ6. |

## O que não está aqui

Este repositório é público, então ficaram de fora:

- a chave que assina o APK;
- os APKs e as imagens com dados pessoais (os cartões de exemplo usam "Seu Nome").

## Gerar o APK

Precisa de JDK, build-tools do Android (`BT`), `android.jar` (`JAR`) e da chave em `aplicativo/chave/zirtuno.jks`.

```bash
cd aplicativo
CODIGO=8 VERSAO=2.2.2 ./monta.sh ../app/Zirtuno-Laser-2.2.2.apk
```

Sem a chave original o script cria outra, e o APK não instala por cima do aplicativo que já existe. Use um `CODIGO` maior que o anterior (a 2.2.1 é a 7).

## Gerar a versão por link

Precisa de Maven e internet na primeira vez:

```bash
aplicativo/web/monta-web.sh
```

`aplicativo/web/java/com/zirtuno/laser/Meio.java` é a cópia para navegador do `Meio.java` do Android: regra mudada em um tem de mudar no outro.

## Onde parou (30/12/2026)

- APK 2.2.1 entregue.
- Versão por link testada só com máquina e Bluetooth simulados. Falta publicar o link, testar na DJ6 pelo Chrome do Android e depois num iPhone com o Bluefy.
- Os testes em `testes/tela`, `testes/web` e `testes/android` têm caminhos do ambiente onde foram escritos; ajuste antes de rodar. Os arquivos que eles leem estão em `testes/fixtures`.
