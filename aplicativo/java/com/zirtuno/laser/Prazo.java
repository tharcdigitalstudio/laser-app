package com.zirtuno.laser;

import java.util.Locale;

/**
 * Quanto falta do trabalho inteiro, em ms: o mesmo numero na tela e na notificacao. Parte da conta do aplicativo para
 * cada parte (envio e laser, e por onde o tempo dela se espalha), mede o ritmo desta maquina na parte que esta gravando
 * e corrige as que faltam. O que se mostra anda com o relogio, para quando a maquina para e nunca salta para cima. Java puro.
 */
final class Prazo {
  private final double[] envio, laser; // por parte, em ms, na conta do aplicativo; laser inclui a ida
  private final double[][] perfil; // fracao do tempo de linhas aos 0%, 5%, ... 100%; null: por igual
  private final double[] medido, tempoVisto; // o ritmo visto em cada parte (1: igual a conta) e por quanto tempo
  private final double ida;
  private final long descanso;
  private double antes = 1, ritmo = 1; // o da parte atual: antes de ela mostrar, o que veio das outras
  private int parte = -1;
  private long marcoMs = -1; // de onde o ritmo da parte atual e medido
  private double marco, visto = -1; // visto: o ultimo progresso; -1: ainda nenhum
  private double mostrado = -1;
  private long quando;
  private boolean andava;

  Prazo(double[] envio, double[] laser, double[][] perfil, double ida, long descanso) {
    this.envio = envio;
    this.laser = laser;
    this.perfil = perfil;
    this.ida = ida;
    this.descanso = descanso;
    medido = new double[laser.length];
    tempoVisto = new double[laser.length];
  }

  /** a pessoa mudou a velocidade da parte atual: a conta dela e outra, e o ritmo se mede de novo */
  synchronized void muda(double ms) {
    if (parte < 0) return;
    laser[parte] = Math.max(1, ms);
    medido[parte] = tempoVisto[parte] = 0;
    antes = ritmo;
    marcoMs = -1;
    visto = -1;
  }

  /** quanto a parte inteira leva de laser no ritmo visto, em ms; -1 se nao deu para ver */
  synchronized long visto(int i) {
    return i >= 0 && i < laser.length && tempoVisto[i] > 20000 ? Math.round(ida + medido[i] * linhas(i)) : -1;
  }

  /** agora: relogio da maquina, em ms */
  synchronized long resta(Motor.Andamento a, long agora) {
    boolean parado = a.fase.equals("reconectando") || a.fase.equals("parando") || a.fase.equals("pausada");
    if (a.fase.equals("reconectando")) { // o que ela gravou sozinha nao conta no relogio da parte
      marcoMs = -1;
      visto = -1;
    }
    long passou = mostrado >= 0 && andava ? Math.max(0, agora - quando) : 0; // o tempo parado nao conta
    quando = agora;
    andava = !parado;
    if (mostrado >= 0) mostrado = Math.max(0, mostrado - passou);
    if (parado && mostrado >= 0) return Math.round(mostrado);
    double conta = conta(a);
    if (mostrado < 0) mostrado = conta;
    else {
      // corrige aos poucos; para cima, so quando a diferenca e de verdade, e sem pulo
      double erro = conta - mostrado, parcela = 1 - Math.exp(-passou / 5000.0), folga = Math.min(20000, conta * 0.1);
      if (erro < 0) mostrado += erro * parcela;
      else if (erro > folga) mostrado += Math.min((erro - folga) * parcela, 4.0 * passou);
    }
    return Math.round(mostrado);
  }

  private double linhas(int i) {
    return Math.max(1, laser[i] - ida);
  }

  /**
   * O ritmo de uma parte que ainda nao mostrou o seu: o visto nas outras, na medida em que foi visto. Meio minuto numa
   * parte pequena nao muda muito a conta de uma parte de vinte minutos.
   */
  private double das(int j) {
    double t = 0, r = 0;
    for (int k = 0; k < laser.length; k++) {
      t += tempoVisto[k];
      r += tempoVisto[k] * medido[k];
    }
    return t <= 0 ? 1 : 1 + (Math.max(0.7, Math.min(1.4, r / t)) - 1) * Math.min(1, t / (0.3 * linhas(j)));
  }

  /** que fracao do tempo de linhas ja passou quando se chega a f das linhas */
  private double fracao(int i, double f) {
    double[] p = perfil == null ? null : perfil[i];
    f = Math.max(0, Math.min(1, f));
    if (p == null || p.length < 2) return f;
    double x = f * (p.length - 1);
    int k = Math.min(p.length - 2, (int) x);
    return p[k] + (x - k) * (p[k + 1] - p[k]);
  }

  /** a conta crua, com o que se sabe agora */
  private double conta(Motor.Andamento a) {
    int n = laser.length, i = Math.max(0, Math.min(n - 1, a.parte));
    if (i != parte) {
      parte = i;
      antes = ritmo = das(i);
      marcoMs = -1;
      visto = -1;
    }
    // o ritmo: o tempo entre duas vezes que ela mostrou andar, contra o que a conta dava para essas linhas
    if (a.fase.equals("gravando") && a.falta >= 0) {
      if (marcoMs < 0 || a.ms < marcoMs) {
        // o marco e o instante em que o numero muda, nunca o meio de um degrau
        if (visto >= 0 && a.feito > visto + 1e-9) {
          marcoMs = a.ms;
          marco = a.feito;
        }
        visto = a.feito;
      } else if (a.feito > visto + 1e-9) {
        visto = a.feito;
        double coberto = fracao(i, a.feito) - fracao(i, marco);
        long tempo = a.ms - marcoMs;
        if (coberto > 0.005 && tempo > 3000) {
          double certeza = Math.min(1, tempo / 20000.0), agora = Math.max(0.3, Math.min(4, tempo / (coberto * linhas(i))));
          ritmo = antes * (1 - certeza) + agora * certeza;
          medido[i] = agora;
          tempoVisto[i] = tempo;
        }
      }
    }
    boolean descansa = a.fase.equals("descansando");
    double desta;
    if (descansa) desta = a.ms;
    else {
      desta = linhas(i) * (1 - fracao(i, a.feito)) * ritmo;
      if (a.fase.equals("preparando")) desta += envio[i] + ida;
      else if (a.fase.equals("enviando")) desta += envio[i] * (1 - a.progresso / 100.0) + ida;
      else if (a.feito <= 0) desta += Math.max(0, ida - a.ms); // a cabeca ainda esta indo
    }
    double depois = 0;
    for (int j = i + 1; j < n; j++) depois += envio[j] + ida + linhas(j) * das(j);
    return desta + depois + descanso * (double) Math.max(0, n - 1 - i - (descansa ? 1 : 0));
  }

  /** como se fala na notificacao: igual ao que a tela fala na faixa */
  static String falta(long ms) {
    if (ms < 59500) return "falta menos de 1 min";
    long m = Math.round(ms / 60000.0), h = m / 60;
    m %= 60;
    String t = h == 0 ? m + " min" : m == 0 ? h + " h" : String.format(Locale.ROOT, "%d h %02d min", h, m);
    return (h == 0 && m == 1 || h == 1 && m == 0 ? "falta " : "faltam ") + t;
  }
}
