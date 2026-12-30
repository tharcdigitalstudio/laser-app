package com.zirtuno.laser;

import com.sun.net.httpserver.HttpServer;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * A maquina de mentira para a versao por link: os bytes chegam por uma porta (o Bluetooth de mentira do navegador) e os
 * testes mandam nela por outra, com os mesmos comandos do Servidor. MaquinaWeb porta controle ritmo msPorLinha
 */
public class MaquinaWeb {
  public static void main(String[] a) throws Exception {
    MaquinaFalsa[] m = {new MaquinaFalsa(Double.parseDouble(a[2]), 3)};
    m[0].msPorLinha = Double.parseDouble(a[3]);
    HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[1])), 0);
    s.createContext("/maquina", x -> {
      String q = x.getRequestURI().getQuery();
      String r = "";
      if (q.startsWith("linha=")) m[0].msPorLinha = Double.parseDouble(q.substring(6));
      if (q.startsWith("tropeca=")) m[0].tropecaEm = Integer.parseInt(q.substring(8));
      if (q.startsWith("aoCair=")) m[0].aoCair = q.substring(7);
      if (q.startsWith("aoAcabar=")) m[0].aoAcabar = q.substring(9);
      if (q.equals("derruba")) m[0].derruba();
      if (q.startsWith("surda=")) m[0].surda = q.endsWith("1");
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
        JSONObject o = new JSONObject().put("luz", m[0].luz).put("precisao", m[0].precisao).put("infra", m[0].infra).put("gravados", m[0].gravados.size()).put("sinais", m[0].sinais).put("forcas", m[0].forcas.size());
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
    s.start();
    try (ServerSocket porta = new ServerSocket(Integer.parseInt(a[0]), 5, InetAddress.getByName("127.0.0.1"))) {
      System.out.println("pronto");
      while (true) {
        Socket c = porta.accept();
        c.setTcpNoDelay(true);
        OutputStream o = c.getOutputStream();
        m[0].sai = (b, n) -> {
          try {
            o.write(b, 0, n);
            o.flush();
          } catch (IOException e) {
            m[0].fecha();
          }
        };
        m[0].ligada = true;
        new Thread(() -> {
          try {
            DataInputStream d = new DataInputStream(c.getInputStream());
            while (true) {
              byte[] h = new byte[4];
              d.readFully(h);
              byte[] q = new byte[(h[2] & 255) << 8 | h[3] & 255];
              System.arraycopy(h, 0, q, 0, 4);
              d.readFully(q, 4, q.length - 4);
              m[0].manda(q);
            }
          } catch (IOException e) {
            // ligacao fechada: a maquina segue o que estava fazendo
          }
          m[0].fecha();
        }).start();
      }
    }
  }
}
