package com.zirtuno.laser;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * O trabalho em andamento, guardado no celular: o pedido inteiro uma vez so, com os desenhos ja prontos, e o ponto a cada
 * passo. Se o aplicativo fechar, o celular desligar ou a maquina parar, da para seguir da mesma linha. Java puro, sem Android.
 */
final class Meio {
  private final File pedido, ponto, diario, deAntes, ritmos;
  private JSONObject resumo; // o pedido sem os desenhos
  private long gravou, id; // id: o ponto so vale para o pedido com que nasceu
  private String ultimo = "";

  Meio(File pasta) {
    pasta.mkdirs();
    pedido = new File(pasta, "trabalho.json");
    ponto = new File(pasta, "ponto.json");
    diario = new File(pasta, "relatorio.txt");
    deAntes = new File(pasta, "relatorio-antes.txt");
    ritmos = new File(pasta, "ritmos.json");
    if (diario.length() > 400) diario.renameTo(deAntes); // comeca um novo a cada vez que o aplicativo abre
  }

  /** o que a maquina mostrou numa parte: fica ate a tela buscar, mesmo que ela esteja fechada agora */
  synchronized void aprende(JSONObject o) {
    JSONArray l = aprendidos().optJSONArray("lista");
    l.put(o);
    while (l.length() > 40) l.remove(0);
    try {
      escreve(ritmos, new JSONObject().put("lista", l).toString(), false);
    } catch (JSONException e) {
      // sem numero ruim aqui
    }
  }

  private JSONObject aprendidos() {
    JSONObject o = le(ritmos);
    try {
      return o != null && o.optJSONArray("lista") != null ? o : new JSONObject().put("lista", new JSONArray());
    } catch (JSONException e) {
      return new JSONObject();
    }
  }

  /** entrega o que foi anotado, uma vez so */
  synchronized String busca() {
    String s = aprendidos().toString();
    ritmos.delete();
    return s;
  }

  /** falso se o celular nao tem espaco: a gravacao segue, mas sem ter como continuar depois */
  synchronized boolean comeca(JSONObject d) throws JSONException {
    apaga(); // nunca o ponto de um com o desenho de outro
    id = System.currentTimeMillis();
    boolean coube = escreve(pedido, d.put("id", id).toString(), true);
    anota(Motor.Ponto.comeco(0), true, "");
    return coube && ponto.exists();
  }

  /** rodando: o laser estava trabalhando; se isto ficar assim num aplicativo fechado, e porque ele morreu no meio */
  synchronized void anota(Motor.Ponto p, boolean rodando, String porque) {
    long t = System.currentTimeMillis();
    String chave = p.parte + ":" + Math.round(400 * p.feito) + p.gravando + rodando + p.velocidade + "," + p.potencia + p.pausa + porque;
    if (chave.equals(ultimo) && t - gravou < 3000) return;
    ultimo = chave;
    gravou = t;
    try {
      boolean coube = escreve(ponto, new JSONObject().put("id", id).put("parte", p.parte).put("base", p.base).put("feito", p.feito).put("gravando", p.gravando).put("pot", p.potencia).put("vel", p.velocidade).put("serie", p.serie).put("falta", p.falta).put("pausa", p.pausa).put("quando", t).put("rodando", rodando).put("porque", porque).toString(), true);
      if (!coube) {
        ponto.delete(); // um ponto velho faria queimar de novo o que ja esta pronto
        ultimo = "";
      }
    } catch (JSONException e) {
      // sem numero ruim aqui
    }
  }

  synchronized void apaga() {
    resumo = null;
    ultimo = "";
    ponto.delete();
    pedido.delete();
  }

  /** o pedido inteiro, para gravar o resto */
  synchronized JSONObject pedido() {
    JSONObject d = le(pedido), p = le(ponto);
    if (d == null || p == null || d.optLong("id") != p.optLong("id", -1)) return null;
    id = d.optLong("id");
    return d;
  }

  synchronized Motor.Ponto ponto(boolean sozinho) {
    JSONObject o = le(ponto);
    if (o == null) return null;
    Motor.Ponto p = new Motor.Ponto(o.optInt("parte"), o.optDouble("base", 0), o.optDouble("feito", 0), o.optBoolean("gravando"), o.optInt("pot"), o.optInt("vel"));
    p.idade = Math.max(0, System.currentTimeMillis() - o.optLong("quando"));
    p.sozinho = sozinho;
    p.serie = o.optInt("serie", -1);
    p.falta = o.optLong("falta", -1);
    p.pausa = o.optBoolean("pausa");
    return p;
  }

  /** o que a tela precisa saber: que trabalho era e onde ficou */
  synchronized JSONObject conta() {
    JSONObject p = le(ponto);
    if (p == null) return null;
    try {
      if (resumo == null) {
        JSONObject d = pedido();
        if (d == null) return null;
        resumo = new JSONObject().put("titulo", d.optString("titulo")).put("volta", d.opt("volta")).put("de", d.getJSONArray("partes").length());
      }
      for (String k : new String[] {"titulo", "volta", "de"}) p.put(k, resumo.opt(k));
      return p;
    } catch (JSONException e) {
      return null;
    }
  }

  /** O relatorio sobrevive ao aplicativo: sem ele nao ha como saber o que aconteceu. So as linhas novas vao para o arquivo. */
  synchronized void relata(String novas) {
    if (novas.isEmpty() || diario.length() > 600000) return;
    try (FileOutputStream o = new FileOutputStream(diario, true)) {
      o.write(novas.getBytes(StandardCharsets.UTF_8));
    } catch (IOException e) {
      // sem espaco: fica o que ja estava
    }
  }

  /** o fim do relatorio da vez anterior */
  synchronized String deAntes() {
    try {
      String s = deAntes.exists() ? new String(Files.readAllBytes(deAntes.toPath()), StandardCharsets.UTF_8) : "";
      return s.length() > 60000 ? s.substring(s.indexOf('\n', s.length() - 60000) + 1) : s;
    } catch (IOException e) {
      return "";
    }
  }

  private static JSONObject le(File f) {
    try {
      return f.exists() ? new JSONObject(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8)) : null;
    } catch (IOException | JSONException e) {
      return null;
    }
  }

  /** escreve ao lado e troca de nome: se faltar energia no meio, fica o anterior */
  private static boolean escreve(File f, String s, boolean firme) {
    File n = new File(f.getPath() + ".novo");
    try (FileOutputStream o = new FileOutputStream(n)) {
      o.write(s.getBytes(StandardCharsets.UTF_8));
      if (firme) o.getFD().sync();
    } catch (IOException e) {
      n.delete();
      return false;
    }
    if (n.renameTo(f)) return true;
    n.delete();
    return false;
  }
}
