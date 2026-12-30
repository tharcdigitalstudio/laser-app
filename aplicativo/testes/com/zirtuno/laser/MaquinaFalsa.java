package com.zirtuno.laser;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Uma DJ6 de mentira: mesmos quadros, estados e demoras que os dois programas oficiais esperam. */
final class MaquinaFalsa implements Motor.Canal {
  final double ritmo;
  final Random sorte;
  java.util.function.BiConsumer<byte[], Integer> sai;
  Runnable cair = () -> {};
  final List<byte[]> recebidos = new ArrayList<>();
  final List<byte[]> gravados = new ArrayList<>(); // cabeca + desenho de cada parte que terminou
  final List<int[]> forcas = new ArrayList<>();
  double perdeBloco, sujeira;
  volatile boolean surda; // recebe e nao obedece, nem responde: a ligacao so parece viva
  boolean picota, muda, fimZera, naoComeca, soFalaSePerguntam;
  int caiNoBloco = -1, caiNoProgresso = -1, tropecaEm = -1;
  double msPorLinha = 12;
  /** o que ela faz quando a conexao cai: segue, pausa, para (guarda a conta), zera (para e esquece a conta) ou reinicia (como se faltasse energia) */
  String aoCair = "segue";
  /** o que ela mostra ao terminar: cem, ultima (a conta da ultima linha), zero ou nada (esquece tudo) */
  String aoAcabar = "cem";
  boolean guardaConta; // nao zera a conta ao receber outro desenho, so quando comeca a gravar a primeira linha
  double demoraParaComecar, pisca = -1; // pisca: em que % ela diz por um instante que parou
  int falhaEnvio; // quantas vezes finge que a memoria nao responde
  int perguntas, gravas; // pedidos de estado enquanto gravava; ordens de gravar
  final short[] metal = new short[1600 * 1520]; // quantas vezes cada ponto foi queimado
  private double piscaAte, vaiComecar = -1;
  private int queimadas; // linhas, ou pontos do traco, ja no metal
  volatile boolean ligada;

  int fase, serie, sinais, pot = 90, demora = 40, prog;
  int luz = 10, precisao, sabe = 7; // sabe: 1 forca da luz, 2 precisao, 4 percorrer, 16 rolete, 32 infra
  boolean infra;
  byte[] percurso;
  byte[] cabeca;
  byte[][] blocos;
  private double inicio, falta, apagaAte, ocupadaAte, ultimoAviso;
  private boolean pausada;
  private final long t0 = System.nanoTime();
  private final ByteArrayOutputStream sobra = new ByteArrayOutputStream();

  MaquinaFalsa(double ritmo, long semente) {
    this.ritmo = ritmo;
    sorte = new Random(semente);
    Thread t = new Thread(this::vive, "maquina");
    t.setDaemon(true);
    t.start();
  }

  void liga(Motor m) {
    synchronized (this) {
      sai = m::recebeu;
      cair = () -> m.caiu("teste");
      ligada = true;
    }
    m.ligou(this);
  }

  double agora() {
    return (System.nanoTime() - t0) / 1e6 * ritmo;
  }

  @Override
  public void fecha() {
    ligada = false;
  }

  @Override
  public void manda(byte[] q) throws IOException {
    if (!ligada) throw new IOException("sem conexao");
    if (surda) return;
    synchronized (this) {
      if (Protocolo.soma(q, 0, q.length - 2) != ((q[q.length - 2] & 255) << 8 | q[q.length - 1] & 255)) throw new AssertionError("soma errada");
      if ((q[0] & 255) != 0xAB || ((q[2] & 255) << 8 | q[3] & 255) != q.length) throw new AssertionError("quadro errado");
      recebidos.add(q);
      double t = agora();
      switch (q[1] & 255) {
        case Protocolo.ESTADO:
          if ((sinais & 16) != 0) perguntas++;
          if (!muda) avisa();
          break;
        case Protocolo.LUZ:
          if (q.length != 14) throw new AssertionError("luz");
          if ((sinais & 32) != 0) throw new AssertionError("luz com outra acesa");
          sinais |= 64;
          break;
        case Protocolo.PERCORRE:
          if ((sinais & 16) != 0 || (q.length - 6) % 4 != 0) throw new AssertionError("percorre");
          if ((sabe & 4) == 0) break;
          percurso = java.util.Arrays.copyOfRange(q, 4, q.length - 2);
          sinais |= 32;
          break;
        case Protocolo.APAGA:
          sinais &= ~(64 | 32);
          break;
        case Protocolo.MAQUINA:
          if ((sabe & 1) != 0) luz = q[4] & 255;
          if ((sabe & 2) != 0) precisao = q[5] & 255;
          break;
        case Protocolo.ROLETE:
          if ((sabe & 16) != 0) sinais |= 128;
          break;
        case Protocolo.SEM_ROLETE:
          sinais &= ~128;
          break;
        case Protocolo.INFRA:
          infra = (sabe & 32) != 0;
          break;
        case Protocolo.SEM_INFRA:
          infra = false;
          break;
        case Protocolo.FORCA:
          pot = q[4] & 255;
          demora = q[5] & 255;
          forcas.add(new int[] {pot, 100 - demora, prog});
          break;
        case Protocolo.PREPARA:
          if ((sinais & 16) == 0) fase = 0;
          break;
        case Protocolo.CABECA:
          if ((sinais & (16 | 64 | 32)) != 0) throw new AssertionError("cabeca com a maquina ocupada");
          if (fase != 0) break;
          cabeca = q;
          int setores = (q[4] & 255) << 8 | q[5] & 255, w = par(q, 11), h = par(q, 13);
          int linha = (q[33] & 255) << 24 | (q[34] & 255) << 16 | par(q, 35), onde = (q[27] & 255) << 24 | (q[28] & 255) << 16 | par(q, 29);
          if (onde != 34 + (w + 7) / 8 * h) throw new AssertionError("lugar da linha");
          if (linha > 0 && (w != 0 || h != 0 || par(q, 23) < 1 || par(q, 25) < 1)) throw new AssertionError("linha com pontos");
          if (setores != ((w + 7) / 8 * h + 4 * linha + 34) / 4094 + 1) throw new AssertionError("setores");
          blocos = new byte[((w + 7) / 8 * h + 4 * linha + 3999) / 4000][];
          fase = 1;
          if (falhaEnvio > 0) {
            falhaEnvio--;
            fase = 0;
            break;
          }
          serie = 0;
          if (!guardaConta) prog = 0;
          apagaAte = t + 60 + 45 * setores;
          break;
        case Protocolo.DADOS:
          if (fase != 2 || blocos == null) break;
          if (sorte.nextDouble() < perdeBloco) break;
          int n = (q[4] & 255) << 8 | q[5] & 255;
          if (n != serie) break;
          if (n == caiNoBloco) {
            caiNoBloco = -1;
            cai();
            return;
          }
          blocos[n] = java.util.Arrays.copyOfRange(q, 6, q.length - 2);
          fase = 3;
          ocupadaAte = t + 40;
          break;
        case Protocolo.GRAVA:
          gravas++;
          if (naoComeca || fase != 2 || blocos == null || serie != blocos.length || (sinais & 16) != 0 || vaiComecar >= 0) break;
          vaiComecar = t + demoraParaComecar;
          break;
        case Protocolo.PAUSA:
          if ((sinais & 16) != 0 && !pausada) {
            pausada = true;
            sinais |= 2;
            falta -= t - inicio;
          }
          break;
        case Protocolo.CONTINUA:
          if (pausada) {
            pausada = false;
            sinais &= ~2;
            inicio = t;
          }
          break;
        case Protocolo.PARA:
          if ((sinais & 16) != 0) queima(t);
          sinais &= ~(16 | 2);
          pausada = false;
          break;
        default:
          throw new AssertionError("comando " + q[1]);
      }
    }
  }

  /** varrido: tempo por linha; percorrido: tempo por ponto */
  private double total() {
    int linha = par(cabeca, 35);
    return Math.max(400, (linha > 0 ? linha * msPorLinha / 40 : par(cabeca, 13) * msPorLinha) * (cabeca[37] & 15));
  }

  static int par(byte[] b, int i) {
    return (b[i] & 255) << 8 | b[i + 1] & 255;
  }

  private void cai() {
    ligada = false;
    boolean gravava = (sinais & 16) != 0;
    if (gravava) queima(agora());
    if (aoCair.equals("pausa") && gravava && !pausada) {
      pausada = true;
      sinais |= 2;
      falta -= agora() - inicio;
    } else if (!aoCair.equals("segue") && !aoCair.equals("pausa") && gravava) {
      sinais &= ~(16 | 2);
      pausada = false;
      if (!aoCair.equals("para")) prog = 0;
      if (aoCair.equals("reinicia")) reinicia();
    }
    new Thread(cair).start();
  }

  void reinicia() {
    sinais = fase = serie = prog = 0;
    blocos = null;
    pausada = false;
    pot = 90;
    demora = 40;
  }

  /** derruba a conexao agora */
  void derruba() {
    synchronized (this) {
      cai();
    }
  }

  /** poe no metal as linhas que a cabeca ja percorreu */
  private void queima(double t) {
    int linha = par(cabeca, 35), w = par(cabeca, 11), h = par(cabeca, 13);
    double feito = pausada ? 1 - falta / total() : 1 - (falta - (t - inicio)) / total();
    int n = linha > 0 ? linha : h, ate = (int) Math.min(n, Math.floor(n * Math.max(0, feito) + 1e-6));
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    for (byte[] b : blocos) o.write(b, 0, b.length);
    byte[] d = o.toByteArray();
    if (linha > 0) {
      int x0 = par(cabeca, 7) - par(cabeca, 23) / 2, y0 = par(cabeca, 9) - par(cabeca, 25) / 2;
      for (int i = queimadas; i < ate; i++) metal[(y0 + par(d, 4 * i + 2)) * 1600 + x0 + par(d, 4 * i)]++;
    } else {
      int x0 = par(cabeca, 7) - w / 2, y0 = par(cabeca, 9) - h / 2, l = (w + 7) / 8;
      for (int j = queimadas; j < ate; j++) for (int i = 0; i < w; i++) if ((d[j * l + (i >> 3)] & 128 >> (i & 7)) != 0) metal[(y0 + j) * 1600 + x0 + i]++;
    }
    queimadas = Math.max(queimadas, ate);
  }

  private void vive() {
    while (true) {
      synchronized (this) {
        double t = agora();
        if (fase == 1 && t > apagaAte) fase = 2;
        if (fase == 3 && t > ocupadaAte) {
          fase = 2;
          serie++;
        }
        if (vaiComecar >= 0 && t >= vaiComecar) {
          vaiComecar = -1;
          sinais |= 16;
          inicio = t;
          falta = total();
          queimadas = 0;
        }
        if (piscaAte > 0 && t > piscaAte) {
          piscaAte = 0;
          sinais |= 16;
        }
        if (((sinais & 16) != 0 || piscaAte > 0) && !pausada) {
          double total = total();
          int n = par(cabeca, 35) > 0 ? par(cabeca, 35) : par(cabeca, 13);
          double feito = 1 - (falta - (t - inicio)) / total;
          prog = (int) Math.min(100, aoAcabar.equals("cem") ? 100 * feito : 100 * Math.floor(n * feito) / n);
          if (pisca >= 0 && prog >= pisca) {
            pisca = -1;
            piscaAte = t + 900;
            sinais &= ~16;
          }
          if (tropecaEm >= 0 && prog >= tropecaEm) {
            tropecaEm = -1;
            queima(t);
            sinais &= ~16;
          } else if (caiNoProgresso >= 0 && prog >= caiNoProgresso) {
            caiNoProgresso = -1;
            cai();
          } else if (t - inicio >= falta) {
            prog = aoAcabar.equals("cem") ? 100 : aoAcabar.equals("ultima") ? 100 * (n - 1) / n : 0;
            queima(t + 1e9);
            piscaAte = 0;
            sinais &= ~16;
            ByteArrayOutputStream d = new ByteArrayOutputStream();
            d.write(cabeca, 0, cabeca.length);
            for (byte[] b : blocos) d.write(b, 0, b.length);
            gravados.add(d.toByteArray());
            if (fimZera) fase = 0;
            if (aoAcabar.equals("nada")) fase = serie = 0;
          }
        }
        if (ligada && !muda && !surda && !soFalaSePerguntam && t - ultimoAviso > 95) {
          ultimoAviso = t;
          avisa();
        }
      }
      try {
        Thread.sleep(1);
      } catch (InterruptedException e) {
        return;
      }
    }
  }

  byte[] estado() {
    byte[] b = new byte[28];
    b[0] = (byte) 0xBA;
    b[1] = 1;
    b[3] = 28;
    b[4] = 37;
    b[6] = 12;
    b[8] = 80;
    b[10] = 76;
    b[15] = (byte) prog;
    b[16] = (byte) demora;
    b[17] = (byte) pot;
    b[18] = (byte) luz;
    b[19] = (byte) (serie >> 8);
    b[20] = (byte) serie;
    b[21] = (byte) sinais;
    b[22] = (byte) (fase | precisao << 3 | (infra ? 64 : 0));
    b[23] = (byte) sabe;
    b[24] = (byte) new int[] {200, 160, 100}[precisao];
    int s = Protocolo.soma(b, 0, 26);
    b[26] = (byte) (s >> 8);
    b[27] = (byte) s;
    return b;
  }

  private void avisa() {
    java.util.function.BiConsumer<byte[], Integer> m = sai;
    if (m == null || !ligada) return;
    byte[] e = estado();
    if (sorte.nextDouble() < sujeira) sobra.write(sorte.nextInt(256));
    if (sorte.nextDouble() < sujeira) e[7] ^= 5;
    sobra.write(e, 0, e.length);
    byte[] tudo = sobra.toByteArray();
    sobra.reset();
    int n = tudo.length;
    if (picota) {
      n = 1 + sorte.nextInt(tudo.length);
      sobra.write(tudo, n, tudo.length - n);
    }
    final byte[] vai = java.util.Arrays.copyOf(tudo, n);
    final int k = n;
    fila.execute(() -> m.accept(vai, k));
  }

  private final java.util.concurrent.ExecutorService fila =
      java.util.concurrent.Executors.newSingleThreadExecutor(
          r -> {
            Thread t = new Thread(r, "bluetooth");
            t.setDaemon(true);
            return t;
          });
}
