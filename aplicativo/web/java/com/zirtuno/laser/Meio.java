package com.zirtuno.laser;

import java.io.File;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.teavm.jso.JSBody;

/**
 * O Meio do Android (java/com/zirtuno/laser/Meio.java) para o navegador: as mesmas regras, guardando no localStorage.
 * Mudou uma regra la, mude aqui.
 */
final class Meio {
  private static final String PEDIDO = "z.meio.trabalho", PONTO = "z.meio.ponto", DIARIO = "z.meio.relatorio", ANTES = "z.meio.relatorio-antes", RITMOS = "z.meio.ritmos";
  private JSONObject resumo;
  private long gravou, id;
  private String ultimo = "";

  Meio(File pasta) {
    if (tamanho(DIARIO) > 400) {
      poe(ANTES, pega(DIARIO));
      tira(DIARIO);
    }
  }

  synchronized void aprende(JSONObject o) {
    JSONArray l = aprendidos().optJSONArray("lista");
    l.put(o);
    while (l.length() > 40) l.remove(0);
    try {
      poe(RITMOS, new JSONObject().put("lista", l).toString());
    } catch (JSONException e) {
      // sem numero ruim aqui
    }
  }

  private JSONObject aprendidos() {
    JSONObject o = le(RITMOS);
    try {
      return o != null && o.optJSONArray("lista") != null ? o : new JSONObject().put("lista", new JSONArray());
    } catch (JSONException e) {
      return new JSONObject();
    }
  }

  synchronized String busca() {
    String s = aprendidos().toString();
    tira(RITMOS);
    return s;
  }

  synchronized boolean comeca(JSONObject d) throws JSONException {
    apaga();
    id = System.currentTimeMillis();
    boolean coube = poe(PEDIDO, d.put("id", id).toString());
    anota(Motor.Ponto.comeco(0), true, "");
    return coube && pega(PONTO) != null;
  }

  synchronized void anota(Motor.Ponto p, boolean rodando, String porque) {
    long t = System.currentTimeMillis();
    String chave = p.parte + ":" + Math.round(400 * p.feito) + p.gravando + rodando + p.velocidade + "," + p.potencia + p.pausa + porque;
    if (chave.equals(ultimo) && t - gravou < 3000) return;
    ultimo = chave;
    gravou = t;
    try {
      boolean coube = poe(PONTO, new JSONObject().put("id", id).put("parte", p.parte).put("base", p.base).put("feito", p.feito).put("gravando", p.gravando).put("pot", p.potencia).put("vel", p.velocidade).put("serie", p.serie).put("falta", p.falta).put("pausa", p.pausa).put("quando", t).put("rodando", rodando).put("porque", porque).toString());
      if (!coube) {
        tira(PONTO);
        ultimo = "";
      }
    } catch (JSONException e) {
      // sem numero ruim aqui
    }
  }

  synchronized void apaga() {
    resumo = null;
    ultimo = "";
    tira(PONTO);
    tira(PEDIDO);
  }

  synchronized JSONObject pedido() {
    JSONObject d = le(PEDIDO), p = le(PONTO);
    if (d == null || p == null || d.optLong("id") != p.optLong("id", -1)) return null;
    id = d.optLong("id");
    return d;
  }

  synchronized Motor.Ponto ponto(boolean sozinho) {
    JSONObject o = le(PONTO);
    if (o == null) return null;
    Motor.Ponto p = new Motor.Ponto(o.optInt("parte"), o.optDouble("base", 0), o.optDouble("feito", 0), o.optBoolean("gravando"), o.optInt("pot"), o.optInt("vel"));
    p.idade = Math.max(0, System.currentTimeMillis() - o.optLong("quando"));
    p.sozinho = sozinho;
    p.serie = o.optInt("serie", -1);
    p.falta = o.optLong("falta", -1);
    p.pausa = o.optBoolean("pausa");
    return p;
  }

  synchronized JSONObject conta() {
    JSONObject p = le(PONTO);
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

  synchronized void relata(String novas) {
    if (novas.isEmpty() || tamanho(DIARIO) > 150000) return;
    String antes = pega(DIARIO);
    poe(DIARIO, (antes == null ? "" : antes) + novas);
  }

  synchronized String deAntes() {
    String s = pega(ANTES);
    if (s == null) return "";
    return s.length() > 60000 ? s.substring(s.indexOf('\n', s.length() - 60000) + 1) : s;
  }

  private static JSONObject le(String k) {
    String s = pega(k);
    try {
      return s == null ? null : new JSONObject(s);
    } catch (JSONException e) {
      return null;
    }
  }

  @JSBody(params = "k", script = "try { return localStorage.getItem(k); } catch (e) { return null; }")
  private static native String pega(String k);

  @JSBody(params = {"k", "v"}, script = "try { localStorage.setItem(k, v); return true; } catch (e) { return false; }")
  private static native boolean poe(String k, String v);

  @JSBody(params = "k", script = "try { localStorage.removeItem(k); } catch (e) {}")
  private static native void tira(String k);

  private static int tamanho(String k) {
    String s = pega(k);
    return s == null ? 0 : s.length();
  }
}
