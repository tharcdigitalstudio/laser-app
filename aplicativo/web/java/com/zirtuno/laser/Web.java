package com.zirtuno.laser;

import java.io.File;
import java.io.IOException;
import java.util.Base64;
import org.json.JSONObject;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSFunctor;
import org.teavm.jso.JSObject;

/**
 * O mesmo motor do Android, no navegador (compilado para JavaScript). A tela, o Bluetooth e os arquivos ficam em
 * ponte.js; aqui so passam os pedidos ao motor e o que ele conta de volta.
 */
public final class Web implements Comandos.Casa, Motor.Canal {
  private Comandos comandos;

  @JSFunctor
  interface Pede extends JSObject {
    String f(String nome, String json);
  }

  @JSFunctor
  interface Texto extends JSObject {
    void f(String s);
  }

  @JSFunctor
  interface Nada extends JSObject {
    void f();
  }

  @JSFunctor
  interface Sim extends JSObject {
    boolean f();
  }

  @JSFunctor
  interface Diz extends JSObject {
    String f();
  }

  public static void main(String[] args) {
    Web w = new Web();
    w.comandos = new Comandos(w, ritmo());
    Motor m = w.comandos.motor;
    exporta(
        (nome, json) -> w.comandos.chama(nome, json),
        b64 -> {
          byte[] b = Base64.getDecoder().decode(b64);
          m.recebeu(b, b.length);
        },
        () -> m.ligou(w),
        porque -> m.caiu(porque),
        () -> m.falou(),
        () -> m.precisa(),
        () -> m.ocupado(),
        s -> m.anota(s),
        () -> w.comandos.maquina(),
        () -> String.valueOf(w.comandos.meio()),
        () -> w.comandos.relata(true));
  }

  /** os testes aceleram o relogio */
  @JSBody(script = "return +(globalThis.zRitmo || 1);")
  private static native double ritmo();

  @JSBody(
      params = {"chama", "recebeu", "ligou", "caiu", "falou", "precisa", "ocupado", "anota", "maquina", "meio", "relata"},
      script = "globalThis.zMotor = {chama: chama, recebeu: recebeu, ligou: ligou, caiu: caiu, falou: falou, precisa: precisa, ocupado: ocupado, anota: anota, maquina: maquina, meio: meio, relata: relata};")
  private static native void exporta(Pede chama, Texto recebeu, Nada ligou, Texto caiu, Sim falou, Sim precisa, Sim ocupado, Texto anota, Diz maquina, Diz meio, Nada relata);

  // ---- o que o motor manda para a maquina ----

  @Override
  public void manda(byte[] b) throws IOException {
    if (!envia(Base64.getEncoder().encodeToString(b))) throw new IOException("sem conexao");
  }

  @Override
  public void fecha() {
    solta();
  }

  @JSBody(params = "b64", script = "return globalThis.zPonte.manda(b64);")
  private static native boolean envia(String b64);

  @JSBody(script = "globalThis.zPonte.fecha();")
  private static native void solta();

  // ---- o que o motor conta para a tela ----

  @Override
  public void paraTela(String tipo, String json) {
    conta(tipo, json);
  }

  @JSBody(params = {"t", "j"}, script = "globalThis.zPonte.paraTela(t, j);")
  private static native void conta(String t, String j);

  @Override
  public String trata(String nome, JSONObject d) {
    return ""; // o que so o navegador sabe fazer nao chega ate aqui: ponte.js responde antes
  }

  @Override
  public void comecou(String titulo, JSONObject d) {
    comecou(titulo, d.optBoolean("acesa", true));
  }

  @JSBody(params = {"t", "a"}, script = "globalThis.zPonte.comecou(t, a);")
  private static native void comecou(String t, boolean a);

  @Override
  public void progresso(String texto, int porcento) {
    andamento(texto, porcento);
  }

  @JSBody(params = {"t", "p"}, script = "globalThis.zPonte.progresso(t, p);")
  private static native void andamento(String t, int p);

  @Override
  public void terminou(boolean inteiro, String porque) {
    fim(inteiro, porque);
  }

  @JSBody(params = {"i", "p"}, script = "globalThis.zPonte.terminou(i, p);")
  private static native void fim(boolean i, String p);

  @Override
  public File pasta() {
    return new File("meio"); // no navegador o Meio guarda no localStorage
  }
}
