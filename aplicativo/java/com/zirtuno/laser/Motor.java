package com.zirtuno.laser;

import com.zirtuno.laser.Protocolo.Estado;
import com.zirtuno.laser.Protocolo.Trabalho;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.List;
import java.util.Locale;

/**
 * Conduz a maquina: liga e apaga a luz, envia cada parte do cartao, acompanha, pausa, para e continua sozinho
 * se a conexao cair e voltar. Uma linha de execucao so. Java puro, sem Android.
 */
final class Motor {
  interface Canal {
    void manda(byte[] b) throws IOException;

    void fecha();
  }

  interface Ouvinte {
    /** livre, luz, preparando, enviando, gravando, pausada, descansando, reconectando, parando */
    void andou(Andamento a);

    /** limpa: de uma vez so, sem queda nem retomada; serve para aprender a velocidade da maquina */
    void parteFeita(int i, Trabalho t, long ms, boolean limpa);

    void acabou(boolean inteiro, String porque);

    void estado(Estado e);

    /** ate onde ja esta no metal: e o que fica guardado no celular */
    void posicao(Ponto p);

    /** mandaram parar sem a maquina ouvir; agora ela voltou a responder e parou, neste ponto */
    void parouTarde(Ponto p);

    /** um ajuste da maquina foi aceito, ou nao */
    void ajeitou(String nome, boolean aceitou);
  }

  static final class Andamento {
    String fase = "livre", nome = "";
    int parte, de, progresso, potencia, velocidade; // progresso: do envio, enquanto envia; da parte, no resto do tempo
    long ms, falta = -1; // tempo de laser desta parte e o que falta dela; -1: ainda nao da para saber
    double feito; // da parte inteira, de 0 a 1
  }

  /** Um lugar exato dentro do trabalho: serve para guardar no celular e para partir dele. */
  static final class Ponto {
    final int parte, potencia, velocidade; // forca 0: a que a parte ja traz
    final double base, feito; // base: de onde partiu o pedaco que esta na memoria da maquina
    final boolean gravando; // a maquina recebeu a ordem de gravar este pedaco
    int serie = -1; // quantos blocos a maquina dizia ter enquanto gravava: diz se o desenho na memoria dela ainda e este
    long falta = -1; // quanto faltava desta parte, em ms
    boolean pausa; // a pessoa tinha pedido pausa
    long idade; // ha quanto tempo, em ms, este ponto foi visto
    boolean sozinho = true; // pode religar o laser sem uma pessoa mandar

    Ponto(int parte, double base, double feito, boolean gravando, int potencia, int velocidade) {
      this.parte = parte;
      this.base = base;
      this.feito = feito;
      this.gravando = gravando;
      this.potencia = potencia;
      this.velocidade = velocidade;
    }

    static Ponto comeco(int parte) {
      return new Ponto(parte, 0, 0, false, 0, 0);
    }
  }

  static final class Falha extends Exception {
    Falha(String m) {
      super(m);
    }
  }

  /** Um ajuste que fica na maquina, e como saber que ela aceitou. */
  private static final class Ajuste {
    final String nome;
    final byte[] quadro;
    final Condicao certo;

    Ajuste(String nome, byte[] quadro, Condicao certo) {
      this.nome = nome;
      this.quadro = quadro;
      this.certo = certo;
    }
  }

  private static final class Parou extends Exception {}

  private static final class Caiu extends Exception {}

  private final Object trava = new Object();
  private final Ouvinte ouvinte;
  private final double ritmo; // 1 = tempo real; os testes aceleram
  private volatile Protocolo.Leitor leitor = new Protocolo.Leitor();
  private final ArrayDeque<String> diario = new ArrayDeque<>();
  private final long partida = System.nanoTime();
  private long linhas; // quantas o diario ja teve

  private Canal canal;
  private Estado estado;
  private long chegadas, ultimaChegada, ultimoPedido;
  private List<Trabalho> fila;
  private long descanso;
  private Ponto comeco = Ponto.comeco(0);
  private double visto; // quanto do pedaco atual a maquina ja contou
  private double tique; // ms que ela leva em cada um por cento
  private long ultimaQueda = -1000000, vistoEm, marcoEm;
  private int vistoPc, marcoPc, mudancas; // o marco e de onde a velocidade e medida; -1: ainda nao ha
  private int velho = -1; // o progresso que sobrou do desenho anterior, ate ela mostrar outro
  private boolean limpa;
  private long ativaEm; // a ultima vez em que se soube que o trabalho estava andando
  private boolean emPausa; // estava em pausa da ultima vez que se viu
  private volatile boolean querPausa; // a pessoa pediu pausa e ainda nao mandou seguir
  private boolean querSeguir; // mandou seguir e a maquina ainda nao saiu da pausa
  private boolean noLaser; // recebeu a ordem de gravar e nao se sabe que parou
  private boolean deveParar; // mandaram parar e ela nao ouviu: para assim que voltar
  private boolean conexaoNova, reiniciou, semProva; // o que mudou entre uma conexao e outra
  private Estado antesDaQueda;
  private int serieVista = -1; // -2: muda durante a gravacao, nao serve de prova
  private Ponto ponto = Ponto.comeco(0);
  private int espontaneas; // avisos que vieram sem ninguem perguntar
  private long ultimoMandado;
  private byte[] pedidoLuz;
  private int[] pedidoForca;
  private final ArrayDeque<Ajuste> ajustes = new ArrayDeque<>();
  private boolean pedidoApaga, pedidoPara, pedidoPausa, pedidoContinua, vivo = true, ocupado;
  private int naMemoria, forcaNaMemoria;
  private boolean acendi; // a ultima luz pedida: o aviso da maquina demora a contar
  private String ultimoResumo = "";
  private volatile boolean falou;

  Motor(Ouvinte o, double ritmo) {
    ouvinte = o;
    this.ritmo = ritmo;
    Thread t = new Thread(this::laco, "motor");
    t.setDaemon(true);
    t.start();
  }

  // ---- chamadas de fora ----

  void ligou(Canal c) {
    synchronized (trava) {
      canal = c;
      leitor = new Protocolo.Leitor(); // nada de pedacos da conexao anterior
      esqueceEstado();
      conexaoNova = true;
      falou = false;
      naMemoria = 0;
      espontaneas = 0;
      ultimaChegada = ultimoPedido = agora() - 5000; // pergunta logo
      anota("ligou");
      trava.notifyAll();
    }
  }

  void caiu(String porque) {
    synchronized (trava) {
      if (canal == null) return;
      canal = null;
      esqueceEstado();
      anota("caiu: " + porque);
      trava.notifyAll();
    }
  }

  private void esqueceEstado() {
    if (estado != null) antesDaQueda = estado;
    estado = null;
  }

  void recebeu(byte[] b, int n) {
    leitor.junta(b, n, (e, bruto) -> {
      synchronized (trava) {
        if (estado == null) {
          anota("< " + Protocolo.hexa(bruto, 64));
          // lembrava de um desenho e agora nao lembra de nada: faltou energia, ou desligaram a chave
          Estado a = antesDaQueda;
          semProva = a == null || a.serie == 0 && a.progresso == 0;
          if (!semProva && e.serie == 0 && e.progresso == 0) reiniciou = true;
          antesDaQueda = null;
        }
        estado = e;
        falou = true;
        chegadas++;
        ultimaChegada = agora();
        if (ultimaChegada - Math.max(ultimoMandado, ultimoPedido) > 1500) espontaneas++;
        String r = e.resumo();
        if (!r.equals(ultimoResumo)) anota("< " + r + " xy " + e.x + "," + e.y);
        ultimoResumo = r;
        trava.notifyAll();
      }
      ouvinte.estado(e);
    });
  }

  void grava(List<Trabalho> partes) {
    grava(partes, 0);
  }

  /** descansoMs: tempo parado entre uma parte e outra, para o metal esfriar */
  void grava(List<Trabalho> partes, long descansoMs) {
    grava(partes, descansoMs, Ponto.comeco(0));
  }

  /** de: um ponto guardado de uma gravacao interrompida */
  void grava(List<Trabalho> partes, long descansoMs, Ponto de) {
    synchronized (trava) {
      if (ocupado || partes.isEmpty()) return;
      fila = partes;
      comeco = de;
      descanso = descansoMs;
      ocupado = true;
      // foi uma pessoa que mandou, agora: o que houve antes nao conta
      pedidoPara = pedidoPausa = pedidoContinua = querSeguir = deveParar = conexaoNova = reiniciou = false;
      querPausa = de.pausa;
      serieVista = de.serie;
      antesDaQueda = null;
      pedidoForca = null;
      pedidoLuz = null;
      trava.notifyAll();
    }
  }

  void luz(int x, int y, int w, int h) {
    acende(Protocolo.luz(x + w / 2, y + h / 2, w, h));
  }

  /** a luz anda por cima do proprio desenho */
  void percorre(byte[] pontos) {
    acende(Protocolo.percorre(pontos));
  }

  private void acende(byte[] quadro) {
    synchronized (trava) {
      if (ocupado) return;
      pedidoLuz = quadro;
      pedidoApaga = false;
      trava.notifyAll();
    }
  }

  // ---- ajustes que ficam na maquina ----

  void maquina(int luz, int precisao) {
    int l = Protocolo.limite(luz, 0, 100), p = Protocolo.limite(precisao, 0, 2);
    ajeita(new Ajuste("maquina", Protocolo.maquina(l, p), e -> e.espera == l && e.precisao == p));
  }

  void rolete(boolean liga) {
    ajeita(new Ajuste("rolete", Protocolo.quadro(liga ? Protocolo.ROLETE : Protocolo.SEM_ROLETE), e -> e.rolete() == liga));
  }

  void infra(boolean liga) {
    ajeita(new Ajuste("infra", Protocolo.quadro(liga ? Protocolo.INFRA : Protocolo.SEM_INFRA), e -> e.infra == liga));
  }

  /** larga o que estiver pela metade e volta a maquina ao estado de quem acabou de ligar */
  void destrava() {
    ajeita(new Ajuste("destrava", Protocolo.quadro(Protocolo.PARA), e -> !e.gravando() && !e.pausada()));
    ajeita(new Ajuste("destrava", Protocolo.quadro(Protocolo.PREPARA), e -> e.fase == Protocolo.LIVRE));
  }

  private void ajeita(Ajuste a) {
    synchronized (trava) {
      if (ocupado || canal == null) {
        ouvinte.ajeitou(a.nome, false);
        return;
      }
      ajustes.removeIf(x -> x.nome.equals("maquina") && a.nome.equals("maquina")); // so o ultimo valor da regua interessa
      ajustes.add(a);
      trava.notifyAll();
    }
  }

  void apaga() {
    synchronized (trava) {
      pedidoLuz = null;
      pedidoApaga = true;
      trava.notifyAll();
    }
  }

  void pausa() {
    pede(() -> {
      querPausa = pedidoPausa = true;
      querSeguir = pedidoContinua = false;
    });
  }

  void continua() {
    pede(() -> {
      querSeguir = pedidoContinua = true;
      querPausa = pedidoPausa = false;
    });
  }

  void para() {
    pede(() -> pedidoPara = true);
  }

  void ajusta(int potencia, int velocidade) {
    pede(() -> pedidoForca = new int[] {Protocolo.limite(potencia, 1, 100), Protocolo.limite(velocidade, 1, 100)});
  }

  /** ja veio algum aviso inteiro nesta ligacao? */
  boolean falou() {
    return falou;
  }

  boolean ocupado() {
    synchronized (trava) {
      return ocupado;
    }
  }

  /** ha trabalho, ou uma ordem de parar, esperando a conexao: quem cuida do Bluetooth nao pode desistir */
  boolean precisa() {
    synchronized (trava) {
      return ocupado || deveParar;
    }
  }

  void encerra() {
    synchronized (trava) {
      vivo = false;
      trava.notifyAll();
    }
  }

  String relatorio() {
    synchronized (trava) {
      StringBuilder s = new StringBuilder();
      for (String l : diario) s.append(l).append('\n');
      return s.toString();
    }
  }

  /** as linhas que ainda nao foram para o arquivo; leva em conta as que ja sairam do diario */
  String novidades(long[] lidas) {
    synchronized (trava) {
      StringBuilder s = new StringBuilder();
      long i = linhas - diario.size();
      for (String l : diario) if (i++ >= lidas[0]) s.append(l).append('\n');
      lidas[0] = linhas;
      return s.toString();
    }
  }

  private void pede(Runnable r) {
    synchronized (trava) {
      if (!ocupado) return;
      r.run();
      trava.notifyAll();
    }
  }

  void anota(String s) {
    synchronized (trava) {
      long ms = (System.nanoTime() - partida) / 1000000;
      diario.add(String.format(Locale.ROOT, "%d.%03d %s", ms / 1000, ms % 1000, s));
      linhas++;
      if (diario.size() > 2500) diario.removeFirst();
    }
  }

  // ---- por dentro ----

  private long agora() {
    return (long) ((System.nanoTime() - partida) / 1e6 * ritmo);
  }

  private void dorme(long ms) throws InterruptedException {
    if (ms > 0) trava.wait(Math.max(1, (long) (ms / ritmo)));
  }

  private void manda(byte[] q) throws Caiu {
    Canal c;
    synchronized (trava) {
      c = canal;
      if (c == null) throw new Caiu();
      if ((q[1] & 255) != Protocolo.ESTADO) anota("> " + Protocolo.hexa(q, 44));
      ultimoMandado = agora();
    }
    try {
      c.manda(q);
    } catch (IOException e) {
      caiu(String.valueOf(e.getMessage()));
      throw new Caiu();
    }
  }

  private static final long MORTA = 25000;

  /** A ligacao parece aberta, mas nada chega: quem chama fecha, e quem cuida do Bluetooth liga de novo. */
  private Canal morta(long limite) {
    if (canal == null || !falou || agora() - ultimaChegada < limite) return null;
    Canal c = canal;
    anota("muda ha " + (agora() - ultimaChegada) / 1000 + " s: refaz a conexao");
    canal = null;
    esqueceEstado();
    return c;
  }

  private interface Condicao {
    boolean ok(Estado e);
  }

  /** Espera a maquina dizer algo. Se ela se calar, pergunta; se continuar calada, a conexao morreu. */
  private boolean espera(Condicao c, long ms) throws Caiu, Parou, InterruptedException {
    return espera(c, ms, 700);
  }

  private boolean espera(Condicao c, long ms, long silencio) throws Caiu, Parou, InterruptedException {
    long fim = agora() + ms;
    while (true) {
      boolean pergunta = false;
      Canal m;
      synchronized (trava) {
        if (canal == null) throw new Caiu();
        if (pedidoPara) throw new Parou();
        if (estado != null && c.ok(estado)) return true;
        long t = agora(), falta = fim - t;
        if (falta <= 0) return false;
        m = morta(silencio > 5000 ? 90000 : MORTA);
        if (m == null) {
          if (t - ultimaChegada > silencio && t - ultimoPedido > silencio) {
            pergunta = true;
            ultimoPedido = t;
          } else dorme(Math.min(falta, 60));
        }
      }
      if (m != null) {
        m.fecha();
        throw new Caiu();
      }
      if (pergunta) manda(Protocolo.quadro(Protocolo.ESTADO));
    }
  }

  private void laco() {
    while (true) {
      List<Trabalho> f = null;
      byte[] l = null;
      Ajuste j = null;
      Canal m = null;
      boolean apaga = false, pergunta = false, cala = false;
      try {
        synchronized (trava) {
          while (vivo && fila == null && !(canal != null && (deveParar && falou || pedidoLuz != null || pedidoApaga || !ajustes.isEmpty())) && !pergunta && m == null) {
            long t = agora();
            m = morta(MORTA);
            if (m != null) continue;
            if (canal != null && t - ultimaChegada > 2500 && t - ultimoPedido > 2500) {
              pergunta = true;
              ultimoPedido = t;
            } else dorme(300);
          }
          if (!vivo) return;
          f = fila;
          fila = null;
          cala = f == null && canal != null && deveParar && falou;
          if (f == null && canal != null && !cala) {
            pedidoPara = false;
            j = ajustes.poll();
            if (j == null) {
              l = pedidoLuz;
              apaga = pedidoApaga;
              pedidoLuz = null;
              pedidoApaga = false;
            }
          }
        }
        if (m != null) m.fecha();
        if (f != null) roda(f);
        else if (cala) paraAgora();
        else if (j != null) ajusta(j);
        else if (l != null) {
          apagaLuz(); // a maquina so aceita um tipo de luz por vez
          manda(l);
          acendi = true;
          fase("luz");
        } else if (apaga) {
          manda(Protocolo.quadro(Protocolo.APAGA));
          acendi = false;
          fase("livre");
        } else if (pergunta) manda(Protocolo.quadro(Protocolo.ESTADO));
      } catch (Caiu e) {
        if (j != null) ouvinte.ajeitou(j.nome, false); // sem maquina: nada a fazer ate ligar de novo
      } catch (Parou e) {
        // nada em andamento para parar
      } catch (InterruptedException e) {
        return;
      } catch (RuntimeException e) {
        anota("erro interno: " + e);
        if (f != null) termina(false, "Algo deu errado aqui dentro. Tente de novo.");
      }
    }
  }

  private void ajusta(Ajuste j) throws Caiu, Parou, InterruptedException {
    boolean certo = false;
    for (int i = 0; i < 3 && !certo; i++) {
      long c;
      synchronized (trava) {
        c = chegadas;
      }
      manda(j.quadro);
      certo = espera(e -> chegadas > c + 1 && j.certo.ok(e), 900, 200);
    }
    ouvinte.ajeitou(j.nome, certo);
  }

  private void fase(String f) {
    Andamento a = new Andamento();
    a.fase = f;
    ouvinte.andou(a);
  }

  private void termina(boolean inteiro, String porque) {
    synchronized (trava) {
      ocupado = false;
      anota("acabou " + (inteiro ? "inteiro" : porque));
    }
    ouvinte.acabou(inteiro, porque);
  }

  private void roda(List<Trabalho> f) throws InterruptedException {
    Andamento a = new Andamento();
    a.de = f.size();
    try {
      Ponto de = comeco;
      for (int i = de.parte; i < f.size(); i++) {
        Trabalho t = f.get(i);
        a.parte = i;
        a.nome = t.nome;
        a.potencia = t.potencia;
        a.velocidade = t.velocidade;
        long ms = parte(t, a, i == de.parte ? de : Ponto.comeco(i));
        ouvinte.parteFeita(i, t, ms, limpa);
        guarda(Ponto.comeco(i + 1));
        if (descanso > 0 && i < f.size() - 1) descansa(a);
      }
      termina(true, "");
    } catch (Parou e) {
      passo(a, "parando");
      boolean ouviu = cala();
      naMemoria = 0;
      if (!ouviu) {
        synchronized (trava) {
          deveParar = true;
        }
      }
      termina(false, ouviu ? "parou" : SEM_FIO);
    } catch (Falha e) {
      naMemoria = 0;
      anota("falha: " + e.getMessage());
      termina(false, e.getMessage());
    }
  }

  /**
   * Manda parar ate a maquina dizer, num aviso novo, que parou. Falso se ela pode ter seguido gravando.
   * Se nao responde, a ligacao so parecia viva: desfaz, para ser refeita.
   */
  private boolean cala() throws InterruptedException {
    for (int i = 0; i < 4; i++) {
      long c;
      synchronized (trava) {
        pedidoPara = false;
        c = chegadas;
      }
      try {
        manda(Protocolo.quadro(Protocolo.PARA));
        if (espera(e -> chegadas > c && !e.gravando() && !e.pausada(), 1200, 300)) {
          noLaser = false;
          manda(Protocolo.quadro(Protocolo.PREPARA));
          return true;
        }
      } catch (Caiu e) {
        return !noLaser;
      } catch (Parou e) {
        // ja esta parando
      }
    }
    Canal m;
    synchronized (trava) {
      m = canal;
      canal = null;
      esqueceEstado();
      anota("mandei parar e ela nao respondeu: refaz a conexao");
    }
    if (m != null) m.fecha();
    return !noLaser;
  }

  /** a ordem de parar que ficou devendo, agora que ela voltou a responder */
  private void paraAgora() throws Caiu, InterruptedException {
    Estado s = ultimo();
    double f = ponto.feito;
    if (minha(s) && (s.gravando() || s.pausada())) f = Math.max(f, ponto.base + (1 - ponto.base) * Math.min(100, s.progresso) / 100);
    noLaser = true;
    if (!cala()) return;
    synchronized (trava) {
      deveParar = false;
    }
    anota("parou agora, em " + Math.round(1000 * f) / 10.0 + "% da parte");
    ponto = new Ponto(ponto.parte, ponto.base, f, false, ponto.potencia, ponto.velocidade);
    ouvinte.parouTarde(ponto);
  }

  /** o desenho na memoria dela ainda e o desta parte? */
  private boolean minha(Estado s) {
    return serieVista < 0 || s.serie == serieVista;
  }

  /** Parado, com o laser apagado, para o metal esfriar. Continuar pula a espera. */
  private void descansa(Andamento a) throws Parou, InterruptedException {
    long fim = agora() + descanso;
    synchronized (trava) {
      pedidoContinua = pedidoPausa = false;
    }
    while (true) {
      long falta = fim - agora();
      if (falta <= 0) return;
      a.ms = falta;
      a.progresso = 0;
      passo(a, "descansando");
      synchronized (trava) {
        if (pedidoPara) throw new Parou();
        if (pedidoContinua) {
          pedidoContinua = false;
          return;
        }
        dorme(Math.min(falta, 250));
      }
    }
  }

  private static final long ESPERA = 60 * 60000, SOZINHO = 5 * 60000; // quanto espera a conexao voltar; ate quando religa o laser sem perguntar
  private static final int PARADA = 0, GRAVANDO = 1, ACABOU = 2;
  private static final String DESLIGOU = "A máquina desligou e ligou no meio da gravação. Confira se a fonte dela, de 12 V, está firme na tomada e na máquina.";
  private static final String FECHADO = "A gravação não terminou da última vez.", TARDE = "A máquina ficou muito tempo sem conexão.";
  private static final String TALVEZ = "A máquina pode ter terminado esta parte sozinha. Olhe a chapa antes de continuar.";
  private static final String CEGO = "A conexão caiu e a máquina parou num ponto que não deu para ver. Olhe a chapa e ajuste onde continuar.";
  private static final String OUTRO = "A máquina já está com outro desenho. Olhe a chapa antes de continuar.";
  private static final String SEM_FIO = "Sem conexão, a máquina pode ter seguido gravando. Para parar de verdade, desligue a chave dela.";

  /**
   * Uma parte, de onde ela estiver. O que ja foi para o metal nao e queimado de novo por causa de uma queda:
   * se a maquina seguiu sozinha, basta voltar a olhar; se parou junto com a conexao, segue da linha em que parou.
   * Na duvida, o laser fica apagado e uma pessoa decide.
   */
  private long parte(Trabalho inteiro, Andamento a, Ponto de) throws Parou, Falha, InterruptedException {
    if (de.potencia > 0) {
      a.potencia = de.potencia;
      a.velocidade = de.velocidade;
    }
    noLaser = de.gravando;
    Trabalho t = inteiro.resto(noLaser ? de.base : de.feito).com(a.potencia, a.velocidade);
    visto = noLaser && t.base < 1 ? Math.max(0, (de.feito - t.base) / (1 - t.base)) : 0;
    ativaEm = agora() - de.idade;
    boolean caiuAqui = false; // houve queda com o aplicativo vivo
    int semAndar = 0, envios = 0;
    double antes = -1;
    limpa = de.feito == 0 && !noLaser;
    velho = -1;
    mudancas = 0;
    tique = 0;
    emPausa = false;
    a.ms = 0;
    a.falta = de.falta;
    a.feito = de.feito;
    conta(a, t);
    while (true) {
      try {
        if (conexaoNova || noLaser) depoisDaQueda();
        boolean nova = conexaoNova, tarde = agora() - ativaEm > SOZINHO; // faz tempo que ninguem ve: a pessoa pode estar com a mao na chapa
        conexaoNova = false;
        if (noLaser) {
          Estado s = ultimo();
          if (s.gravando() || s.pausada()) {
            if (!minha(s)) throw new Falha(OUTRO);
            anota("a maquina seguiu sozinha, em " + s.progresso + "%" + (s.pausada() ? ", em pausa" : ""));
            // ha maquinas que pausam quando a conexao cai: se ninguem pediu pausa, segue
            if (s.pausada() && !querPausa && !emPausa && caiuAqui && agora() - ativaEm < 60000) querSeguir = true;
            segue(t, a);
            return a.ms;
          }
          noLaser = false;
          double parou = minha(s) ? ondeParou(t, s) : visto;
          if (parou >= 1) {
            anota("a maquina terminou esta parte sozinha");
            if ((!de.sozinho || tarde) && a.parte + 1 < a.de) {
              guarda(Ponto.comeco(a.parte + 1)); // esta ja esta pronta: falta mandar as outras
              throw new Falha(FECHADO);
            }
            return a.ms;
          }
          // o desenho continua na memoria dela? senao foi desligada, e quem religa o laser e uma pessoa
          boolean lembra = s.serie >= Protocolo.blocos(t.dados) || s.progresso > 0, zerou = s.progresso == 0 || s.progresso == velho;
          long calada = ultimaQueda - ativaEm; // o tempo que ela pode ter gravado sem ninguem ver
          a.feito = Math.max(a.feito, t.total(parou));
          anota("parada em " + Math.round(1000 * a.feito) / 10.0 + "% da parte, vista ha " + (agora() - ativaEm) / 1000 + " s" + (minha(s) ? "" : "; outro desenho") + (lembra ? "" : "; esqueceu o desenho") + (zerou ? "; conta zerada" : ""));
          t = inteiro.resto(a.feito).com(a.potencia, a.velocidade);
          visto = 0;
          naMemoria = 0;
          conta(a, t);
          if (!de.sozinho) throw new Falha(zerou && de.falta >= 0 && de.idade > de.falta ? TALVEZ : FECHADO);
          if (caiuAqui) {
            if (!lembra) throw new Falha(DESLIGOU);
            if (!minha(s)) throw new Falha(OUTRO);
            if (zerou && calada > 3000) throw new Falha(CEGO);
          }
          if (tarde) throw new Falha(TARDE);
          if (a.feito - antes < 0.001 && ++semAndar > 3) throw new Falha("A conexão cai sempre no mesmo ponto. Deixe o celular do lado da máquina.");
          antes = a.feito;
        } else {
          if (!de.sozinho) throw new Falha(FECHADO);
          // caiu antes de gravar, ou entre uma parte e outra: se desligaram a chave no meio, o laser nao liga sozinho
          if (nova && reiniciou) throw new Falha(DESLIGOU);
          if (tarde || nova && semProva && agora() - ativaEm > 60000) throw new Falha(TARDE);
        }
        reiniciou = false;
        esperaMandar(a);
        passo(a, "preparando");
        // repetir a mesma parte: ela ja esta na memoria da maquina, e so mandar gravar
        boolean pronta = naMemoria != 0 && naMemoria == t.marca && forcaNaMemoria == forcaDe(t);
        if (pronta) apagaLuz();
        else {
          try {
            prepara(t, a);
            envia(t, a);
          } catch (Falha e) {
            if (++envios > 1) throw e;
            anota("tenta de novo: " + e.getMessage());
            naMemoria = 0;
            continue;
          }
        }
        esperaMandar(a);
        int c = comecou(t, a, pronta);
        if (c == GRAVANDO) segue(t, a);
        noLaser = false;
        if (c != PARADA) return a.ms;
        naMemoria = 0;
      } catch (Caiu e) {
        limpa = false;
        caiuAqui = true;
        conta(a, t);
        ultimaQueda = agora();
        passo(a, "reconectando");
        if (!voltou(ESPERA)) throw new Falha("Perdi a conexão com a máquina.");
      } catch (Parou e) {
        conta(a, t); // para poder continuar outra hora
        throw e;
      }
    }
  }

  /** a pessoa pediu pausa com o laser apagado: so liga quando ela mandar */
  private void esperaMandar(Andamento a) throws Parou, InterruptedException {
    if (!querPausa) return;
    guarda(ponto);
    passo(a, "pausada");
    synchronized (trava) {
      while (querPausa) {
        if (pedidoPara) throw new Parou();
        dorme(300);
      }
      querSeguir = pedidoContinua = pedidoPausa = false;
    }
    ativaEm = agora();
  }

  /** Caiu e voltou, ou o aplicativo foi fechado no meio: antes de mandar qualquer coisa, ve o que a maquina esta fazendo. */
  private void depoisDaQueda() throws Caiu, Parou, Falha, InterruptedException {
    long c;
    synchronized (trava) {
      if (canal == null) throw new Caiu();
      c = chegadas;
    }
    if (!espera(e -> chegadas > c + 1, 12000, 800)) throw new Falha("A máquina não respondeu depois que a conexão voltou. Desligue a chave dela, ligue de novo e continue.");
  }

  /** Parada depois de uma queda: que fracao deste pedaco ficou no metal? 1 se deu tempo de terminar sozinha. */
  private double ondeParou(Trabalho t, Estado e) {
    boolean conta = e.progresso > 0 && e.progresso != velho && e.progresso / 100.0 > visto - 0.02;
    // parada depois de uma queda, a conta e a da ultima linha feita: aqui nao ha folga de aviso atrasado
    if (conta && e.progresso / 100.0 >= 1 - (t.linha ? 0.02 : Math.max(0.02, Math.min(0.3, 1.5 / t.h)))) return 1;
    if (conta) return Math.max(visto, e.progresso / 100.0); // ela diz onde parou
    // a conta voltou a zero: ou acabou enquanto ninguem olhava, ou parou onde foi vista
    return mudancas > 1 && previsto(agora()) >= 1.03 && e.serie > 0 ? 1 : visto;
  }

  /** guarda e mostra ate onde a parte inteira ja foi */
  private void conta(Andamento a, Trabalho t) {
    a.feito = Math.max(a.feito, t.total(visto)); // a emenda recua uma linha; o que ja foi feito, nao
    a.progresso = (int) Math.floor(100 * a.feito + 1e-6);
    Ponto p = new Ponto(a.parte, t.base, a.feito, noLaser, a.potencia, a.velocidade);
    if (noLaser) {
      p.serie = serieVista;
      p.falta = a.falta;
    }
    guarda(p);
  }

  private void guarda(Ponto p) {
    p.pausa = querPausa;
    ponto = p;
    ouvinte.posicao(p);
  }

  /** O ultimo aviso antes do fim pode vir algumas linhas antes dele, e parte pequena tem poucas linhas. */
  private static double folga(Trabalho t) {
    return Math.max(0.02, t.linha ? 0 : Math.min(0.3, 6.0 / t.h));
  }

  private void passo(Andamento a, String f) {
    a.fase = f;
    ouvinte.andou(a);
  }

  private Estado ultimo() throws Caiu {
    synchronized (trava) {
      if (estado == null) throw new Caiu();
      return estado;
    }
  }

  private boolean voltou(long ms) throws Parou, InterruptedException {
    long fim = agora() + ms;
    synchronized (trava) {
      while (canal == null) {
        if (pedidoPara) throw new Parou();
        long falta = fim - agora();
        if (falta <= 0) return false;
        dorme(Math.min(500, falta));
      }
      return true;
    }
  }

  private void prepara(Trabalho t, Andamento a) throws Caiu, Parou, Falha, InterruptedException {
    if (!espera(e -> true, 6000)) throw new Falha("A máquina não respondeu. Desligue a chave, ligue de novo e tente outra vez.");
    apagaLuz();
    // no meio da fila, uma parte que ainda nao largou o laser: espera. No comeco, e trabalho de outro
    if (ultimo().gravando() && (a.parte == 0 || !espera(e -> !e.gravando(), 120000, 1500))) throw new Falha("A máquina já está gravando. Espere acabar ou aperte Parar.");
    boolean livre = false;
    for (int i = 0; i < 40 && !livre; i++) {
      livre = ultimo().fase == Protocolo.LIVRE;
      if (!livre) {
        manda(Protocolo.quadro(Protocolo.PREPARA));
        livre = espera(e -> e.fase == Protocolo.LIVRE, 300, 120);
      }
    }
    if (!livre) throw new Falha("A máquina não ficou pronta. Desligue a chave, ligue de novo e tente outra vez.");
    forca(t.potencia, t.velocidade);
  }

  private void apagaLuz() throws Caiu, Parou, InterruptedException {
    long c;
    synchronized (trava) {
      if (!acendi && (estado == null || !estado.luz())) return;
      c = chegadas;
    }
    manda(Protocolo.quadro(Protocolo.APAGA));
    acendi = false;
    espera(e -> chegadas > c + 1 && !e.luz(), 1500, 250);
  }

  private static int forcaDe(Trabalho t) {
    return t.potencia * 128 + t.velocidade;
  }

  private void forca(int p, int v) throws Caiu, Parou, InterruptedException {
    for (int i = 0; i < 4; i++) {
      manda(Protocolo.forca(p, v));
      if (espera(e -> e.potencia == p && e.velocidade() == v, 600, 200)) return;
    }
  }

  private void envia(Trabalho t, Andamento a) throws Caiu, Parou, Falha, InterruptedException {
    naMemoria = 0;
    passo(a, "enviando");
    boolean saiu = false;
    for (int i = 0; i < 10 && !saiu; i++) {
      manda(Protocolo.cabeca(t, ultimo().infra));
      saiu = espera(e -> e.fase != Protocolo.LIVRE, 900, 200);
    }
    if (!saiu) throw new Falha("A máquina não aceitou o desenho. Tente de novo.");
    if (!espera(e -> e.fase == Protocolo.PRONTA, 20000, 250)) throw new Falha("A memória da máquina não respondeu. Desligue a chave, ligue de novo e tente outra vez.");
    int total = Protocolo.blocos(t.dados), foi = -1, repetidos = 0;
    long quando = 0, visto = -1;
    while (true) {
      Estado e;
      long c;
      synchronized (trava) {
        e = ultimo();
        c = chegadas;
      }
      if (e.fase == Protocolo.PRONTA) {
        if (e.serie >= total) break;
        if (e.serie != foi || agora() - quando > 2500) {
          if (e.serie == foi && ++repetidos > 8) throw new Falha("O envio travou. Chegue mais perto da máquina e tente de novo.");
          if (e.serie != foi) repetidos = 0;
          manda(Protocolo.bloco(e.serie, t.dados));
          foi = e.serie;
          quando = agora();
          a.progresso = 100 * e.serie / total;
          passo(a, "enviando");
        }
      } else if (e.fase == Protocolo.LIVRE) throw new Falha("A máquina desistiu do envio. Tente de novo.");
      else if (quando != 0 && agora() - quando > 15000) throw new Falha("O envio travou. Tente de novo.");
      visto = c;
      final long v = visto;
      espera(x -> chegadas != v, 300, 200);
    }
    naMemoria = t.marca;
    forcaNaMemoria = forcaDe(t);
  }

  /**
   * Manda gravar uma vez so, como o programa da fabrica. So insiste quando a maquina diz, por um bom tempo, que continua parada:
   * gravar em dobro estraga a peca.
   */
  private int comecou(Trabalho t, Andamento a, boolean daMemoria) throws Caiu, Parou, Falha, InterruptedException {
    mudancas = 0;
    tique = 0;
    vistoPc = 0;
    visto = 0;
    serieVista = -1;
    a.falta = -1;
    ativaEm = agora();
    noLaser = true;
    conta(a, t);
    boolean[] grava = {false};
    for (int i = 0; i < (daMemoria ? 1 : 2); i++) {
      int antes = velho = ultimo().progresso;
      long c, t0 = agora();
      synchronized (trava) {
        c = chegadas;
      }
      manda(Protocolo.quadro(Protocolo.GRAVA));
      if (espera(e -> chegadas > c && ((grava[0] = e.gravando()) || e.progresso != antes && e.progresso >= 100 * (1 - folga(t))), 9000, 1200)) {
        if (grava[0]) return GRAVANDO;
        visto = 1; // tao curta que ja acabou
        a.ms += agora() - t0;
        return ACABOU;
      }
      synchronized (trava) {
        if (chegadas < c + 3) throw new Falha("A máquina ficou muda depois de receber o desenho. Veja se ela está gravando antes de tentar de novo.");
      }
    }
    if (daMemoria) return PARADA;
    throw new Falha("A máquina recebeu o desenho, mas não começou. Tente de novo.");
  }

  /** Le o progresso e aprende quanto tempo cada um por cento leva. */
  private void olha(Estado e, long q) {
    int p = Math.min(100, e.progresso);
    if (p == velho) return; // ainda e o do desenho anterior
    velho = -1;
    if (p > vistoPc) {
      mudancas++;
      if (marcoPc < 0) {
        marcoPc = p; // antes disso a cabeca ainda estava indo para o lugar
        marcoEm = q;
      } else tique = (double) (q - marcoEm) / (p - marcoPc);
      vistoPc = p;
      vistoEm = q;
    }
    visto = Math.max(visto, vistoPc / 100.0);
  }

  /** por onde ela deve estar, no ritmo que vinha mostrando */
  private double previsto(long q) {
    return tique > 0 ? (vistoPc + (q - vistoEm) / tique) / 100 : visto;
  }

  private void segue(Trabalho t, Andamento a) throws Caiu, Parou, Falha, InterruptedException {
    long antes = a.ms, inicio = agora(), parado = 0, parouEm = 0, foraDesde = 0, anotou = 0, pediu = -10000;
    double foraVisto = 0;
    vistoPc = (int) Math.floor(100 * visto);
    vistoEm = marcoEm = inicio;
    marcoPc = -1;
    tique = 0;
    passo(a, "gravando");
    while (true) {
      int[] nova;
      long c, q;
      synchronized (trava) {
        nova = pedidoForca;
        if (pedidoPausa || pedidoContinua) pediu = -10000; // ja, sem esperar a vez
        pedidoForca = null;
        pedidoPausa = pedidoContinua = false;
        c = chegadas;
        q = ultimaChegada;
      }
      if (nova != null) {
        a.potencia = nova[0];
        a.velocidade = nova[1];
        forcaNaMemoria = 0;
        forca(nova[0], nova[1]);
        marcoPc = -1; // outro ritmo: mede de novo
        vistoEm = agora();
        tique = 0;
      }
      Estado e = ultimo();
      // pausar e seguir: insiste ate ela mostrar que obedeceu
      if (e.pausada() ? querSeguir : querPausa && e.gravando()) {
        if (agora() - pediu > 1000) {
          pediu = agora();
          boolean p = !e.pausada();
          manda(Protocolo.quadro(p ? Protocolo.PAUSA : Protocolo.CONTINUA));
          espera(x -> x.pausada() == p, 900, 300);
          e = ultimo();
        }
      } else if (!e.pausada()) querSeguir = false;
      long agora = agora();
      if (e.pausada() && parouEm == 0) parouEm = agora;
      if (!e.pausada() && parouEm != 0) {
        long p = agora - parouEm;
        parado += p;
        marcoEm += p;
        vistoEm += p;
        parouEm = 0;
      }
      if (parouEm == 0 && (e.gravando() || e.progresso > vistoPc)) olha(e, q);
      if (e.gravando() || e.pausada()) {
        ativaEm = Math.max(ativaEm, q);
        emPausa = e.pausada();
        serieVista = serieVista == -1 || serieVista == e.serie ? e.serie : -2;
        foraDesde = 0;
        a.ms = antes + Math.max(0, (parouEm != 0 ? parouEm : agora) - inicio - parado);
        a.falta = tique > 0 ? Math.max(0, (long) (tique * (100 - Math.min(100, vistoPc + (parouEm != 0 ? 0 : (agora - vistoEm) / tique))))) : -1;
      } else {
        // parou. O programa do computador toma qualquer parada por fim; aqui, so se o que ela mostrou der para chegar la
        if (foraDesde == 0 || visto > foraVisto + 1e-9) {
          anota("parada em " + e.progresso + "%, vista em " + vistoPc + "%, prevista em " + Math.round(100 * previsto(q)) + "%");
          foraDesde = q;
          foraVisto = visto;
        }
        boolean fim = Math.max(visto, previsto(foraDesde)) >= 1 - folga(t), curta = mudancas < 2 && foraDesde - inicio < 4000 && antes == 0 && (t.linha ? t.dados.length < 3200 : t.h <= 80);
        // o programa da fabrica tambem desconfia do cem por cento logo no comeco: pode ser o do desenho anterior
        if (e.progresso >= 98 && velho < 0 || (fim || e.progresso >= 98) && agora - foraDesde > 1200 || curta && agora - foraDesde > 2500) {
          visto = 1;
          return;
        }
        if (agora - foraDesde > 5000) {
          noLaser = false;
          conta(a, t);
          throw new Falha(e.serie == 0 && e.progresso == 0 ? DESLIGOU : "A máquina parou sozinha antes do fim.");
        }
      }
      if (agora - anotou > 600) {
        anotou = agora;
        conta(a, t);
      }
      passo(a, e.pausada() ? "pausada" : "gravando");
      final long v = c;
      // o aplicativo da fabrica nao pergunta nada durante a gravacao: aqui, so se ela ficar calada
      espera(x -> chegadas != v || pedidoForca != null || pedidoPausa || pedidoContinua, 400, foraDesde != 0 ? 500 : espontaneas > 0 ? 6000 : 1200);
    }
  }
}
