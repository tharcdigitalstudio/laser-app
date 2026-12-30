package com.zirtuno.laser;

import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/** A maquina de mentira atras de uma porta, para o aplicativo no emulador, onde nao ha Bluetooth. */
public class MaquinaTcp {
  public static void main(String[] a) throws Exception {
    MaquinaFalsa m = new MaquinaFalsa(Double.parseDouble(a[1]), 3);
    if (a.length > 2) m.msPorLinha = Double.parseDouble(a[2]);
    try (ServerSocket s = new ServerSocket(Integer.parseInt(a[0]), 5, InetAddress.getByName("127.0.0.1"))) {
      System.out.println("esperando");
      while (true) {
        Socket c = s.accept();
        c.setTcpNoDelay(true);
        System.out.println("ligou");
        OutputStream o = c.getOutputStream();
        m.sai = (b, n) -> {
          try {
            o.write(b, 0, n);
            o.flush();
          } catch (IOException e) {
            m.fecha();
          }
        };
        m.ligada = true;
        try {
          DataInputStream d = new DataInputStream(c.getInputStream());
          while (true) {
            byte[] h = new byte[4];
            d.readFully(h);
            byte[] q = new byte[(h[2] & 255) << 8 | h[3] & 255];
            System.arraycopy(h, 0, q, 0, 4);
            d.readFully(q, 4, q.length - 4);
            if (q[1] != Protocolo.ESTADO && q[1] != Protocolo.DADOS) System.out.println("< " + Protocolo.hexa(q, 40));
            m.manda(q);
          }
        } catch (EOFException e) {
          System.out.println("desligou; partes gravadas " + m.gravados.size());
        } catch (IOException e) {
          System.out.println("caiu " + e.getMessage());
        }
        m.fecha();
      }
    }
  }
}
