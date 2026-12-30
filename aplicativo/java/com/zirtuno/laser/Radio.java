package com.zirtuno.laser;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Bluetooth: acha a DJ6, liga, le sem parar e liga de novo sozinho quando a conexao cai.
 * A maquina se anuncia duas vezes, com nomes parecidos: uma no Bluetooth classico, que aceita a ligacao serial,
 * e outra no de baixo consumo, que nao aceita e costuma aparecer primeiro. So a primeira serve.
 */
@SuppressLint("MissingPermission")
final class Radio {
  private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
  private static final int BAIXO_CONSUMO = BluetoothDevice.DEVICE_TYPE_LE;
  private static final int JEITOS = 5; // maneiras de abrir a ligacao, tentadas em ordem
  int desiste = 40; // depois de quantas tentativas larga uma maquina que caiu, se nada estiver em andamento
  long folga = 1200;

  interface Ouvinte {
    void ligacao(String estado, String nome, String motivo);

    void achou(String nome, String mac);
  }

  private final Context ctx;
  private final Motor motor;
  private final Ouvinte ouvinte;
  private final SharedPreferences pref;
  private final Handler mao = new Handler(Looper.getMainLooper());
  private final Set<String> vistos = new HashSet<>(), tentados = new HashSet<>(), semNome = new LinkedHashSet<>();
  private Liga atual;
  private String[] gemea; // o anuncio de baixo consumo, para o caso de so ele aparecer
  private boolean procurando, escolheu, buscou, vista;
  private boolean caiuSo; // esteve ligada e nao foi a pessoa que desligou
  private boolean alheia, escolhida; // outro aplicativo segura a maquina; a pessoa escolheu este aparelho na lista
  private int rodada, outros;
  private String porque = "";
  String estado = "desligada", nome = "";

  Radio(Context c, Motor m, Ouvinte o, SharedPreferences p) {
    ctx = c;
    motor = m;
    ouvinte = o;
    pref = p;
    nome = p.getString("nome", "");
  }

  static String[] permissoes() {
    return Build.VERSION.SDK_INT >= 31 ? new String[] {Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN} : new String[] {Manifest.permission.ACCESS_FINE_LOCATION};
  }

  boolean pode() {
    for (String p : permissoes()) if (ctx.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
    return true;
  }

  BluetoothAdapter adaptador() {
    BluetoothManager m = ctx.getSystemService(BluetoothManager.class);
    return m == null ? null : m.getAdapter();
  }

  /** a proxima busca comeca do zero */
  void esquece() {
    desliga();
    pref.edit().remove("mac").remove("nome").apply();
  }

  boolean conhece() {
    return pref.getString("mac", null) != null;
  }

  /** Direto na maquina de sempre; se ela nao for conhecida ou nao atender, procura. */
  void conecta() {
    if (!estado.equals("desligada")) return;
    tentados.clear();
    buscou = vista = alheia = escolhida = false;
    porque = "";
    String mac = pref.getString("mac", null);
    if (mac != null) liga(mac, nome);
    else procura();
  }

  /** conta a tela como esta, para quem acabou de chegar */
  void muda() {
    ouvinte.ligacao(estado, nome, "");
  }

  private void muda(String e, String motivo) {
    estado = e;
    motor.anota("bluetooth: " + e + (motivo.isEmpty() ? "" : " (" + motivo + ")"));
    ouvinte.ligacao(e, nome, motivo);
  }

  /** os nomes que a fabrica da a essas maquinas: a mesma lista do aplicativo oficial, mais o nome da marca */
  static boolean parece(String n) {
    String s = n.toLowerCase(Locale.ROOT);
    for (String p : new String[] {"engraver", "daja", "dj6", "dj-6", "fsc", "jinsuko", "mr carve", "genmitsu"}) if (s.contains(p)) return true;
    return s.startsWith("las") || s.contains(" las") || s.contains("laser");
  }

  /** TV, fone, celular, relogio e computador dizem o que sao. A gravadora vem sem tipo: so esses podem ser ela com outro nome. */
  private static boolean podeSer(BluetoothDevice d) {
    BluetoothClass c = d.getBluetoothClass();
    int t = c == null ? 0 : c.getMajorDeviceClass();
    return t == BluetoothClass.Device.Major.UNCATEGORIZED || t == BluetoothClass.Device.Major.MISC;
  }

  private static String ficha(BluetoothDevice d, String n) {
    return n + " final " + d.getAddress().substring(9) + " tipo " + d.getType() + " pareamento " + d.getBondState();
  }

  private final BroadcastReceiver ouve =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
          if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(i.getAction())) {
            fimDaRodada();
            return;
          }
          BluetoothDevice d = Build.VERSION.SDK_INT >= 33 ? i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice.class) : velho(i);
          String n = i.getStringExtra(BluetoothDevice.EXTRA_NAME);
          if (d != null) viu(d, n == null ? d.getName() : n);
        }
      };

  @SuppressWarnings("deprecation")
  private static BluetoothDevice velho(Intent i) {
    return i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
  }

  private void viu(BluetoothDevice d, String n) {
    if (escolheu) return;
    if (n == null) {
      if (d.getType() != BAIXO_CONSUMO && podeSer(d)) semNome.add(d.getAddress()); // o nome pode chegar depois
      return;
    }
    semNome.remove(d.getAddress());
    String m = d.getAddress();
    int tipo = d.getType();
    boolean nova = vistos.add(m + tipo), dela = parece(n);
    if (nova && dela) motor.anota("vi " + ficha(d, n));
    vista |= dela;
    if (tipo == BAIXO_CONSUMO) {
      if (dela && gemea == null) gemea = new String[] {m, n};
      return;
    }
    if (nova && !dela) {
      outros++;
      if (podeSer(d)) {
        motor.anota("sem tipo: " + ficha(d, n));
        ouvinte.achou(n, m);
      }
    }
    if (dela && !tentados.contains(m)) liga(m, n);
  }

  void procura() {
    BluetoothAdapter a = adaptador();
    if (a == null) {
      muda("desligada", "Este celular não tem Bluetooth.");
      return;
    }
    vistos.clear();
    semNome.clear();
    escolheu = false;
    gemea = null;
    muda("procurando", "");
    for (BluetoothDevice d : a.getBondedDevices()) {
      String n = d.getName();
      if (n == null || !parece(n)) continue;
      motor.anota("ja pareada: " + ficha(d, n));
      if (d.getType() == BAIXO_CONSUMO || tentados.contains(d.getAddress())) continue;
      liga(d.getAddress(), n);
      return;
    }
    buscou = true;
    tentados.clear(); // se ela aparecer na busca, vale tentar de novo
    rodada = outros = 0;
    IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_FOUND);
    f.addAction(BluetoothDevice.ACTION_NAME_CHANGED);
    f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
    if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(ouve, f, Context.RECEIVER_EXPORTED); // os avisos vem do Bluetooth do sistema
    else ctx.registerReceiver(ouve, f);
    procurando = true;
    busca(a);
  }

  private void busca(BluetoothAdapter a) {
    mao.removeCallbacks(fim);
    if (!a.startDiscovery()) motor.anota("a busca nao comecou");
    mao.postDelayed(fim, 16000);
  }

  private final Runnable fim = this::fimDaRodada;

  private void largaBusca() {
    mao.removeCallbacks(fim);
    if (!procurando) return;
    procurando = false;
    ctx.unregisterReceiver(ouve);
    BluetoothAdapter a = adaptador();
    if (a != null) a.cancelDiscovery();
  }

  private void fimDaRodada() {
    if (!procurando) return;
    BluetoothAdapter a = adaptador();
    if (++rodada < 3 && a != null && a.isEnabled()) {
      busca(a); // uma volta so pode nao pegar a maquina
      return;
    }
    motor.anota("fim da busca: " + outros + " aparelhos por perto, nenhum e a maquina; sem nome: " + semNome.size());
    if (!escolheu) for (String m : semNome) ouvinte.achou("Sem nome, final " + m.substring(12), m);
    largaBusca();
    if (escolheu) return;
    if (gemea != null && tentados.add(gemea[0])) {
      motor.anota("so apareceu o anuncio de baixo consumo; tento por ele");
      liga(gemea[0], gemea[1]);
      return;
    }
    muda("desligada", vista || alheia ? porque : "Não achei a máquina. Veja se a chave está ligada. Se o Engraver ficou aberto, force a parada dele: a máquina some da busca enquanto está ligada nele.");
  }

  void liga(String mac, String n) {
    escolheu = true;
    largaBusca();
    if (atual != null) atual.solta();
    nome = n;
    atual = new Liga(mac, n);
    muda("ligando", "");
    new Thread(atual, "bluetooth").start();
  }

  /** a pessoa escolheu este aparelho na lista */
  void escolhe(String mac, String n) {
    tentados.clear();
    buscou = true;
    porque = "";
    escolhida = true;
    liga(mac, n);
  }

  /** a pessoa voltou ao aplicativo: se a conexao tinha caido sozinha, liga de novo sem pedir */
  void volta() {
    if (caiuSo && estado.equals("desligada") && conhece() && pode()) conecta();
  }

  void desliga() {
    caiuSo = false;
    largaBusca();
    if (atual != null) atual.solta();
    atual = null;
    motor.caiu("desligado pela tela");
    muda("desligada", "");
  }

  private void agora(Runnable r) {
    mao.post(r);
  }

  /** o celular ja esta falando com esse aparelho? */
  private static boolean emUso(BluetoothDevice d) {
    try {
      return Boolean.TRUE.equals(BluetoothDevice.class.getMethod("isConnected").invoke(d));
    } catch (ReflectiveOperationException | RuntimeException e) {
      return false;
    }
  }

  private final class Liga implements Runnable, Motor.Canal {
    private final String mac, n;
    private volatile boolean largada, falou;
    private boolean ocupada, abriu;
    private volatile BluetoothSocket s;
    private volatile OutputStream sai;

    Liga(String mac, String n) {
      this.mac = mac;
      this.n = n;
    }

    @Override
    public void manda(byte[] b) throws IOException {
      OutputStream o = sai;
      if (o == null) throw new IOException("sem conexao");
      try {
        synchronized (this) {
          o.write(b);
          o.flush();
        }
      } catch (IOException e) {
        fecha(); // solta quem esta lendo, para tentar de novo
        throw e;
      }
    }

    @Override
    public void fecha() {
      try {
        if (s != null) s.close();
      } catch (IOException e) {
        // ja estava fechada
      }
    }

    void solta() {
      largada = true;
      fecha();
    }

    /** 0 e 1: como o aplicativo da fabrica. 2: pareando. 3 e 4: direto no canal, sem perguntar a maquina qual e. */
    private BluetoothSocket soquete(BluetoothDevice d, int jeito) throws IOException, ReflectiveOperationException {
      if (jeito == 2) return d.createRfcommSocketToServiceRecord(SERIAL);
      if (jeito == 3 || jeito == 4) return (BluetoothSocket) BluetoothDevice.class.getMethod(jeito == 3 ? "createInsecureRfcommSocket" : "createRfcommSocket", int.class).invoke(d, 1);
      return d.createInsecureRfcommSocketToServiceRecord(SERIAL);
    }

    private boolean abre(int jeito, boolean primeira) {
      long t0 = System.nanoTime();
      BluetoothDevice d = null;
      try {
        BluetoothAdapter a = adaptador();
        if (a == null || !a.isEnabled()) {
          motor.anota("o Bluetooth do celular esta desligado");
          return false;
        }
        a.cancelDiscovery(); // procurar e ligar ao mesmo tempo atrapalha
        for (int i = 0; i < 20 && a.isDiscovering(); i++) dorme(100);
        dorme(250);
        d = a.getRemoteDevice(mac);
        if (primeira) {
          ocupada = emUso(d);
          motor.anota("vou ligar em " + ficha(d, n) + (ocupada ? ", ja em uso no celular" : ""));
        }
        if (largada) return false;
        s = soquete(d, jeito);
        s.connect();
        sai = s.getOutputStream();
        motor.anota("jeito " + jeito + " abriu em " + (System.nanoTime() - t0) / 1000000 + " ms");
        return true;
      } catch (IOException | ReflectiveOperationException | RuntimeException e) {
        Throwable c = e.getCause() == null ? e : e.getCause();
        motor.anota("jeito " + jeito + " falhou em " + (System.nanoTime() - t0) / 1000000 + " ms: " + c.getClass().getSimpleName() + " " + c.getMessage());
        fecha();
        // o Android pode estar perguntando se quer parear: espera a resposta
        try {
          for (int i = 0; d != null && i < 60 && !largada && d.getBondState() == BluetoothDevice.BOND_BONDING; i++) dorme(500);
        } catch (RuntimeException x) {
          // sem permissao para ver: segue
        }
        return false;
      }
    }

    @Override
    public void run() {
      boolean jaFoi = false;
      int falhas = 0, bom = pref.getString("mac", "").equals(mac) ? pref.getInt("jeito", 0) : 0;
      while (!largada) {
        // primeiro a maneira que ja deu certo nesta maquina; as outras, em ordem
        int vez = falhas % JEITOS, jeito = jaFoi || vez == 0 ? bom : vez <= bom ? vez - 1 : vez;
        if (!abre(jeito, !jaFoi && falhas == 0)) {
          if (largada) return;
          // com trabalho no meio nao desiste nunca: quem decide parar de esperar e o motor
          if (++falhas >= (jaFoi ? desiste : JEITOS) && !motor.precisa()) {
            agora(this::desistiu);
            return;
          }
          if (jaFoi && falhas % 4 == 0) bom = (bom + 1) % JEITOS;
          dorme(!jaFoi ? 900 : falhas < 20 ? folga : 3 * folga);
          continue;
        }
        abriu = true;
        falou = false;
        motor.ligou(this);
        Runnable muda = () -> {
          if (falou || largada) return;
          motor.anota("a ligacao abriu, mas nada chegou da maquina");
          fecha();
        };
        mao.postDelayed(muda, 7000);
        int cru = 0;
        try {
          InputStream e = s.getInputStream();
          byte[] b = new byte[1024];
          while (true) {
            int k = e.read(b);
            if (k < 0) break;
            if (!falou && cru++ < 4) motor.anota("chegou " + Protocolo.hexa(Arrays.copyOf(b, k), 40));
            motor.recebeu(b, k);
            if (!falou && motor.falou()) {
              falou = true;
              pref.edit().putString("mac", mac).putString("nome", n).putInt("jeito", jeito).apply();
              agora(() -> {
                if (largada) return;
                caiuSo = true;
                Radio.this.muda("ligada", "");
              });
            }
          }
        } catch (IOException e) {
          motor.anota("leitura: " + e.getMessage());
        }
        mao.removeCallbacks(muda);
        sai = null;
        fecha();
        if (largada) return;
        motor.caiu("conexao perdida");
        if (falou) {
          jaFoi = true;
          bom = jeito;
          falhas = 0;
          agora(() -> {
            if (!largada) Radio.this.muda("ligando", "");
          });
        } else if (++falhas >= JEITOS && !motor.precisa()) {
          agora(this::desistiu);
          return;
        }
        dorme(700);
      }
    }

    /** esgotou as maneiras neste aparelho: procura outro ou conta o que aconteceu */
    private void desistiu() {
      if (largada) return;
      largada = true;
      atual = null;
      tentados.add(mac);
      motor.caiu("sem resposta");
      alheia = ocupada;
      porque =
          escolhida && !parece(n)
              ? "“" + n + "” não aceitou a ligação. Esse aparelho não deve ser a gravadora."
              : ocupada
              ? "Outro aplicativo deste celular está usando a máquina. Force a parada do Engraver e tente de novo."
              : abriu
                  ? "A máquina abriu a ligação, mas não respondeu. Desligue a chave, espere 5 segundos, ligue e tente de novo."
                  : "Achei a máquina, mas ela recusou a ligação. Desligue a chave, espere 5 segundos, ligue e tente de novo.";
      BluetoothAdapter a = adaptador();
      if (!buscou && a != null && a.isEnabled()) procura();
      else muda("desligada", porque);
    }

    private void dorme(long ms) {
      try {
        Thread.sleep(ms);
      } catch (InterruptedException e) {
        largada = true;
      }
    }
  }
}
