package com.zirtuno.laser;

import com.zirtuno.laser.Protocolo.Trabalho;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class TestaMotor {
  static final double R = 25;
  static final java.util.concurrent.atomic.AtomicInteger ruins = new java.util.concurrent.atomic.AtomicInteger();
  static final java.util.concurrent.ExecutorService LADO = java.util.concurrent.Executors.newFixedThreadPool(4);
  static final List<java.util.concurrent.Future<?>> CASOS = new ArrayList<>();

  static final class Ouve implements Motor.Ouvinte {
    final CountDownLatch fim = new CountDownLatch(1);
    final List<String> fases = new ArrayList<>();
    final List<Long> tempos = new ArrayList<>();
    volatile Boolean inteiro;
    volatile String porque;
    volatile Motor.Andamento ultimo;
    volatile int progressoMax;

    public void andou(Motor.Andamento a) {
      ultimo = a;
      String s = a.parte + ":" + a.fase;
      synchronized (fases) {
        if (fases.isEmpty() || !fases.get(fases.size() - 1).equals(s)) fases.add(s);
      }
      progressoMax = Math.max(progressoMax, a.progresso);
    }

    final List<Boolean> limpas = new ArrayList<>();
    volatile Motor.Ponto ponto;

    public void parteFeita(int i, Trabalho t, long ms, boolean limpa) {
      tempos.add(ms);
      limpas.add(limpa);
    }

    public void posicao(Motor.Ponto p) {
      ponto = p;
    }

    volatile Motor.Ponto tarde;

    public void parouTarde(Motor.Ponto p) {
      ponto = tarde = p;
    }

    public void acabou(boolean i, String p) {
      porque = p;
      inteiro = i;
      fim.countDown();
    }

    public void estado(Protocolo.Estado e) {}

    final java.util.Queue<String> ajustes = new java.util.concurrent.ConcurrentLinkedQueue<>();

    public void ajeitou(String n, boolean ok) {
      ajustes.add(n + (ok ? "+" : "-"));
    }
  }

  static Trabalho parte(String n, int x, int y, int w, int h, int pot, int vel, int pas, long s) {
    byte[] d = new byte[(w + 7) / 8 * h];
    new Random(s).nextBytes(d);
    return new Trabalho(n, x, y, w, h, pot, vel, pas, d);
  }

  /** um quadrado percorrido, como o programa oficial manda: ponto vizinho a ponto vizinho */
  static Trabalho linha(String n, int x, int y, int l, int pas) {
    java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
    for (int i = 0; i < 4 * l; i++) {
      int s = i / l, k = i % l, a = s == 0 ? k : s == 1 ? l : s == 2 ? l - k : 0, b = s == 0 ? 0 : s == 1 ? k : s == 2 ? l : l - k;
      for (int v : new int[] {a, b}) {
        o.write(v >> 8);
        o.write(v);
      }
    }
    return new Trabalho(n, x, y, l + 1, l + 1, 100, 60, pas, o.toByteArray(), true);
  }

  static void ok(String n, boolean v) {
    System.out.println((v ? "ok    " : "FALHA ") + n);
    if (!v) ruins.incrementAndGet();
  }

  static boolean confere(MaquinaFalsa m, List<Trabalho> f) {
    if (m.gravados.size() != f.size()) return false;
    for (int i = 0; i < f.size(); i++) {
      Trabalho t = f.get(i);
      byte[] g = m.gravados.get(i), c = Protocolo.cabeca(t, m.infra);
      if (!Arrays.equals(Arrays.copyOf(g, c.length), c) || !Arrays.equals(Arrays.copyOfRange(g, c.length, g.length), t.dados)) return false;
    }
    return true;
  }

  interface Mexe {
    void em(MaquinaFalsa m, Motor motor, Ouve o) throws Exception;
  }

  static void caso(String nome, List<Trabalho> f, Mexe antes, Mexe durante, Mexe depois) {
    CASOS.add(LADO.submit(() -> {
      um(nome, f, antes, durante, depois);
      return null;
    }));
  }

  static void um(String nome, List<Trabalho> f, Mexe antes, Mexe durante, Mexe depois) throws Exception {
    Ouve o = new Ouve();
    Motor motor = new Motor(o, R);
    MaquinaFalsa m = new MaquinaFalsa(R, nome.hashCode());
    if (antes != null) antes.em(m, motor, o);
    m.liga(motor);
    motor.grava(f);
    if (durante != null) durante.em(m, motor, o);
    boolean chegou = o.fim.await(12, TimeUnit.SECONDS);
    if (!chegou) {
      ok(nome + ": terminou no tempo", false);
      System.out.println(motor.relatorio());
    } else {
      int r0 = ruins.get();
      depois.em(m, motor, o);
      if (ruins.get() != r0) System.out.println("   " + o.inteiro + " " + o.porque + " " + o.fases + "\n" + motor.relatorio());
    }
    motor.encerra();
  }

  /** o metal: todo ponto queimado, nada fora do desenho; devolve quantas linhas foram queimadas duas vezes, ou -1 */
  static int metal(MaquinaFalsa m, List<Trabalho> f) {
    short[] q = m.metal.clone();
    java.util.Set<Integer> duas = new java.util.HashSet<>();
    int faltam = 0;
    for (Trabalho t : f) {
      int l = (t.w + 7) / 8;
      java.util.Map<Integer, Integer> quer = new java.util.HashMap<>();
      if (t.linha) for (int i = 0; i < t.dados.length; i += 4) quer.merge((t.y + MaquinaFalsa.par(t.dados, i + 2)) * 1600 + t.x + MaquinaFalsa.par(t.dados, i), 1, Integer::sum);
      else for (int j = 0; j < t.h; j++) for (int i = 0; i < t.w; i++) if ((t.dados[j * l + (i >> 3)] & 128 >> (i & 7)) != 0) quer.put((t.y + j) * 1600 + t.x + i, 1);
      for (java.util.Map.Entry<Integer, Integer> e : quer.entrySet()) {
        int n = q[e.getKey()];
        if (n < e.getValue()) faltam++;
        if (n > e.getValue()) duas.add(e.getKey() / 1600);
        q[e.getKey()] = 0;
      }
    }
    int fora = 0;
    for (short v : q) if (v != 0) fora++;
    if (faltam + fora > 0) System.out.println("   faltam " + faltam + ", fora " + fora);
    return faltam + fora > 0 ? -1 : duas.size();
  }

  static void espera(java.util.function.BooleanSupplier b, String que) throws Exception {
    for (int i = 0; i < 9000; i++) {
      if (b.getAsBoolean()) return;
      Thread.sleep(1);
    }
    throw new AssertionError("nao chegou: " + que);
  }

  /** segue de um ponto guardado, com outro motor: como se o aplicativo tivesse sido fechado e aberto */
  static Ouve segue(MaquinaFalsa m, List<Trabalho> f, Motor.Ponto p, boolean sozinho, long idade, List<Motor> abertos) {
    m.cair.run(); // o motor de antes larga a maquina: dois ao mesmo tempo se atrapalham
    for (Motor x : abertos) x.caiu("outro motor");
    Ouve o = new Ouve();
    Motor n = new Motor(o, R);
    abertos.add(n);
    Motor.Ponto q = new Motor.Ponto(p.parte, p.base, p.feito, p.gravando, p.potencia, p.velocidade);
    q.sozinho = sozinho;
    q.idade = idade;
    m.liga(n);
    n.grava(f, 0, q);
    return o;
  }

  static void quedas() {
    List<Trabalho> g = Arrays.asList(parte("Site", 300, 280, 340, 34, 100, 40, 1, 21), parte("Bóra", 400, 420, 700, 240, 100, 40, 1, 22), parte("Marca", 700, 900, 420, 60, 100, 45, 1, 23));
    // o fim de cada parte, do jeito que a maquina quiser contar
    for (String fim : new String[] {"cem", "ultima", "zero", "nada"})
      caso("fim " + fim, g, (m, mo, o) -> { m.aoAcabar = fim; m.msPorLinha = 45; }, null, (m, mo, o) -> ok("fim mostrado como \"" + fim + "\": tres partes, sem alarme falso; " + m.gravas + " ordens, " + m.perguntas + " perguntas", o.inteiro && metal(m, g) == 0 && m.gravas == 3 && m.perguntas == 0));
    List<Trabalho> mini = Arrays.asList(parte("Ponto", 300, 280, 20, 14, 100, 40, 1, 31), parte("Arroba", 400, 280, 30, 20, 100, 40, 1, 32), parte("Risco", 500, 280, 200, 4, 100, 40, 1, 33));
    for (String fim : new String[] {"ultima", "zero"})
      caso("minusculas " + fim, mini, (m, mo, o) -> { m.aoAcabar = fim; m.msPorLinha = 60; }, null, (m, mo, o) -> ok("partes minusculas, fim \"" + fim + "\"", o.inteiro && metal(m, mini) == 0 && m.gravas == 3));
    caso("pisca", g, (m, mo, o) -> { m.pisca = 30; m.msPorLinha = 45; m.aoAcabar = "ultima"; }, null, (m, mo, o) -> ok("aviso solto de parada nao encerra nada", o.inteiro && metal(m, g) == 0 && m.gravas == 3));
    caso("demora", g, (m, mo, o) -> { m.demoraParaComecar = 6000; m.msPorLinha = 30; }, null, (m, mo, o) -> ok("demora 6 s para comecar: uma ordem so por parte", o.inteiro && metal(m, g) == 0 && m.gravas == 3));
    caso("conta velha", g, (m, mo, o) -> { m.guardaConta = true; m.msPorLinha = 45; m.demoraParaComecar = 800; }, null, (m, mo, o) -> ok("conta do desenho anterior nao engana", o.inteiro && metal(m, g) == 0));
    // quedas com a maquina reagindo de cada jeito possivel
    for (String jeito : new String[] {"segue", "pausa", "para", "zera"})
      caso("queda " + jeito, g, (m, mo, o) -> { m.aoCair = jeito; m.msPorLinha = 45; m.aoAcabar = "ultima"; }, (m, mo, o) -> {
        for (int v : new int[] {20, 55, 80}) {
          espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= v, "queda " + v);
          m.derruba();
          Thread.sleep(60);
          m.liga(mo);
        }
      }, (m, mo, o) -> {
        int d = metal(m, g);
        ok("tres quedas, maquina que \"" + jeito + "\": inteiro, " + d + " linhas de emenda; medida " + o.limpas, o.inteiro && d >= 0 && d <= (jeito.equals("segue") || jeito.equals("pausa") ? 0 : 16) && o.limpas.equals(Arrays.asList(true, false, true)));
      });
    caso("queda na ordem", g, (m, mo, o) -> { m.aoCair = "para"; m.msPorLinha = 45; m.demoraParaComecar = 1500; m.guardaConta = true; }, (m, mo, o) -> {
      espera(() -> m.gravas == 2, "segunda ordem");
      m.derruba();
      Thread.sleep(40);
      m.liga(mo);
    }, (m, mo, o) -> ok("queda logo depois da ordem de gravar", o.inteiro && metal(m, g) == 0));
    caso("terminou longe", g, (m, mo, o) -> { m.msPorLinha = 45; m.aoAcabar = "zero"; }, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 40, "40");
      m.derruba();
      espera(() -> m.gravados.size() == 2, "terminar sozinha");
      Thread.sleep(40);
      m.liga(mo);
    }, (m, mo, o) -> ok("celular longe, a maquina termina a parte sozinha: segue para a proxima sem repetir", o.inteiro && metal(m, g) == 0 && m.gravas == 3));
    // cai no envio e so volta seis minutos depois: o laser nao pode ligar sozinho
    List<Trabalho> grande = Arrays.asList(parte("Fundo", 200, 300, 1000, 400, 100, 40, 1, 61));
    caso("envio tarde", grande, (m, mo, o) -> m.caiNoBloco = 2, (m, mo, o) -> {
      ate(o, "reconectando", 0);
      Thread.sleep((long) (6 * 60000 / R));
      m.liga(mo);
    }, (m, mo, o) -> ok("queda no envio e volta 6 min depois: guarda, avisa e nao liga o laser: " + o.porque, !o.inteiro && o.porque.contains("muito tempo") && m.gravas == 0 && (m.sinais & 16) == 0));
    caso("parar sem conexao", g, (m, mo, o) -> m.msPorLinha = 45, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      m.derruba();
      espera(() -> o.ultimo.fase.equals("reconectando"), "reconectando");
      mo.para();
    }, (m, mo, o) -> ok("parar sem conexao: diz que ela pode ter seguido, e guarda para conferir depois", !o.inteiro && o.porque.contains("desligue a chave") && o.ponto.gravando && o.ponto.parte == 1));
    caso("pausada e queda", g, (m, mo, o) -> m.msPorLinha = 45, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      mo.pausa();
      espera(() -> o.ultimo.fase.equals("pausada"), "pausada");
      m.derruba();
      espera(() -> o.ultimo.fase.equals("reconectando"), "reconectando");
      m.liga(mo);
      espera(() -> o.ultimo.fase.equals("pausada"), "pausada de novo");
      Thread.sleep(200);
      ok("pausa da pessoa continua pausa depois de uma queda", (m.sinais & 2) != 0);
      mo.continua();
    }, (m, mo, o) -> ok("  e segue quando ela manda", o.inteiro && metal(m, g) == 0));
    // o que a revisao achou: parar e pausar valem mesmo quando a maquina nao ouve
    CASOS.add(LADO.submit(() -> {
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 71);
      m.msPorLinha = 200;
      m.liga(mo);
      mo.grava(g);
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      m.surda = true; // o Bluetooth ainda nao percebeu
      mo.para();
      o.fim.await(9, TimeUnit.SECONDS);
      ok("parar numa ligacao morta: avisa que ela pode ter seguido e desfaz a ligacao", !o.inteiro && o.porque.contains("desligue a chave") && !m.ligada && (m.sinais & 16) != 0 && o.ponto.gravando && mo.precisa());
      m.surda = false;
      m.liga(mo);
      espera(() -> o.tarde != null, "parar tarde");
      ok("  e para assim que ela volta a responder, guardando " + Math.round(100 * o.tarde.feito) + "%", (m.sinais & 16) == 0 && !mo.precisa() && !o.tarde.gravando && o.tarde.feito > .2);
      List<Motor> abertos = new ArrayList<>();
      Ouve p = segue(m, g, o.tarde, true, 0, abertos);
      espera(() -> p.ultimo != null && p.ultimo.parte == 1 && p.ultimo.fase.equals("gravando"), "de novo");
      m.msPorLinha = 200;
      p.fim.await(12, TimeUnit.SECONDS);
      int d = metal(m, g);
      ok("  continuar depois disso: " + d + " linhas de emenda", p.inteiro && d >= 0 && d <= 4);
      for (Motor x : abertos) x.encerra();
      mo.encerra();
      return null;
    }));
    for (String jeito : new String[] {"para", "pausa", "segue"})
      CASOS.add(LADO.submit(() -> {
        // pediu pausa, a conexao cai antes ou depois de ela ouvir: o laser so volta quando a pessoa mandar
        Ouve o = new Ouve();
        Motor mo = new Motor(o, R);
        MaquinaFalsa m = new MaquinaFalsa(R, 72);
        m.msPorLinha = 100;
        m.aoCair = jeito;
        m.liga(mo);
        mo.grava(g);
        espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
        m.surda = true;
        mo.pausa();
        Thread.sleep(30);
        m.surda = false;
        m.derruba();
        espera(() -> o.ultimo.fase.equals("reconectando"), "reconectando");
        m.liga(mo);
        espera(() -> o.ultimo.fase.equals("pausada"), "pausada");
        Thread.sleep(500); // doze segundos no relogio do teste
        int g0 = m.gravas;
        boolean quieta = ((m.sinais & 16) == 0 || (m.sinais & 2) != 0) && o.ultimo.fase.equals("pausada") && o.fim.getCount() == 1;
        mo.continua();
        o.fim.await(12, TimeUnit.SECONDS);
        int d = metal(m, g);
        ok("pausa e queda, maquina que \"" + jeito + "\": espera a pessoa; depois termina com " + d + " linhas de emenda", quieta && g0 == 2 && o.inteiro && d >= 0 && d <= 6);
        mo.encerra();
        return null;
      }));
    CASOS.add(LADO.submit(() -> {
      // desligaram a chave no descanso, ou no envio, e ligaram de novo: nada de laser sem mandar
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 73);
      m.aoCair = "reinicia";
      m.liga(mo);
      mo.grava(g, 20000);
      ate(o, "descansando", 0);
      m.derruba();
      m.reinicia();
      Thread.sleep(60);
      m.liga(mo);
      o.fim.await(9, TimeUnit.SECONDS);
      ok("chave desligada no descanso: avisa e guarda a parte seguinte", !o.inteiro && o.porque.contains("desligou e ligou") && m.gravas == 1 && o.ponto.parte == 1 && o.ponto.feito == 0);
      mo.encerra();
      Ouve e = new Ouve();
      Motor me = new Motor(e, R);
      MaquinaFalsa n = new MaquinaFalsa(R, 74);
      n.aoCair = "reinicia";
      n.caiNoBloco = 9;
      n.liga(me);
      me.grava(Arrays.asList(parte("Fundo", 200, 300, 1000, 400, 100, 40, 1, 61)));
      ate(e, "reconectando", 0);
      n.reinicia();
      Thread.sleep(60);
      n.liga(me);
      e.fim.await(9, TimeUnit.SECONDS);
      ok("chave desligada no envio: avisa e nao liga o laser", !e.inteiro && e.porque.contains("desligou e ligou") && n.gravas == 0);
      me.encerra();
      return null;
    }));
    CASOS.add(LADO.submit(() -> {
      // voltou, foi vista gravando e so entao parou sozinha: foi um esbarrao, nao a queda
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 75);
      m.msPorLinha = 100;
      m.liga(mo);
      mo.grava(g);
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      m.derruba();
      espera(() -> o.ultimo.fase.equals("reconectando"), "reconectando");
      m.liga(mo);
      espera(() -> o.ultimo.fase.equals("gravando"), "gravando");
      m.tropecaEm = 40;
      o.fim.await(9, TimeUnit.SECONDS);
      ok("esbarrao logo depois de uma queda: nao religa, avisa: " + Math.round(100 * o.ponto.feito) + "%", !o.inteiro && o.porque.contains("sozinha") && m.gravas == 2);
      mo.encerra();
      return null;
    }));
    CASOS.add(LADO.submit(() -> {
      // o aplicativo fechado, e o da fabrica usou a maquina no meio
      MaquinaFalsa m = new MaquinaFalsa(R, 76);
      List<Motor> abertos = new ArrayList<>();
      m.fase = 2;
      m.serie = 40;
      m.prog = 100;
      Motor.Ponto p = new Motor.Ponto(2, 0, .2, true, 100, 45);
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      abertos.add(mo);
      p.serie = 1;
      p.sozinho = false;
      p.idade = 500000;
      m.liga(mo);
      mo.grava(g, 0, p);
      o.fim.await(9, TimeUnit.SECONDS);
      ok("cem por cento de outro desenho nao vale: guarda os 20%", !o.inteiro && o.ponto.parte == 2 && Math.abs(o.ponto.feito - .2) < .001);
      for (int i = 0; i < 5; i++) {
        espera(() -> !abertos.get(abertos.size() - 1).ocupado(), "livre");
        Motor.Ponto q = o.ponto;
        m.falhaEnvio = 99;
        Ouve z = segue(m, g, q, true, 0, abertos);
        z.fim.await(9, TimeUnit.SECONDS);
        o.ponto = z.ponto;
      }
      ok("  tentativas que falham nao mexem no ponto: " + o.ponto.feito, Math.abs(o.ponto.feito - .2) < .001);
      for (Motor x : abertos) x.encerra();
      return null;
    }));
    CASOS.add(LADO.submit(() -> {
      // vinte segundos sem noticia, e a maquina para e zera a conta: nao da para saber onde parou
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 77);
      m.msPorLinha = 400;
      m.aoCair = "zera";
      m.liga(mo);
      mo.grava(g);
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      m.surda = true;
      Thread.sleep((long) (20000 / R));
      m.surda = false;
      m.derruba();
      Thread.sleep(40);
      m.liga(mo);
      o.fim.await(9, TimeUnit.SECONDS);
      ok("parou num ponto que ninguem viu: pergunta em vez de queimar de novo", !o.inteiro && o.porque.contains("não deu para ver") && m.gravas == 2);
      mo.encerra();
      return null;
    }));
    caso("forca e queda", g, (m, mo, o) -> { m.aoCair = "para"; m.msPorLinha = 45; }, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 20, "20");
      mo.ajusta(80, 25);
      espera(() -> o.ultimo.progresso >= 40, "40");
      m.derruba();
      Thread.sleep(40);
      m.liga(mo);
    }, (m, mo, o) -> {
      byte[] c = m.gravados.get(1);
      ok("o resto sai com a forca que a pessoa ajustou no meio; a proxima parte, com a dela", o.inteiro && metal(m, g) >= 0 && c[17] == 80 && c[18] == 75 && m.gravados.get(2)[17] == 100);
    });
    caso("ligacao morta", g, (m, mo, o) -> { m.msPorLinha = 45; }, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 10, "10");
      m.muda = true;
      espera(() -> !m.ligada, "perceber que morreu");
      m.muda = false;
      mo.caiu("fechou");
      Thread.sleep(40);
      m.liga(mo);
    }, (m, mo, o) -> ok("ligacao que finge estar viva: refaz e segue", o.inteiro && metal(m, g) == 0));
    caso("envio falha", g, (m, mo, o) -> { m.falhaEnvio = 1; }, null, (m, mo, o) -> ok("um envio que trava e refeito sozinho", o.inteiro && metal(m, g) == 0));
    CASOS.add(LADO.submit(() -> {
      // a maquina desliga no meio: guarda o ponto, avisa e so continua quando a pessoa mandar
      List<Motor> abertos = new ArrayList<>();
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 41);
      m.msPorLinha = 45;
      m.aoCair = "reinicia";
      m.liga(mo);
      mo.grava(g);
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 45, "45");
      m.derruba();
      Thread.sleep(80);
      m.liga(mo);
      o.fim.await(9, TimeUnit.SECONDS);
      ok("faltou energia na maquina: diz isso e nao liga o laser sozinha; guardou " + Math.round(100 * o.ponto.feito) + "%", !o.inteiro && o.porque.contains("fonte") && (m.sinais & 16) == 0 && o.ponto.parte == 1 && o.ponto.feito > .44 && o.ponto.feito < .6 && !o.ponto.gravando);
      espera(() -> !mo.ocupado(), "livre");
      Motor.Ponto p = o.ponto;
      Ouve o2 = segue(m, g, p, true, 0, abertos);
      o2.fim.await(9, TimeUnit.SECONDS);
      int d = metal(m, g);
      ok("  continua da mesma linha: " + d + " linhas de emenda", o2.inteiro && d >= 0 && d <= 6);
      // esbarrao: para sozinha com a conexao viva
      Ouve e = new Ouve();
      Motor me = new Motor(e, R);
      MaquinaFalsa n = new MaquinaFalsa(R, 42);
      n.msPorLinha = 45;
      n.tropecaEm = -1;
      n.liga(me);
      me.grava(g);
      espera(() -> e.ultimo != null && e.ultimo.parte == 1 && e.ultimo.fase.equals("gravando") && e.ultimo.progresso >= 30, "30");
      n.tropecaEm = 50;
      e.fim.await(9, TimeUnit.SECONDS);
      ok("para sozinha com a conexao viva: avisa e guarda " + Math.round(100 * e.ponto.feito) + "%", !e.inteiro && e.porque.contains("sozinha") && Math.abs(e.ponto.feito - .5) < .03);
      espera(() -> !me.ocupado(), "livre");
      Ouve e2 = segue(n, g, e.ponto, true, 0, abertos);
      e2.fim.await(9, TimeUnit.SECONDS);
      d = metal(n, g);
      ok("  e continua dali: " + d + " linhas de emenda", e2.inteiro && d >= 0 && d <= 6);
      for (Motor x : abertos) x.encerra();
      me.encerra();
      mo.encerra();
      return null;
    }));
    CASOS.add(LADO.submit(() -> {
      // o aplicativo morre com a maquina gravando
      List<Motor> abertos = new ArrayList<>();
      Ouve o = new Ouve();
      Motor mo = new Motor(o, R);
      MaquinaFalsa m = new MaquinaFalsa(R, 51);
      m.msPorLinha = 60;
      m.aoAcabar = "ultima";
      m.liga(mo);
      mo.grava(g);
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 25, "25");
      Motor.Ponto p = o.ponto;
      m.derruba();
      mo.encerra();
      Thread.sleep(60);
      Ouve a = segue(m, g, p, false, 60000, abertos);
      a.fim.await(12, TimeUnit.SECONDS);
      ok("aplicativo fechado e aberto com ela gravando: acompanha e segue ate o fim", a.inteiro && metal(m, g) == 0 && m.gravas == 3);
      Ouve z = segue(m, g, new Motor.Ponto(2, 0, .5, true, 100, 45), false, 900000, abertos);
      z.fim.await(9, TimeUnit.SECONDS);
      ok("  a ultima parte terminou com o aplicativo fechado: conta como pronta", z.inteiro && m.gravas == 3);
      // o mesmo, mas ela ja terminou a parte quando o aplicativo volta
      Ouve b = new Ouve();
      Motor mb = new Motor(b, R);
      MaquinaFalsa n = new MaquinaFalsa(R, 52);
      n.msPorLinha = 30;
      n.aoAcabar = "ultima";
      n.liga(mb);
      mb.grava(g);
      espera(() -> b.ultimo != null && b.ultimo.parte == 1 && b.ultimo.fase.equals("gravando") && b.ultimo.progresso >= 25, "25");
      p = b.ponto;
      n.derruba();
      mb.encerra();
      espera(() -> n.gravados.size() == 2, "terminar sozinha");
      Ouve c = segue(n, g, p, false, 400000, abertos);
      c.fim.await(9, TimeUnit.SECONDS);
      Thread.sleep(80);
      ok("terminou a parte com o aplicativo fechado: nao liga o laser sozinho e guarda a proxima", !c.inteiro && c.ponto.parte == 2 && c.ponto.feito == 0 && n.gravas == 2);
      Ouve d = segue(n, g, c.ponto, true, 0, abertos);
      d.fim.await(9, TimeUnit.SECONDS);
      ok("  e a pessoa manda o resto", d.inteiro && metal(n, g) == 0 && n.gravas == 3);
      for (Motor x : abertos) x.encerra();
      return null;
    }));
    List<Trabalho> tr = Arrays.asList(linha("Contorno", 40, 220, 700, 1));
    caso("linha e queda", tr, (m, mo, o) -> { m.aoCair = "para"; m.msPorLinha = 90; }, (m, mo, o) -> {
      for (int v : new int[] {30, 70}) {
        espera(() -> o.ultimo != null && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= v, "linha " + v);
        m.derruba();
        Thread.sleep(40);
        m.liga(mo);
      }
    }, (m, mo, o) -> { int d = metal(m, tr); ok("linha continua com duas quedas: traco inteiro (" + d + " linhas com emenda)", o.inteiro && d >= 0); });
    caso("parar e continuar", g, (m, mo, o) -> { m.msPorLinha = 45; }, (m, mo, o) -> {
      espera(() -> o.ultimo != null && o.ultimo.parte == 1 && o.ultimo.fase.equals("gravando") && o.ultimo.progresso >= 35, "35");
      mo.pausa();
      ate(o, "pausada", 0);
      mo.para();
    }, (m, mo, o) -> {
      double f = o.ponto.feito;
      List<Motor> abertos = new ArrayList<>();
      espera(() -> !mo.ocupado(), "livre");
      Ouve p = segue(m, g, o.ponto, true, 0, abertos);
      p.fim.await(9, TimeUnit.SECONDS);
      int d = metal(m, g);
      ok("parar guarda o ponto (" + Math.round(100 * f) + "%) e continuar segue dele: " + d + " linhas de emenda", !o.inteiro && f > .34 && f < .5 && p.inteiro && d >= 0 && d <= 6);
      for (Motor x : abertos) x.encerra();
    });
  }

  static void ate(Ouve o, String fase, int prog) throws Exception {
    for (int i = 0; i < 6000; i++) {
      Motor.Andamento a = o.ultimo;
      if (a != null && a.fase.equals(fase) && a.progresso >= prog) return;
      Thread.sleep(1);
    }
    throw new AssertionError("nao chegou em " + fase);
  }

  public static void main(String[] x) throws Exception {
    List<Trabalho> frente = Arrays.asList(parte("Símbolo", 825, 400, 149, 168, 100, 40, 1, 1), parte("Nome", 340, 740, 1006, 49, 100, 45, 2, 2), parte("Contatos", 220, 1090, 1360, 33, 90, 60, 1, 3));
    List<Trabalho> verso = Arrays.asList(parte("Verso", 412, 275, 976, 970, 100, 40, 1, 4));
    Mexe certo = (m, mo, o) -> ok("  tres partes, na ordem, iguais", o.inteiro && confere(m, frente) && o.tempos.size() == 3);
    caso("caminho normal", frente, null, null, (m, mo, o) -> {
      ok("caminho normal: tudo gravado, byte a byte", o.inteiro && confere(m, frente));
      ok("  forca de cada parte: " + m.forcas.size(), m.forcas.get(0)[1] == 40 && m.forcas.get(m.forcas.size() - 1)[0] == 90);
      ok("  mede o tempo: " + o.tempos, Math.abs(o.tempos.get(1) - 49 * 12 * 2) < 500);
    });
    caso("verso grande", verso, null, null, (m, mo, o) -> ok("verso: 30 blocos", o.inteiro && confere(m, verso) && Protocolo.blocos(verso.get(0).dados) == 30));
    caso("estado picotado", frente, (m, mo, o) -> m.picota = true, null, (m, mo, o) -> ok("estado chega em pedacos", o.inteiro && confere(m, frente)));
    caso("ruido", frente, (m, mo, o) -> { m.sujeira = .25; m.picota = true; }, null, (m, mo, o) -> ok("ruido na conexao", o.inteiro && confere(m, frente)));
    caso("perde blocos", verso, (m, mo, o) -> m.perdeBloco = .15, null, (m, mo, o) -> ok("blocos perdidos sao reenviados", o.inteiro && confere(m, verso)));
    caso("so responde se perguntam", frente, (m, mo, o) -> m.soFalaSePerguntam = true, null, (m, mo, o) -> ok("maquina que so fala quando perguntam", o.inteiro && confere(m, frente)));
    caso("volta ociosa no fim", frente, (m, mo, o) -> m.fimZera = true, null, (m, mo, o) -> ok("maquina que esquece o trabalho no fim", o.inteiro && confere(m, frente)));
    caso("luz acesa", frente, (m, mo, o) -> m.sinais = 64, null, (m, mo, o) -> ok("apaga a luz antes de gravar", o.inteiro && confere(m, frente)));
    caso("estado sujo", frente, (m, mo, o) -> { m.fase = 2; m.serie = 61; m.prog = 100; }, null, (m, mo, o) -> ok("sobras do trabalho anterior", o.inteiro && confere(m, frente)));
    caso("queda no envio", verso, (m, mo, o) -> m.caiNoBloco = 12, (m, mo, o) -> { ate(o, "reconectando", 0); Thread.sleep(40); m.sinais = 0; m.fase = 0; m.liga(mo); }, (m, mo, o) -> ok("cai no envio, volta e refaz", o.inteiro && confere(m, verso)));
    caso("queda gravando", frente, (m, mo, o) -> { m.caiNoProgresso = 40; m.msPorLinha = 40; }, (m, mo, o) -> { ate(o, "reconectando", 0); Thread.sleep(40); m.liga(mo); }, (m, mo, o) -> ok("cai gravando, volta e segue sem repetir", o.inteiro && confere(m, frente)));
    caso("pausa", frente, (m, mo, o) -> m.msPorLinha = 30, (m, mo, o) -> { ate(o, "gravando", 30); mo.pausa(); ate(o, "pausada", 0); Thread.sleep(200); mo.continua(); }, (m, mo, o) -> ok("pausa e continua; a pausa nao conta no tempo: " + o.tempos, o.inteiro && confere(m, frente) && Math.abs(o.tempos.get(0) - 168 * 30) < 900));
    caso("para", frente, (m, mo, o) -> m.msPorLinha = 30, (m, mo, o) -> { ate(o, "gravando", 20); mo.para(); }, (m, mo, o) -> ok("parar", !o.inteiro && o.porque.equals("parou") && (m.sinais & 16) == 0 && m.gravados.isEmpty()));
    caso("para pausada", frente, (m, mo, o) -> m.msPorLinha = 30, (m, mo, o) -> { ate(o, "gravando", 20); mo.pausa(); ate(o, "pausada", 0); mo.para(); }, (m, mo, o) -> ok("parar no meio da pausa", !o.inteiro && o.porque.equals("parou") && (m.sinais & 18) == 0));
    caso("ajuste ao vivo", frente, (m, mo, o) -> m.msPorLinha = 40, (m, mo, o) -> { ate(o, "gravando", 20); mo.ajusta(95, 30); }, (m, mo, o) -> { int[] f = m.forcas.get(1); ok("muda a forca no meio", o.inteiro && f[0] == 95 && f[1] == 30 && f[2] > 10); });
    caso("esbarrao", frente, (m, mo, o) -> { m.tropecaEm = 50; m.msPorLinha = 20; }, null, (m, mo, o) -> ok("maquina para sozinha: avisa", !o.inteiro && o.porque.contains("parou sozinha")));
    caso("nao comeca", frente, (m, mo, o) -> m.naoComeca = true, null, (m, mo, o) -> ok("maquina que nao comeca: avisa", !o.inteiro && o.porque.contains("não começou")));
    caso("calada", frente, (m, mo, o) -> m.muda = true, null, (m, mo, o) -> ok("maquina calada: avisa", !o.inteiro && o.porque.contains("não respondeu")));
    List<Trabalho> tracos = Arrays.asList(linha("Contorno", 40, 220, 1200, 1), frente.get(0), linha("Moldura", 300, 400, 500, 2));
    caso("linha continua", tracos, null, null, (m, mo, o) -> ok("linha continua e pontos na mesma fila, byte a byte", o.inteiro && confere(m, tracos)));
    caso("infra", frente, (m, mo, o) -> { m.sabe = 63; m.infra = true; }, null, (m, mo, o) -> ok("segundo laser ligado vai marcado na cabeca", o.inteiro && confere(m, frente) && (m.gravados.get(0)[37] & 128) != 0));
    {
      // descanso entre passadas iguais: a parte fica na memoria e nao e enviada de novo
      Ouve d = new Ouve();
      Motor md = new Motor(d, R);
      MaquinaFalsa f = new MaquinaFalsa(R, 11);
      f.liga(md);
      Trabalho p = frente.get(0);
      md.grava(Arrays.asList(p, p, p), 4000);
      long t0 = System.nanoTime();
      d.fim.await(12, TimeUnit.SECONDS);
      double ms = (System.nanoTime() - t0) / 1e6 * R;
      long cab = f.recebidos.stream().filter(q -> q[1] == Protocolo.CABECA).count();
      ok("descanso: tres voltas, um envio so, com duas esperas de 4 s (" + Math.round(ms) + " ms)", d.inteiro && f.gravados.size() == 3 && cab == 1 && ms > 8000 + 3 * 168 * 12 && d.fases.contains("0:descansando") && d.fases.contains("1:descansando"));
      md.encerra();
      Ouve e = new Ouve();
      Motor me = new Motor(e, R);
      MaquinaFalsa g = new MaquinaFalsa(R, 12);
      g.liga(me);
      me.grava(Arrays.asList(p, p), 600000);
      ate(e, "descansando", 0);
      me.para();
      ok("  parar no descanso", e.fim.await(4, TimeUnit.SECONDS) && !e.inteiro && e.porque.equals("parou"));
      me.encerra();
      Ouve h = new Ouve();
      Motor mh = new Motor(h, R);
      MaquinaFalsa i = new MaquinaFalsa(R, 13);
      i.liga(mh);
      mh.grava(Arrays.asList(p, p), 600000);
      ate(h, "descansando", 0);
      mh.continua();
      ok("  continuar pula o descanso", h.fim.await(6, TimeUnit.SECONDS) && h.inteiro && i.gravados.size() == 2);
      mh.encerra();
    }
    {
      // ajustes que ficam na maquina
      Ouve d = new Ouve();
      Motor md = new Motor(d, R);
      MaquinaFalsa f = new MaquinaFalsa(R, 14);
      f.sabe = 7 | 16;
      f.liga(md);
      Thread.sleep(60);
      md.maquina(35, 1);
      md.rolete(true);
      md.infra(true);
      for (int i = 0; i < 6000 && d.ajustes.size() < 3; i++) Thread.sleep(1);
      ok("ajustes: aceita o que sabe e recusa o resto " + d.ajustes, f.luz == 35 && f.precisao == 1 && (f.sinais & 128) != 0 && d.ajustes.toString().equals("[maquina+, rolete+, infra-]"));
      md.percorre(linha("x", 0, 0, 100, 1).dados);
      for (int i = 0; i < 500 && (f.sinais & 32) == 0; i++) Thread.sleep(1);
      boolean anda = (f.sinais & 32) != 0;
      md.luz(40, 220, 100, 100);
      for (int i = 0; i < 2000 && (f.sinais & 64) == 0; i++) Thread.sleep(1);
      ok("luz no desenho; trocar para o retangulo apaga a outra antes", anda && (f.sinais & 96) == 64);
      md.percorre(linha("x", 0, 0, 100, 1).dados);
      for (int i = 0; i < 2000 && (f.sinais & 32) == 0; i++) Thread.sleep(1);
      md.grava(frente);
      ok("  e gravar apaga as duas", d.fim.await(8, TimeUnit.SECONDS) && d.inteiro && confere(f, frente));
      f.fase = 2;
      f.serie = 9;
      for (int i = 0; i < 500 && md.ocupado(); i++) Thread.sleep(1);
      d.ajustes.clear();
      md.destrava();
      for (int i = 0; i < 3000 && d.ajustes.size() < 2; i++) Thread.sleep(1);
      ok("destravar volta ao comeco " + d.ajustes, f.fase == 0 && d.ajustes.toString().equals("[destrava+, destrava+]"));
      md.encerra();
    }
    // repetir usa o que ja esta na memoria
    Ouve o = new Ouve();
    Motor mo = new Motor(o, R);
    MaquinaFalsa m = new MaquinaFalsa(R, 7);
    m.liga(mo);
    List<Trabalho> um = Arrays.asList(frente.get(0));
    mo.grava(um);
    o.fim.await(8, TimeUnit.SECONDS);
    int antes = m.recebidos.size();
    for (int i = 0; i < 200 && mo.ocupado(); i++) Thread.sleep(2);
    mo.grava(um);
    for (int i = 0; i < 3000 && m.gravados.size() < 2; i++) Thread.sleep(1);
    long blocos = m.recebidos.subList(antes, m.recebidos.size()).stream().filter(q -> q[1] == Protocolo.DADOS || q[1] == Protocolo.CABECA).count();
    ok("repetir a mesma parte nao envia de novo", m.gravados.size() == 2 && blocos == 0);
    for (int i = 0; i < 200 && mo.ocupado(); i++) Thread.sleep(2);
    // luz
    mo.luz(40, 220, 1560, 1080);
    for (int i = 0; i < 500 && (m.sinais & 64) == 0; i++) Thread.sleep(1);
    byte[] l = m.recebidos.get(m.recebidos.size() - 1);
    boolean acesa = (m.sinais & 64) != 0;
    mo.apaga();
    for (int i = 0; i < 500 && (m.sinais & 64) != 0; i++) Thread.sleep(1);
    ok("luz acende no lugar certo e apaga", acesa && (m.sinais & 64) == 0 && MaquinaFalsa.par(l, 4) == 820 && MaquinaFalsa.par(l, 6) == 760);
    quedas();
    for (java.util.concurrent.Future<?> c : CASOS) c.get();
    System.out.println(ruins.get() == 0 ? "TUDO CERTO" : ruins + " FALHAS");
    System.exit(ruins.get() == 0 ? 0 : 1);
  }
}
