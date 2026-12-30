package com.zirtuno.laser;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.Intent;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.annotation.RealObject;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowBluetoothDevice;
import org.robolectric.shadows.ShadowBluetoothSocket;
import org.robolectric.shadows.ShadowLooper;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {35}, shadows = {RadioTest.Aparelho.class, RadioTest.Soquete.class})
public class RadioTest {
  static final String CLASSICO = "AA:BB:CC:00:0A:6B", BAIXO = "4A:BB:CC:00:0A:6B";
  static final List<String> tentativas = new ArrayList<>();
  static int aceita, quieta; // a partir de qual tentativa a maquina aceita, e ate qual ela fica muda
  static BluetoothSocket ultimo;

  @Implements(BluetoothDevice.class)
  public static class Aparelho extends ShadowBluetoothDevice {
    @RealObject BluetoothDevice eu;

    BluetoothSocket novo(String como) {
      tentativas.add(como + " " + eu.getAddress());
      return ultimo = Shadow.newInstanceOf(BluetoothSocket.class);
    }

    @Implementation
    protected BluetoothSocket createInsecureRfcommSocketToServiceRecord(java.util.UUID u) {
      return novo("insegura");
    }

    @Implementation
    protected BluetoothSocket createRfcommSocketToServiceRecord(java.util.UUID u) {
      return novo("segura");
    }

    @Implementation
    protected BluetoothSocket createInsecureRfcommSocket(int c) {
      return novo("canal" + c);
    }

    @Implementation
    protected BluetoothSocket createRfcommSocket(int c) {
      return novo("canalseguro" + c);
    }
  }

  @Implements(BluetoothSocket.class)
  public static class Soquete extends ShadowBluetoothSocket {
    /** no Android de verdade, fechar solta quem esta lendo */
    @Implementation
    protected void close() throws IOException {
      super.close();
      getInputStreamFeeder().close();
    }

    @Implementation
    protected void connect() throws IOException {
      if (tentativas.size() < aceita || !tentativas.get(tentativas.size() - 1).endsWith(CLASSICO)) throw new IOException("read failed, socket might closed or timeout, read ret: -1");
      if (tentativas.size() > quieta) getInputStreamFeeder().write(aviso());
    }
  }

  static byte[] aviso() {
    byte[] q = new byte[28];
    q[0] = (byte) 0xBA;
    q[1] = 1;
    q[3] = 28;
    q[8] = 80;
    q[10] = 76;
    q[24] = (byte) 200;
    int s = Protocolo.soma(q, 0, 26);
    q[26] = (byte) (s >> 8);
    q[27] = (byte) s;
    return q;
  }

  Application app;
  Radio r;
  Motor m;
  String motivo = "";
  final List<String> estados = new ArrayList<>();

  @Before
  public void antes() {
    tentativas.clear();
    aceita = 1;
    quieta = 0;
    app = RuntimeEnvironment.getApplication();
    shadowOf(app).grantPermissions(Radio.permissoes());
    Motor.Ouvinte nada = new Motor.Ouvinte() {
      public void ajeitou(String n, boolean ok) {}

      public void andou(Motor.Andamento a) {}
      public void parteFeita(int i, Protocolo.Trabalho t, long ms, boolean limpa) {}
      public void posicao(Motor.Ponto p) {}
      public void parouTarde(Motor.Ponto p) {}
      public void acabou(boolean i, String p) {}
      public void estado(Protocolo.Estado e) {}
    };
    m = new Motor(nada, 1);
    r = new Radio(app, m, new Radio.Ouvinte() {
      public void ligacao(String e, String n, String mo) {
        estados.add(e);
        motivo = mo;
      }
      public void achou(String n, String mac) {
        estados.add("achou " + n);
      }
    }, app.getSharedPreferences("t", 0));
    shadowOf(r.adaptador()).setEnabled(true);
  }

  @After
  public void depois() {
    r.desliga();
    m.encerra();
  }

  BluetoothDevice aparelho(String mac, String nome, int tipo) {
    BluetoothDevice d = r.adaptador().getRemoteDevice(mac);
    shadowOf(d).setName(nome);
    shadowOf(d).setType(tipo);
    return d;
  }

  BluetoothDevice comTipo(BluetoothDevice d, int classe) {
    shadowOf(d).setBluetoothClass(org.robolectric.util.ReflectionHelpers.callConstructor(android.bluetooth.BluetoothClass.class, org.robolectric.util.ReflectionHelpers.ClassParameter.from(int.class, classe)));
    return d;
  }

  void aparece(BluetoothDevice d) {
    app.sendBroadcast(new Intent(BluetoothDevice.ACTION_FOUND).putExtra(BluetoothDevice.EXTRA_DEVICE, d));
    ShadowLooper.idleMainLooper();
  }

  void espera(String e, int s) throws Exception {
    for (int i = 0; i < s * 20 && !r.estado.equals(e); i++) {
      Thread.sleep(50);
      ShadowLooper.idleMainLooper(50, java.util.concurrent.TimeUnit.MILLISECONDS);
    }
    assertEquals(m.relatorio(), e, r.estado);
  }

  /** o que travava a versao 1.0: o anuncio de baixo consumo aparece antes, com o mesmo nome */
  @Test
  public void ignoraAGemea() throws Exception {
    r.conecta();
    assertEquals("procurando", r.estado);
    aparece(aparelho(BAIXO, "Engraver-LE", BluetoothDevice.DEVICE_TYPE_LE));
    assertEquals("procurando", r.estado);
    assertTrue(tentativas.isEmpty());
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    assertEquals("ligando", r.estado);
    espera("ligada", 10);
    assertEquals("[insegura " + CLASSICO + "]", tentativas.toString());
    // e lembra dela na proxima vez
    r.desliga();
    r.conecta();
    assertEquals("ligando", r.estado);
    espera("ligada", 10);
  }

  @Test
  public void tentaOutrasManeiras() throws Exception {
    aceita = 4;
    r.conecta();
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_DUAL));
    espera("ligada", 20);
    assertEquals("[insegura " + CLASSICO + ", insegura " + CLASSICO + ", segura " + CLASSICO + ", canal1 " + CLASSICO + "]", tentativas.toString());
  }

  @Test
  public void contaQuandoRecusa() throws Exception {
    aceita = 99;
    r.conecta();
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    espera("desligada", 25);
    assertEquals(5, tentativas.size());
    assertTrue(motivo, motivo.startsWith("Achei a máquina, mas ela recusou"));
    assertTrue(m.relatorio(), m.relatorio().contains("jeito 0 falhou"));
  }

  @Test
  public void pareadaQueNaoAtendeVaiParaABusca() throws Exception {
    aceita = 6;
    BluetoothDevice d = aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC), g = aparelho(BAIXO, "Engraver", BluetoothDevice.DEVICE_TYPE_LE);
    shadowOf(r.adaptador()).setBondedDevices(new java.util.LinkedHashSet<>(java.util.Arrays.asList(g, d)));
    r.conecta();
    assertEquals("ligando", r.estado);
    espera("procurando", 25);
    aparece(d);
    espera("ligada", 10);
    assertEquals(6, tentativas.size());
    assertFalse(tentativas.toString().contains(BAIXO));
  }

  @Test
  public void mudaTentaDeNovo() throws Exception {
    quieta = 1;
    r.conecta();
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    espera("ligada", 25);
    assertEquals(2, tentativas.size());
  }

  /** o que travou a 1.1 de verdade: a TV apareceu primeiro e tinha um botao Conectar */
  @Test
  public void naoOfereceATv() throws Exception {
    r.conecta();
    aparece(comTipo(aparelho("11:22:33:74:84:C1", "58\" Crystal UHD", BluetoothDevice.DEVICE_TYPE_DUAL), 0x08043C));
    aparece(comTipo(aparelho("11:22:33:44:55:01", "Galaxy Buds", BluetoothDevice.DEVICE_TYPE_DUAL), 0x240404));
    aparece(comTipo(aparelho("11:22:33:44:55:02", "Celular da Ana", BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x5A020C));
    assertEquals("procurando", r.estado);
    assertFalse(estados.toString(), estados.toString().contains("achou"));
    ShadowLooper.idleMainLooper(20, java.util.concurrent.TimeUnit.SECONDS); // passa da primeira volta e continua
    assertEquals("procurando", r.estado);
    aparece(comTipo(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x1F00));
    espera("ligada", 10);
    assertFalse(m.relatorio(), m.relatorio().contains("Crystal") || m.relatorio().contains("Ana"));
  }

  @Test
  public void outroNomeSoSeForSemTipo() throws Exception {
    r.conecta();
    aparece(comTipo(aparelho(CLASSICO, "BT-3344", BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x1F00));
    assertEquals("procurando", r.estado);
    assertTrue(estados.contains("achou BT-3344"));
    ShadowLooper.idleMainLooper(60, java.util.concurrent.TimeUnit.SECONDS);
    assertEquals("desligada", r.estado);
    r.escolhe(CLASSICO, "BT-3344");
    espera("ligada", 10);
    r.desliga();
    r.conecta();
    assertEquals("ligando", r.estado);
  }

  /** aparelho sem nome so entra na lista no fim, e some dela se o nome chegar */
  @Test
  public void semNome() throws Exception {
    r.conecta();
    aparece(comTipo(aparelho("11:22:33:44:55:07", null, BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x1F00));
    aparece(comTipo(aparelho("11:22:33:44:55:08", null, BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x08043C));
    assertFalse(estados.toString().contains("achou"));
    ShadowLooper.idleMainLooper(60, java.util.concurrent.TimeUnit.SECONDS);
    assertTrue(estados.toString(), estados.contains("achou Sem nome, final 55:07") && !estados.toString().contains("55:08"));
    r.conecta();
    aparece(comTipo(aparelho(CLASSICO, null, BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x1F00));
    BluetoothDevice d = aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC);
    app.sendBroadcast(new Intent(BluetoothDevice.ACTION_NAME_CHANGED).putExtra(BluetoothDevice.EXTRA_DEVICE, d).putExtra(BluetoothDevice.EXTRA_NAME, "Engraver"));
    ShadowLooper.idleMainLooper();
    espera("ligada", 10);
  }

  @Test
  public void ninguemPorPerto() throws Exception {
    r.conecta();
    aparece(comTipo(aparelho("11:22:33:44:55:66", "Caixa de som", BluetoothDevice.DEVICE_TYPE_CLASSIC), 0x240414));
    ShadowLooper.idleMainLooper(60, java.util.concurrent.TimeUnit.SECONDS);
    assertEquals("desligada", r.estado);
    assertTrue(motivo, motivo.startsWith("Não achei a máquina"));
    assertTrue(m.relatorio(), m.relatorio().contains("1 aparelhos por perto"));
    assertFalse(m.relatorio(), m.relatorio().contains("Caixa"));
  }

  /** a conexao cai com a maquina gravando: nao desiste nunca. Sem nada em andamento, desiste e volta quando a pessoa voltar */
  @Test
  public void naoDesisteComTrabalhoNoMeio() throws Exception {
    r.desiste = 3;
    r.folga = 30;
    r.conecta();
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    espera("ligada", 10);
    m.grava(java.util.Arrays.asList(new Protocolo.Trabalho("x", 0, 0, 8, 2, 100, 40, 1, new byte[2])));
    aceita = 14; // onze recusas seguidas
    tentativas.clear();
    ultimo.close();
    espera("ligando", 5);
    espera("ligada", 25);
    assertEquals(m.relatorio(), 14, tentativas.size());
    assertFalse(estados.toString(), estados.contains("desligada"));
    m.para();
    for (int i = 0; i < 400 && m.ocupado(); i++) Thread.sleep(20);
    assertFalse(m.ocupado());
    aceita = 99;
    tentativas.clear();
    ultimo.close();
    espera("desligada", 20);
    assertTrue("parou de insistir: " + tentativas.size(), tentativas.size() <= 5);
    aceita = 1;
    r.volta(); // a pessoa abriu o aplicativo de novo
    assertFalse(r.estado.equals("desligada"));
    if (r.estado.equals("procurando")) aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    espera("ligada", 10);
    r.desliga();
    r.volta(); // desligou porque quis: fica desligada
    assertEquals("desligada", r.estado);
  }

  /** o aplicativo acabou de abrir com um trabalho esperando: insiste alem das cinco tentativas */
  @Test
  public void insisteQuandoRetoma() throws Exception {
    app.getSharedPreferences("t", 0).edit().putString("mac", CLASSICO).putString("nome", "Engraver").putInt("jeito", 3).commit();
    aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC);
    r.folga = 20;
    aceita = 8;
    m.grava(java.util.Arrays.asList(new Protocolo.Trabalho("x", 0, 0, 8, 2, 100, 40, 1, new byte[2])));
    r.conecta();
    espera("ligada", 25);
    assertEquals(m.relatorio(), 8, tentativas.size());
    assertTrue("comeca pela maneira que deu certo da outra vez: " + tentativas, tentativas.get(0).startsWith("canal1 "));
    assertFalse(estados.toString(), estados.contains("desligada"));
    assertEquals(5, new java.util.HashSet<>(tentativas).size() + 1); // insegura, segura, canal1, canalseguro1: a 0 e a 1 sao iguais
  }

  /** depois de cair duas vezes, volta sempre pela maneira que funcionou */
  @Test
  public void voltaPelaManeiraCerta() throws Exception {
    r.folga = 20;
    aceita = 3; // so a terceira maneira, pareando
    r.conecta();
    aparece(aparelho(CLASSICO, "Engraver", BluetoothDevice.DEVICE_TYPE_CLASSIC));
    espera("ligada", 15);
    for (int volta = 0; volta < 2; volta++) {
      aceita = 3; // duas recusas e depois aceita
      tentativas.clear();
      ultimo.close();
      espera("ligando", 5);
      espera("ligada", 15);
      assertEquals("volta " + volta, "[segura " + CLASSICO + ", segura " + CLASSICO + ", segura " + CLASSICO + "]", tentativas.toString());
    }
  }
}
