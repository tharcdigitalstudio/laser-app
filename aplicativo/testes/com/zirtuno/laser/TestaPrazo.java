package com.zirtuno.laser;

/** O tempo que falta, num trabalho de tres partes numa maquina 30% mais lenta que a conta, com pausa e queda no meio. */
public class TestaPrazo {
  static long agora, anterior = -1;
  static int casos, pontos;
  static double pior; // o maior erro depois de a maquina se mostrar, em relacao ao que faltava de verdade

  static final double[] ENVIO = {2000, 1980, 5900}, LASER = {59000, 52000, 982000};
  static final double IDA = 2000, LENTA = 1.3;
  static final long DESCANSO = 10000;

  static void certo(boolean c, String o) {
    if (!c) throw new AssertionError(o);
    casos++;
  }

  public static void main(String[] a) {
    Prazo p = new Prazo(ENVIO.clone(), LASER.clone(), null, IDA, DESCANSO);
    Motor.Andamento m = new Motor.Andamento();
    for (int i = 0; i < 3; i++) {
      m.parte = i;
      m.feito = 0;
      m.falta = -1;
      m.ms = 0;
      for (int k = 0; k <= 100; k += 25) passo(p, m, "enviando", k, (long) (ENVIO[i] / 4), true);
      double linhas = (LASER[i] - IDA) * LENTA, total = IDA + linhas;
      for (double ms = 500; ms < total; ms += 500) {
        m.ms = (long) ms;
        m.feito = Math.floor(100 * Math.max(0, ms - IDA) / linhas) / 100;
        m.falta = m.feito >= 0.02 ? (long) (total - ms) : -1;
        passo(p, m, "gravando", 0, 500, true);
        if (i == 2 && ms == 200000) {
          long antes = anterior;
          for (int k = 0; k < 120; k++) passo(p, m, "pausada", 0, 500, false); // um minuto em pausa
          certo(Math.abs(anterior - antes) < 1500, "pausada: estava em " + antes + " e foi para " + anterior);
          passo(p, m, "reconectando", 0, 500, false);
          passo(p, m, "gravando", 0, 600000, false); // dez minutos fora: nem pula para cima nem some
          certo(anterior > 0 && anterior <= antes, "depois da queda: " + anterior);
        }
        if (i > 0 && ms > 90000) { // passado um minuto e meio da parte, o ritmo dela ja e conhecido
          double falta = total - ms;
          for (int j = i + 1; j < 3; j++) falta += ENVIO[j] + IDA + (LASER[j] - IDA) * LENTA + DESCANSO;
          if (falta > 120000) pior = Math.max(pior, Math.abs(anterior - falta) / falta);
        }
      }
      certo(i < 1 || Math.abs(p.visto(i) - total) < 0.08 * total, "ritmo visto na parte " + i + ": " + p.visto(i) + " de " + total);
      if (i < 2) for (long r = DESCANSO; r > 0; r -= 500) {
        m.ms = r;
        passo(p, m, "descansando", 0, 500, true);
      }
    }
    certo(anterior < 20000, "no fim sobra " + anterior);
    certo(pior < 0.12, "erro depois de ver a maquina: " + pior);
    // uma parte com o desenho so no comeco e no fim: o meio em branco passa depressa e o tempo nao incha
    double[] furado = {0, .25, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .5, .75, 1};
    Prazo q = new Prazo(new double[] {2000}, new double[] {402000}, new double[][] {furado}, IDA, 0);
    Motor.Andamento n = new Motor.Andamento();
    anterior = -1;
    long visto = 0;
    for (double ms = 500; ms < 402000; ms += 500) {
      double f = (ms - IDA) / 400000, linhas = f < .5 ? f / 5 : f < .5 + 1e-3 ? .5 : .9 + (f - .5) / 5;
      n.ms = (long) ms;
      n.feito = Math.floor(100 * Math.max(0, linhas)) / 100;
      n.falta = n.feito >= 0.02 ? 1 : -1;
      long antes = anterior;
      passo(q, n, "gravando", 0, 500, true);
      if (antes >= 0 && anterior > antes) visto = Math.max(visto, anterior - antes);
    }
    certo(visto == 0, "com o meio em branco o tempo subiu " + visto);
    Object[][] f = {{0L, "falta menos de 1 min"}, {59500L, "falta 1 min"}, {720000L, "faltam 12 min"}, {3600000L, "falta 1 h"}, {3900000L, "faltam 1 h 05 min"}, {7200000L, "faltam 2 h"}};
    for (Object[] x : f) certo(Prazo.falta((Long) x[0]).equals(x[1]), Prazo.falta((Long) x[0]) + " != " + x[1]);
    System.out.println("prazo: " + casos + " verificacoes, " + pontos + " amostras, pior erro " + Math.round(100 * pior) + "%");
  }

  static void passo(Prazo p, Motor.Andamento m, String fase, int envio, long dt, boolean confere) {
    agora += dt;
    m.fase = fase;
    m.progresso = envio;
    long r = p.resta(m, agora);
    pontos++;
    if (confere && anterior >= 0) certo(r <= anterior + 4 * dt, "subiu de " + anterior + " para " + r + " na parte " + m.parte + " " + fase);
    certo(r >= 0, "negativo");
    anterior = r;
  }
}
