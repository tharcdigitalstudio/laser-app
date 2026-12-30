package com.zirtuno.laser;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONException;
import org.json.JSONObject;

/** O que vive enquanto o aplicativo estiver aberto ou gravando, com ou sem a tela na frente. */
final class Nucleo implements Comandos.Casa, Radio.Ouvinte {
  interface Tela {
    void recebe(String tipo, String json);

    String trata(String nome, JSONObject d) throws JSONException;

    void gravando(boolean sim);

    boolean naFrente();
  }

  private static Nucleo unico;

  static synchronized Nucleo de(Context c) {
    if (unico == null) unico = new Nucleo(c.getApplicationContext());
    return unico;
  }

  final Context ctx;
  final SharedPreferences pref;
  final Comandos comandos;
  final Radio radio;
  final Arquivos arquivos;
  private final Handler mao = new Handler(Looper.getMainLooper());
  private volatile Tela tela;
  volatile String titulo = "", texto = "";
  volatile int porcento;
  volatile boolean gravando, acesa = true, ligada;
  private volatile boolean avisa;
  volatile boolean vendo; // a tela da gravacao esta a vista

  private Nucleo(Context c) {
    ctx = c;
    pref = c.getSharedPreferences("zirtuno", Context.MODE_PRIVATE);
    comandos = new Comandos(this, 1);
    radio = new Radio(c, comandos.motor, this, pref);
    arquivos = new Arquivos(c);
  }

  void mostra(Tela t) {
    tela = t;
    mao.removeCallbacks(cansou);
  }

  @Override
  public java.io.File pasta() {
    return new java.io.File(ctx.getFilesDir(), "meio");
  }

  /** ligada, sem gravar e sem ninguem olhando: solta a maquina e a bateria do celular */
  private final Runnable cansou = this::cansou;

  private void cansou() {
    if (!gravando && !comandos.motor.precisa() && ligada) radio.desliga();
  }

  void escondida() {
    mao.removeCallbacks(cansou);
    mao.postDelayed(cansou, 40 * 60000);
  }

  /** a pessoa fechou o aplicativo na lista de recentes */
  void fechada() {
    if (!gravando) radio.desliga();
  }

  /** O servico segura o aplicativo acordado enquanto houver maquina ligada: comeca com a tela aberta e dura ate desligar. */
  private void protege() {
    try {
      ctx.startForegroundService(new Intent(ctx, Servico.class));
    } catch (RuntimeException e) {
      comandos.motor.anota("servico: " + e); // sem ele a gravacao segue, so nao fica protegida em segundo plano
    }
  }

  boolean temTela() {
    return tela != null;
  }

  void esconde(Tela t) {
    if (tela == t) tela = null;
  }

  @Override
  public void paraTela(String tipo, String json) {
    Tela t = tela;
    if (t != null) t.recebe(tipo, json);
  }

  @Override
  public String trata(String nome, JSONObject d) throws JSONException {
    switch (nome) {
      case "vendo":
        vendo = d.optBoolean("sim");
        return "";
      case "guardaArquivo":
        arquivos.guarda(d.getString("id"), d.getString("b64"));
        return "";
      case "leArquivo":
        return arquivos.le(d.getString("id"));
      case "apagaArquivo":
        arquivos.apaga(d.getString("id"));
        return "";
      case "arquivos":
        return arquivos.lista();
      case "pega":
        return arquivos.pega(d.getInt("i"));
      case "pegaTexto":
        return new JSONObject().put("texto", arquivos.texto).toString();
      default:
    }
    Tela t = tela;
    return t == null ? "" : t.trata(nome, d);
  }

  @Override
  public void comecou(String t, JSONObject d) {
    titulo = t;
    acesa = d.optBoolean("acesa", true);
    avisa = d.optBoolean("avisa");
    texto = "Preparando";
    porcento = 0;
    gravando = true;
    mao.post(
        () -> {
          protege();
          if (tela != null) tela.gravando(acesa);
        });
  }

  @Override
  public void progresso(String t, int p) {
    if (t.equals(texto) && p == porcento) return;
    texto = t;
    porcento = p;
    Servico.atualiza();
  }

  @Override
  public void terminou(boolean inteiro, String porque) {
    gravando = false;
    mao.post(
        () -> {
          if ((avisa || !inteiro) && !porque.equals("parou") && (tela == null || !tela.naFrente() || !vendo)) Servico.pronta(ctx, titulo, inteiro);
          if (tela == null || !tela.naFrente()) escondida(); // ninguem olhando: conta o tempo para soltar a maquina
          if (ligada) Servico.sossega();
          else Servico.encerra();
          if (tela != null) tela.gravando(false);
        });
  }

  @Override
  public void ligacao(String estado, String nome, String motivo) {
    boolean l = !estado.equals("desligada") && (ligada || estado.equals("ligada"));
    if (l != ligada) {
      ligada = l;
      if (l) protege();
      else if (!gravando) Servico.encerra();
    }
    Servico.atualiza();
    comandos.relata(true);
    try {
      paraTela("ligacao", new JSONObject().put("estado", estado).put("nome", nome).put("motivo", motivo).toString());
    } catch (JSONException e) {
      // nada a contar
    }
  }

  @Override
  public void achou(String nome, String mac) {
    try {
      paraTela("achou", new JSONObject().put("nome", nome).put("mac", mac).toString());
    } catch (JSONException e) {
      // nada a contar
    }
  }
}
