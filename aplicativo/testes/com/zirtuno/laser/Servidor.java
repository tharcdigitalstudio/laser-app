package com.zirtuno.laser;

import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import org.json.JSONObject;

/** A tela de verdade, no navegador, com o motor de verdade e uma maquina de mentira. */
public class Servidor {
  public static void main(String[] a) throws Exception {
    double ritmo = Double.parseDouble(a[1]);
    Path raiz = Path.of("assets/app");
    LinkedBlockingQueue<String> saida = new LinkedBlockingQueue<>();
    MaquinaFalsa[] m = {new MaquinaFalsa(ritmo, 1)};
    Comandos[] c = new Comandos[1];
    String[] guardado = {null};
    JSONObject[] energia = {new JSONObject().put("livre", true).put("economia", false).put("avisos", true)};
    java.io.File pasta = Files.createTempDirectory("meio").toFile();
    StringBuilder diario = new StringBuilder();
    Comandos.Casa casa =
        new Comandos.Casa() {
          public void paraTela(String t, String j) {
            saida.add("[\"" + t + "\"," + j + "]");
          }

          public String trata(String n, JSONObject d) {
            diario.append(n).append(' ');
            switch (n) {
              case "inicio":
                return new JSONObject().put("versao", "teste").put("escuro", "1".equals(System.getProperty("escuro"))).put("margens", new JSONObject().put("cima", 36).put("baixo", 20)).put("guardado", guardado[0] == null ? JSONObject.NULL : guardado[0]).put("energia", energia[0]).put("meio", c[0].meio() == null ? JSONObject.NULL : c[0].meio()).toString();
              case "guarda":
                guardado[0] = d.getString("v");
                return "";
              case "conecta":
                paraTela("ligacao", "{\"estado\":\"ligando\",\"nome\":\"Engraver-000A6B\"}");
                new Thread(() -> {
                  try {
                    Thread.sleep(250);
                  } catch (InterruptedException e) {
                    return;
                  }
                  m[0].liga(c[0].motor);
                  paraTela("ligacao", "{\"estado\":\"ligada\",\"nome\":\"Engraver-000A6B\"}");
                }).start();
                return "{}";
              case "desliga":
                m[0].fecha();
                c[0].motor.caiu("pedido");
                paraTela("ligacao", "{\"estado\":\"desligada\"}");
                return "";
              case "copia":
                return "{\"ok\":true}";
              case "libera":
                energia[0].put(d.getString("o").equals("economia") ? "economia" : "livre", !d.getString("o").equals("economia"));
                paraTela("energia", energia[0].toString());
                return "";
              case "avisos":
                energia[0].put("avisos", true);
                paraTela("energia", energia[0].toString());
                return "";
              default:
                return "";
            }
          }

          public void comecou(String t, JSONObject d) {}

          public void progresso(String t, int p) {}

          public void terminou(boolean inteiro, String porque) {}

          public java.io.File pasta() {
            return pasta;
          }
        };
    c[0] = new Comandos(casa, ritmo);
    HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[0])), 0);
    s.setExecutor(Executors.newCachedThreadPool());
    s.createContext("/chama", x -> {
      String j = new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      byte[] r = String.valueOf(c[0].chama(x.getRequestURI().getQuery(), j)).getBytes(StandardCharsets.UTF_8);
      x.sendResponseHeaders(200, r.length == 0 ? -1 : r.length);
      try (OutputStream o = x.getResponseBody()) {
        o.write(r);
      }
    });
    s.createContext("/maquina", x -> {
      String q = x.getRequestURI().getQuery();
      String r = "";
      if (q.startsWith("linha=")) m[0].msPorLinha = Double.parseDouble(q.substring(6));
      if (q.startsWith("tropeca=")) m[0].tropecaEm = Integer.parseInt(q.substring(8));
      if (q.equals("cansado")) {
        energia[0] = new JSONObject().put("livre", false).put("economia", true).put("avisos", false);
      }
      if (q.startsWith("aoCair=")) m[0].aoCair = q.substring(7);
      if (q.startsWith("aoAcabar=")) m[0].aoAcabar = q.substring(9);
      if (q.equals("derruba")) {
        m[0].derruba();
        casa.paraTela("ligacao", "{\"estado\":\"ligando\",\"nome\":\"Engraver-000A6B\"}");
      }
      if (q.startsWith("surda=")) m[0].surda = q.endsWith("1");
      if (q.equals("mata")) { // o Android fecha o aplicativo: motor e comandos novos, com o que ficou no celular
        m[0].derruba();
        c[0].motor.encerra();
        c[0] = new Comandos(casa, ritmo);
      }
      if (q.equals("metal")) {
        int uma = 0, mais = 0;
        java.util.Set<Integer> linhas = new java.util.HashSet<>();
        for (int i = 0; i < m[0].metal.length; i++) {
          if (m[0].metal[i] > 0) uma++;
          if (m[0].metal[i] > 1) {
            mais++;
            linhas.add(i / 1600);
          }
        }
        r = new JSONObject().put("queimados", uma).put("repetidos", mais).put("linhas", linhas.size()).put("gravas", m[0].gravas).put("perguntas", m[0].perguntas).toString();
      }
      if (q.startsWith("sabe=")) m[0].sabe = Integer.parseInt(q.substring(5));
      if (q.equals("percurso")) r = m[0].percurso == null ? "" : java.util.Base64.getEncoder().encodeToString(m[0].percurso);
      if (q.equals("resumo")) {
        JSONObject o = new JSONObject().put("luz", m[0].luz).put("precisao", m[0].precisao).put("infra", m[0].infra).put("gravados", m[0].gravados.size()).put("sinais", m[0].sinais).put("forcas", m[0].forcas.size()).put("chamadas", diario.toString());
        StringBuilder t = new StringBuilder();
        for (byte[] g : m[0].gravados) t.append(MaquinaFalsa.par(g, 7)).append(',').append(MaquinaFalsa.par(g, 9)).append(',').append(MaquinaFalsa.par(g, 11)).append(',').append(MaquinaFalsa.par(g, 13)).append(',').append(g[17] & 255).append(',').append(100 - (g[18] & 255)).append(',').append(g[37] & 15).append(';');
        r = o.put("trabalhos", t.toString()).toString();
      }
      if (q.startsWith("bruto=")) r = java.util.Base64.getEncoder().encodeToString(m[0].gravados.get(Integer.parseInt(q.substring(6))));
      if (q.equals("zera")) m[0].gravados.clear();
      byte[] b = r.getBytes(StandardCharsets.UTF_8);
      x.sendResponseHeaders(200, b.length == 0 ? -1 : b.length);
      try (OutputStream o = x.getResponseBody()) {
        o.write(b);
      }
    });
    s.createContext("/eventos", x -> {
      x.getResponseHeaders().add("Content-Type", "text/event-stream");
      x.sendResponseHeaders(200, 0);
      saida.clear();
      try (OutputStream o = x.getResponseBody()) {
        while (true) {
          String e = saida.poll(1, java.util.concurrent.TimeUnit.SECONDS);
          o.write((e == null ? ": \n\n" : "data: " + e + "\n\n").getBytes(StandardCharsets.UTF_8));
          o.flush();
        }
      } catch (Exception e) {
        // a pagina fechou
      }
    });
    s.createContext("/", x -> {
      String p = x.getRequestURI().getPath();
      Path f = raiz.resolve(p.equals("/") ? "index.html" : p.substring(1));
      if (!Files.exists(f)) {
        x.sendResponseHeaders(404, -1);
        return;
      }
      byte[] b = Files.readAllBytes(f);
      x.getResponseHeaders().add("Content-Type", p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : "text/html");
      x.sendResponseHeaders(200, b.length);
      try (OutputStream o = x.getResponseBody()) {
        o.write(b);
      }
    });
    s.start();
    System.out.println("pronto");
  }
}
