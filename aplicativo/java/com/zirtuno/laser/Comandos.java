package com.zirtuno.laser;

import com.zirtuno.laser.Protocolo.Estado;
import com.zirtuno.laser.Protocolo.Trabalho;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Traduz os pedidos da tela para o motor, e o que o motor conta para a tela. */
final class Comandos implements Motor.Ouvinte {
  /** O que so o Android sabe fazer. */
  interface Casa {
    void paraTela(String tipo, String json);

    String trata(String nome, JSONObject d) throws JSONException;

    void comecou(String titulo, JSONObject pedido);

    void progresso(String texto, int porcento);

    void terminou(boolean inteiro, String porque);

    /** onde guardar o trabalho em andamento */
    java.io.File pasta();
  }

  final Motor motor;
  final Meio meio;
  private final long[] relatadas = {0};
  private long relatou;
  private volatile Motor.Ponto onde = Motor.Ponto.comeco(0);
  private volatile boolean soOlha;
  private double[] pesos = {1}; // quanto cada parte costuma demorar, em ms: para o andamento do trabalho todo
  private final double ritmo; // 1 = tempo real; os testes aceleram
  private volatile Prazo prazo; // quanto falta do trabalho inteiro
  private List<Trabalho> fila; // o trabalho em andamento, para anotar o ritmo de cada parte
  private volatile int atual, velocidade;
  private volatile boolean mexida; // a velocidade da parte atual mudou no meio
  private int anotada = -1; // a ultima parte cujo ritmo ja foi anotado
  private final Casa casa;
  private volatile String ultimaMaquina = "";
  private String ultimoAndar = "";
  private long quando;

  Comandos(Casa c, double ritmo) {
    casa = c;
    this.ritmo = ritmo;
    meio = new Meio(c.pasta());
    motor = new Motor(this, ritmo);
  }

  /** o que a maquina disse de si, para uma tela que acabou de abrir */
  String maquina() {
    return ultimaMaquina;
  }

  String chama(String nome, String json) {
    try {
      JSONObject d = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
      switch (nome) {
        case "grava":
          if (motor.ocupado()) return "";
          List<Trabalho> f = partes(d.getJSONArray("partes"));
          soOlha = false;
          if (!meio.comeca(d)) casa.paraTela("contou", "{\"texto\":\"O celular está sem espaço: se parar no meio, não vai dar para continuar da mesma linha.\"}");
          comeca(d, f, Motor.Ponto.comeco(0));
          return "";
        case "retoma": // a pessoa mandou continuar
          return retoma(true, true, d.optDouble("feito", -1)) ? "{\"ok\":true}" : "";
        case "confere": // o aplicativo foi fechado com a maquina trabalhando: so olha, sem ligar o laser
          return retoma(false, false, -1) ? "{\"ok\":true}" : "";
        case "ritmos":
          return meio.busca();
        case "meio":
          return String.valueOf(meio());
        case "descarta":
          if (!motor.ocupado()) meio.apaga();
          return "";
        case "pausa":
          motor.pausa();
          return "";
        case "continua":
          motor.continua();
          return "";
        case "para":
          motor.para();
          return "";
        case "ajusta":
          motor.ajusta(d.getInt("pot"), d.getInt("vel"));
          if (d.getInt("vel") != velocidade) mexida = true;
          if (d.has("laser") && prazo != null) prazo.muda(d.getDouble("laser"));
          return "";
        case "luz":
          motor.luz(d.getInt("x"), d.getInt("y"), d.getInt("w"), d.getInt("h"));
          return "";
        case "percorre":
          motor.percorre(Base64.getDecoder().decode(d.getString("pontos")));
          return "";
        case "apaga":
          motor.apaga();
          return "";
        case "maquina":
          motor.maquina(d.getInt("luz"), d.getInt("precisao"));
          return "";
        case "rolete":
          motor.rolete(d.getBoolean("liga"));
          return "";
        case "infra":
          motor.infra(d.getBoolean("liga"));
          return "";
        case "destrava":
          motor.destrava();
          return "";
        case "relatorio":
          return new JSONObject().put("texto", (meio.deAntes().isEmpty() ? "" : "Da vez anterior\n" + meio.deAntes() + "\nAgora\n") + motor.relatorio()).toString();
        default:
          return casa.trata(nome, d);
      }
    } catch (JSONException | IllegalArgumentException e) {
      motor.anota("pedido ruim " + nome + ": " + e.getMessage());
      return "";
    }
  }

  private void comeca(JSONObject d, List<Trabalho> f, Motor.Ponto de) {
    ultimoAndar = "";
    onde = de;
    JSONArray p = d.optJSONArray("partes");
    pesos = new double[Math.max(1, p == null ? 1 : p.length())];
    double[] envio = new double[pesos.length], laser = new double[pesos.length];
    double[][] perfil = new double[pesos.length][];
    double ida = 0;
    for (int i = 0; i < pesos.length; i++) {
      JSONObject q = p == null ? null : p.optJSONObject(i);
      pesos[i] = Math.max(1, q == null ? 1 : q.optDouble("peso", 1));
      envio[i] = q == null ? 0 : q.optDouble("envio", 0);
      laser[i] = Math.max(1, pesos[i] - envio[i]);
      JSONArray r = q == null ? null : q.optJSONArray("perfil");
      if (r != null) {
        perfil[i] = new double[r.length()];
        for (int k = 0; k < r.length(); k++) perfil[i][k] = r.optDouble(k);
      }
      if (q != null) ida = q.optDouble("ida", ida);
    }
    prazo = new Prazo(envio, laser, perfil, ida, d.optLong("descanso"));
    fila = f;
    atual = de.parte;
    anotada = -1;
    mexida = false;
    casa.comecou(d.optString("titulo"), d);
    motor.grava(f, d.optLong("descanso"), de);
  }

  /** segue o trabalho guardado. sozinho: pode religar o laser; senao, so acompanha se a maquina ainda estiver gravando */
  private boolean retoma(boolean sozinho, boolean agora, double feito) {
    if (motor.ocupado()) return true;
    JSONObject d = meio.pedido();
    Motor.Ponto p = meio.ponto(sozinho);
    if (d == null || p == null) return false;
    if (agora) {
      p.idade = 0; // a pessoa acabou de confirmar
      p.pausa = false;
    }
    if (feito >= 0) { // olhou a chapa e disse de onde
      Motor.Ponto q = feito > 0.999 ? Motor.Ponto.comeco(p.parte + 1) : new Motor.Ponto(p.parte, 0, feito, false, p.potencia, p.velocidade);
      q.sozinho = p.sozinho;
      p = q;
    }
    soOlha = !sozinho;
    try {
      motor.anota("retoma da parte " + p.parte + ", " + Math.round(1000 * p.feito) / 10.0 + "%, vista ha " + p.idade / 1000 + " s" + (sozinho ? "" : "; so confere"));
      comeca(d, partes(d.getJSONArray("partes")), p);
      return true;
    } catch (JSONException | IllegalArgumentException e) {
      motor.anota("trabalho guardado ruim: " + e.getMessage());
      meio.apaga();
      return false;
    }
  }

  /** o Android fechou o aplicativo no meio e o trouxe de volta: segue, se foi agora ha pouco */
  boolean retomaSozinho() {
    JSONObject m = meio.conta();
    return m != null && m.optBoolean("rodando") && System.currentTimeMillis() - m.optLong("quando") < 5 * 60000 && retoma(true, false, -1);
  }

  boolean ficouNoMeio() {
    JSONObject m = meio.conta();
    return m != null && m.optBoolean("rodando");
  }

  /** o trabalho interrompido, ou o que esta em andamento; null se nao ha */
  JSONObject meio() {
    JSONObject m = meio.conta();
    if (m == null) return null;
    try {
      return m.put("vivo", motor.ocupado());
    } catch (JSONException e) {
      return null;
    }
  }

  /** leva o relatorio para o arquivo, de tempos em tempos ou ja */
  void relata(boolean ja) {
    long t = System.nanoTime() / 1000000;
    if (!ja && t - relatou < 2500) return;
    relatou = t;
    meio.relata(motor.novidades(relatadas));
  }

  @Override
  public void parouTarde(Motor.Ponto p) {
    onde = p;
    meio.anota(p, false, "parou");
    relata(true);
    casa.paraTela("parouTarde", "{}");
  }

  @Override
  public void posicao(Motor.Ponto p) {
    onde = p;
    if (soOlha) return; // ainda nao se sabe se ela esta gravando: o que esta guardado continua valendo
    meio.anota(p, true, "");
    relata(false);
  }

  private static List<Trabalho> partes(JSONArray a) throws JSONException {
    List<Trabalho> f = new ArrayList<>();
    for (int i = 0; i < a.length(); i++) {
      JSONObject p = a.getJSONObject(i);
      f.add(
          new Trabalho(
              p.getString("nome"), p.getInt("x"), p.getInt("y"), p.getInt("w"), p.getInt("h"), p.getInt("pot"), p.getInt("vel"), p.getInt("passadas"), Base64.getDecoder().decode(p.getString("dados")), p.optBoolean("linha")));
    }
    return f;
  }

  @Override
  public void andou(Motor.Andamento a) {
    if (a.fase.equals("gravando") || a.fase.equals("pausada")) soOlha = false;
    int feito = (int) Math.floor(100 * a.feito + 1e-6);
    // o trabalho todo: as partes prontas e o pedaco da atual, pelo tempo de cada uma
    double soma = 0, antes = 0;
    double[] q = pesos;
    for (int i = 0; i < q.length; i++) {
      soma += q[i];
      if (i < a.parte) antes += q[i];
    }
    double desta = a.parte >= 0 && a.parte < q.length ? q[a.parte] : 0, f = a.fase.equals("descansando") ? 1 : a.feito;
    double total = a.de < 1 || soma <= 0 ? 0 : Math.min(1, (antes + f * desta) / soma);
    long t = System.nanoTime() / 1000000;
    long resta = a.de < 1 || prazo == null ? -1 : prazo.resta(a, (long) (t * ritmo));
    if (a.de > 0) {
      if (a.parte != atual) mexida = false;
      atual = a.parte;
      velocidade = a.velocidade;
    }
    String chave = a.fase + a.parte + ":" + a.progresso + ":" + feito;
    if (chave.equals(ultimoAndar) && t - quando < 450) return;
    ultimoAndar = chave;
    quando = t;
    try {
      casa.paraTela("andou", new JSONObject().put("fase", a.fase).put("parte", a.parte).put("de", a.de).put("nome", a.nome).put("progresso", a.progresso).put("feito", a.feito).put("total", total).put("falta", a.falta).put("resta", resta).put("ms", a.ms).put("pot", a.potencia).put("vel", a.velocidade).toString());
    } catch (JSONException e) {
      return;
    }
    if (a.de < 1) return;
    String qual = a.de > 1 ? "Parte " + (a.parte + 1) + " de " + a.de + ": " : "";
    // o tempo vem primeiro: a notificacao fechada corta o fim da linha
    String fala = Prazo.falta(resta), quanto = "F" + fala.substring(1);
    String s = a.fase.equals("pausada") ? "Pausada. " + quanto + ". " + qual + a.nome
        : a.fase.equals("reconectando") ? "Reconectando. " + quanto + ". O progresso está guardado"
        : a.fase.equals("descansando") ? quanto + " · esfriando entre as partes"
        : a.fase.equals("gravando") ? quanto + " · " + qual + a.nome + (a.de > 1 ? " " + feito + "%" : "")
        : quanto + " · " + qual + a.nome;
    casa.progresso(s, (int) Math.floor(100 * total + 1e-6));
  }

  @Override
  public void parteFeita(int i, Trabalho t, long ms, boolean limpa) {
    int q = 0;
    if (t.linha) q = t.dados.length / 4;
    else for (byte b : t.dados) q += Integer.bitCount(b & 255);
    motor.anota("feita " + t.nome + (t.linha ? " (linha) " : " ") + t.w + "x" + t.h + " queima " + q + " pot " + t.potencia + " vel " + t.velocidade + " passadas " + t.passadas + " em " + ms + " ms" + (limpa ? "" : ", com interrupcao"));
    // de uma vez so, o tempo dela; com queda ou retomada, o ritmo que deu para ver
    anota(i, limpa && !mexida ? ms : prazo == null ? -1 : prazo.visto(i));
    try {
      casa.paraTela("feita", new JSONObject().put("i", i).put("ms", ms).put("queima", q).put("limpa", limpa).toString());
    } catch (JSONException e) {
      // sem numero, segue
    }
  }

  /** guarda quanto a parte i levou (ou levaria, no ritmo visto), para a conta do aplicativo aprender */
  private void anota(int i, long ms) {
    List<Trabalho> f = fila;
    if (f == null || i < 0 || i >= f.size() || i == anotada || ms <= 1500) return;
    anotada = i;
    Trabalho t = f.get(i);
    int v = i == atual && velocidade > 0 ? velocidade : t.velocidade;
    try {
      JSONObject o = new JSONObject().put("v", v).put("p", t.passadas).put("ms", ms);
      if (t.linha) o.put("k", "linha").put("l", t.dados.length / 4);
      else {
        // linhas com algo e trechos por linha (ate 60), como na conta do aplicativo (tempo.js)
        int largura = (t.w + 7) / 8, cheias = 0, trechos = 0;
        for (int j = 0; j < t.h; j++) {
          int q = 0;
          boolean antes = false;
          for (int x = 0; x < t.w; x++) {
            boolean p = (t.dados[j * largura + (x >> 3)] & 128 >> (x & 7)) != 0;
            if (p && !antes) q++;
            antes = p;
          }
          if (q > 0) cheias++;
          trechos += Math.min(60, q);
        }
        o.put("w", t.w).put("l", t.h).put("n", cheias).put("t", trechos);
      }
      meio.aprende(o);
    } catch (JSONException e) {
      // sem numero, segue
    }
  }

  @Override
  public void acabou(boolean inteiro, String porque) {
    if (!inteiro && prazo != null) anota(atual, prazo.visto(atual)); // parou no meio: o que ela mostrou vale
    if (inteiro) meio.apaga();
    else meio.anota(onde, false, porque);
    relata(true);
    casa.terminou(inteiro, porque);
    try {
      casa.paraTela("acabou", new JSONObject().put("inteiro", inteiro).put("porque", porque).toString());
    } catch (JSONException e) {
      casa.paraTela("acabou", "{\"inteiro\":false,\"porque\":\"\"}");
    }
  }

  @Override
  public void ajeitou(String nome, boolean aceitou) {
    motor.anota("ajuste " + nome + (aceitou ? " aceito" : " recusado"));
    try {
      casa.paraTela("ajeitou", new JSONObject().put("nome", nome).put("ok", aceitou).toString());
    } catch (JSONException e) {
      // nada a contar
    }
  }

  @Override
  public void estado(Estado e) {
    try {
      String j = new JSONObject().put("versao", e.versao).put("programa", e.programa).put("largura", e.largura).put("altura", e.altura).put("pontos", e.pontosPorMm).put("precisao", e.precisao).put("espera", e.espera).put("modelo", e.modelo).put("tipo", e.tipo).put("rolete", e.rolete()).put("infra", e.infra).toString();
      if (j.equals(ultimaMaquina)) return;
      ultimaMaquina = j;
      casa.paraTela("maquina", j);
    } catch (JSONException x) {
      // fica com o que ja sabia
    }
  }
}
