package com.zirtuno.laser;

import java.util.Arrays;

/**
 * A conversa com a DJ6, por Bluetooth serial. Java puro, sem Android.
 * Vai:   AB comando tamanho(2) corpo soma(2)
 * Volta: BA tipo    tamanho(2) estado soma(2)
 * Tudo em pontos de 0,05 mm, com a origem no canto de cima, a esquerda, da area de gravacao.
 */
final class Protocolo {
  static final int ESTADO = 1, ROLETE = 2, SEM_ROLETE = 3, LUZ = 4, APAGA = 6, PARA = 7, PAUSA = 8, CONTINUA = 9, FORCA = 11, MAQUINA = 12, PREPARA = 13, GRAVA = 16, PERCORRE = 17, INFRA = 22, SEM_INFRA = 23, CABECA = 100, DADOS = 101;
  static final int BLOCO = 4000, INICIO = 34, SETOR = 4094;
  static final int LIVRE = 0, APAGANDO = 1, PRONTA = 2;
  static final int PERCURSO = 1975; // pontos que cabem num pedido de luz

  private Protocolo() {}

  static byte[] quadro(int comando, byte... corpo) {
    byte[] q = new byte[corpo.length + 6];
    q[0] = (byte) 0xAB;
    q[1] = (byte) comando;
    q[2] = (byte) (q.length >> 8);
    q[3] = (byte) q.length;
    System.arraycopy(corpo, 0, q, 4, corpo.length);
    int s = soma(q, 0, q.length - 2);
    q[q.length - 2] = (byte) (s >> 8);
    q[q.length - 1] = (byte) s;
    return q;
  }

  static int soma(byte[] b, int de, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += b[de + i] & 255;
    return s & 0xFFFF;
  }

  /** Retangulo de luz fraca, sem marcar. */
  static byte[] luz(int cx, int cy, int w, int h) {
    byte[] c = new byte[8];
    dois(c, 0, cx);
    dois(c, 2, cy);
    dois(c, 4, w);
    dois(c, 6, h);
    return quadro(LUZ, c);
  }

  /** A luz fraca anda por cima do desenho: pontos x, y de 2 bytes cada, na area da maquina. */
  static byte[] percorre(byte[] pontos) {
    if (pontos.length < 8 || pontos.length % 4 != 0 || pontos.length > PERCURSO * 4) throw new IllegalArgumentException("percurso");
    return quadro(PERCORRE, pontos);
  }

  /** Ajustes que ficam guardados na maquina: forca da luz de posicao e precisao (0 alta, 1 media, 2 baixa). */
  static byte[] maquina(int luz, int precisao) {
    return quadro(MAQUINA, (byte) limite(luz, 0, 100), (byte) limite(precisao, 0, 2));
  }

  /** A maquina recebe o inverso da velocidade: quanto maior, mais tempo em cada ponto. */
  static byte[] forca(int potencia, int velocidade) {
    return quadro(FORCA, (byte) potencia, (byte) (100 - velocidade));
  }

  /**
   * Apaga a memoria e descreve o trabalho: posicao pelo centro, tamanho, forca e passadas.
   * Sao dois desenhos possiveis: o de pontos, varrido linha por linha, e o de linha continua, que o laser percorre.
   */
  static byte[] cabeca(Trabalho t, boolean infra) {
    byte[] c = new byte[34];
    int cx = t.x + t.w / 2, cy = t.y + t.h / 2, linha = t.linha ? INICIO : INICIO + t.dados.length;
    dois(c, 0, (t.dados.length + INICIO) / SETOR + 1);
    c[2] = 1;
    dois(c, 3, cx);
    dois(c, 5, cy);
    dois(c, 7, t.linha ? 0 : t.w);
    dois(c, 9, t.linha ? 0 : t.h);
    dois(c, 11, INICIO);
    c[13] = (byte) t.potencia;
    c[14] = (byte) (100 - t.velocidade);
    dois(c, 15, cx);
    dois(c, 17, cy);
    if (t.linha) {
      dois(c, 19, t.w);
      dois(c, 21, t.h);
    }
    quatro(c, 23, linha);
    c[27] = c[13];
    c[28] = c[14];
    if (t.linha) quatro(c, 29, t.dados.length / 4);
    c[33] = (byte) (t.passadas | (infra ? 128 : 0));
    return quadro(CABECA, c);
  }

  static int blocos(byte[] dados) {
    return (dados.length + BLOCO - 1) / BLOCO;
  }

  static byte[] bloco(int n, byte[] dados) {
    int de = n * BLOCO, len = Math.min(BLOCO, dados.length - de);
    byte[] c = new byte[len + 2];
    dois(c, 0, n);
    System.arraycopy(dados, de, c, 2, len);
    return quadro(DADOS, c);
  }

  private static void dois(byte[] b, int i, int v) {
    b[i] = (byte) (v >> 8);
    b[i + 1] = (byte) v;
  }

  private static void quatro(byte[] b, int i, int v) {
    dois(b, i, v >> 16);
    dois(b, i + 2, v);
  }

  static String hexa(byte[] b, int max) {
    StringBuilder s = new StringBuilder();
    for (int i = 0; i < Math.min(max, b.length); i++) s.append(String.format("%02X ", b[i]));
    if (b.length > max) s.append("... ").append(b.length).append(" bytes");
    return s.toString().trim();
  }

  /**
   * Uma parte do cartao. De pontos: 1 bit cada, linhas completas em bytes, 1 = queima.
   * De linha: x e y de cada ponto do traco, 2 bytes cada, a partir do canto da parte; onde ha salto, o laser apaga.
   */
  static final class Trabalho {
    final String nome;
    final int x, y, w, h, potencia, velocidade, passadas, marca;
    final byte[] dados;
    final boolean linha;
    double base; // que fracao da parte inteira ficou de fora, por ja estar no metal

    Trabalho(String nome, int x, int y, int w, int h, int potencia, int velocidade, int passadas, byte[] dados) {
      this(nome, x, y, w, h, potencia, velocidade, passadas, dados, false);
    }

    Trabalho(String nome, int x, int y, int w, int h, int potencia, int velocidade, int passadas, byte[] dados, boolean linha) {
      this.nome = nome;
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.potencia = limite(potencia, 1, 100);
      this.velocidade = limite(velocidade, 1, 100);
      this.passadas = limite(passadas, 1, 15);
      this.dados = dados;
      this.linha = linha;
      if (w < 1 || h < 1 || x < 0 || y < 0 || (linha ? dados.length < 4 || dados.length % 4 != 0 : dados.length != (w + 7) / 8 * h)) throw new IllegalArgumentException("parte invalida: " + nome);
      marca = 31 * Arrays.hashCode(dados) + Arrays.hashCode(new int[] {x, y, w, h, this.passadas, linha ? 1 : 0});
    }

    /** O que falta quando uma fracao da parte ja esta no metal. Repete uma linha: melhor encostar do que deixar vao. */
    Trabalho resto(double feito) {
      int n = linha ? dados.length / 4 : h, k = Math.min(n - 1, (int) Math.floor(n * feito + 1e-6) - (linha ? 6 : 1));
      if (k <= 0) return this;
      byte[] d = Arrays.copyOfRange(dados, linha ? 4 * k : (w + 7) / 8 * k, dados.length);
      Trabalho r = linha ? new Trabalho(nome, x, y, w, h, potencia, velocidade, passadas, d, true) : new Trabalho(nome, x, y + k, w, h - k, potencia, velocidade, passadas, d);
      r.base = (double) k / n;
      return r;
    }

    /** o mesmo pedaco com outra forca: a que a pessoa ajustou no meio da gravacao */
    Trabalho com(int p, int v) {
      if (p == potencia && v == velocidade) return this;
      Trabalho r = new Trabalho(nome, x, y, w, h, p, v, passadas, dados, linha);
      r.base = base;
      return r;
    }

    /** da fracao deste pedaco para a fracao da parte inteira */
    double total(double visto) {
      return Math.min(1, base + (1 - base) * visto);
    }
  }

  static int limite(int v, int a, int b) {
    return Math.max(a, Math.min(b, v));
  }

  /** O que a maquina conta de si, varias vezes por segundo. */
  static final class Estado {
    int versao, programa, largura, altura, x, y, progresso, demora, potencia, espera, serie, sinais, fase, precisao, modelo, tipo;
    double pontosPorMm;
    boolean infra; // o segundo laser, nas maquinas que tem dois

    int velocidade() {
      return 100 - demora;
    }

    /** luz fraca acesa: o retangulo parado (64) ou andando no desenho (32) */
    boolean luz() {
      return (sinais & 96) != 0;
    }

    boolean rolete() {
      return (sinais & 128) != 0;
    }

    boolean gravando() {
      return (sinais & 16) != 0;
    }

    boolean pausada() {
      return (sinais & 2) != 0;
    }

    static Estado le(byte[] b, int o, int n) {
      Estado e = new Estado();
      e.versao = b[o + 4] & 255;
      e.programa = par(b, o + 5);
      e.largura = par(b, o + 7);
      e.altura = par(b, o + 9);
      e.x = par(b, o + 11);
      e.y = par(b, o + 13);
      e.progresso = b[o + 15] & 255;
      e.demora = b[o + 16] & 255;
      e.potencia = b[o + 17] & 255;
      e.espera = b[o + 18] & 255;
      e.serie = par(b, o + 19);
      e.sinais = b[o + 21] & 255;
      e.fase = b[o + 22] & 7;
      e.precisao = b[o + 22] >> 3 & 3;
      e.infra = (b[o + 22] & 64) != 0;
      e.modelo = b[o + 23] & 255;
      int r = b[o + 24] & 255;
      if ((b[o + 1] & 255) == 2 && n > 28) r |= (b[o + 26] & 255) << 8;
      e.pontosPorMm = r / 10.0;
      e.tipo = b[o + 25] & 255;
      return e;
    }

    private static int par(byte[] b, int i) {
      return (b[i] & 255) << 8 | b[i + 1] & 255;
    }

    /** resumo para o relatorio, sem o que muda o tempo todo */
    String resumo() {
      return "fase " + fase + " serie " + serie + " sinais " + Integer.toBinaryString(sinais) + " pot " + potencia + " vel " + velocidade() + " prog " + progresso;
    }
  }

  /** Junta os pedacos que chegam pelo Bluetooth e separa os quadros inteiros. */
  static final class Leitor {
    private byte[] b = new byte[512];
    private int n, ruins;

    interface Quando {
      void chegou(Estado e, byte[] bruto);
    }

    void junta(byte[] d, int len, Quando q) {
      if (n + len > b.length) {
        if (len > b.length) b = new byte[len * 2];
        n = Math.min(n, b.length - len);
      }
      System.arraycopy(d, 0, b, n, len);
      n += len;
      int i = 0;
      while (n - i >= 4) {
        int c = b[i] & 255, tipo = b[i + 1] & 255, tam = (b[i + 2] & 255) << 8 | b[i + 3] & 255;
        if (c != 0xBA && c != 0xAB || tipo != 1 && tipo != 2) {
          i++;
          continue;
        }
        if (tam < 28 || tam > 64) tam = tipo == 1 ? 28 : 29;
        if (n - i < tam) break;
        boolean certo = soma(b, i, tam - 2) == ((b[i + tam - 2] & 255) << 8 | b[i + tam - 1] & 255);
        if (!certo && ++ruins < 6) {
          i++;
          continue;
        }
        if (certo) ruins = 0;
        q.chegou(Estado.le(b, i, tam), Arrays.copyOfRange(b, i, i + tam));
        i += tam;
      }
      System.arraycopy(b, i, b, 0, n - i);
      n -= i;
    }
  }
}
