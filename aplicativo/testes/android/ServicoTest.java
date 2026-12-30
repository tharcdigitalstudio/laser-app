package com.zirtuno.laser;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.os.PowerManager;
import java.nio.file.Files;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowPowerManager;

/** O servico vive da conexao ate desligar, e um trabalho interrompido volta sozinho so quando deve. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {35})
public class ServicoTest {
  Application app;

  @Before
  public void antes() throws Exception {
    app = RuntimeEnvironment.getApplication();
    morre();
    shadowOf(app).grantPermissions(Radio.permissoes());
    app.getSharedPreferences("zirtuno", 0).edit().putString("mac", "AA:BB:CC:00:0A:6B").putString("nome", "Engraver").commit();
  }

  @After
  public void morre() throws Exception {
    java.lang.reflect.Field f = Nucleo.class.getDeclaredField("unico");
    f.setAccessible(true);
    Nucleo n = (Nucleo) f.get(null);
    if (n != null) {
      n.radio.desliga();
      n.comandos.motor.encerra();
      try {
        Thread.sleep(700); // o processo morreria inteiro: aqui, da tempo ao motor antigo de parar de escrever
      } catch (InterruptedException e) {
        // segue
      }
    }
    f.set(null, null);
  }

  static JSONObject trabalho() throws Exception {
    JSONObject p = new JSONObject().put("nome", "Símbolo").put("x", 10).put("y", 10).put("w", 16).put("h", 4).put("pot", 100).put("vel", 40).put("passadas", 1).put("dados", java.util.Base64.getEncoder().encodeToString(new byte[8]));
    return new JSONObject().put("titulo", "Frente").put("partes", new org.json.JSONArray().put(p));
  }

  static String titulo(Servico s) {
    return String.valueOf(shadowOf(s).getLastForegroundNotification().extras.getCharSequence(Notification.EXTRA_TITLE));
  }

  static String agora(Application app) {
    ShadowLooper.idleMainLooper(2, java.util.concurrent.TimeUnit.SECONDS);
    Notification q = shadowOf(app.getSystemService(android.app.NotificationManager.class)).getNotification(1);
    return q == null ? "" : String.valueOf(q.extras.getCharSequence(Notification.EXTRA_TITLE));
  }

  static boolean acordado() {
    PowerManager.WakeLock w = ShadowPowerManager.getLatestWakeLock();
    return w != null && w.isHeld();
  }

  @Test
  public void vivoDaConexaoAteDesligar() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.radio.estado = "ligada";
    n.ligacao("ligada", "Engraver", "");
    Intent i = shadowOf(app).getNextStartedService();
    assertNotNull("comeca com a conexao, enquanto a tela esta aberta", i);
    Servico s = Robolectric.buildService(Servico.class, i).create().get();
    assertEquals(Service.START_NOT_STICKY, s.onStartCommand(i, 0, 1));
    assertEquals("DJ6 conectada", titulo(s));
    assertFalse("parado, nao gasta bateria", acordado());
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    assertEquals(Service.START_STICKY, s.onStartCommand(shadowOf(app).getNextStartedService(), 0, 2));
    assertTrue("gravando, segura o processador", acordado());
    assertTrue(titulo(s), titulo(s).startsWith("Gravando frente · "));
    n.radio.estado = "ligando";
    n.ligacao("ligando", "Engraver", ""); // caiu no meio
    ShadowLooper.idleMainLooper();
    assertFalse("caiu, mas continua de pe", shadowOf(s).isStoppedBySelf());
    assertTrue(acordado());
    n.ligacao("desligada", "Engraver", "");
    ShadowLooper.idleMainLooper();
    assertFalse("com trabalho no meio nao sai", shadowOf(s).isStoppedBySelf());
    n.radio.estado = "ligada";
    n.ligacao("ligada", "Engraver", "");
    n.comandos.motor.para();
    for (int k = 0; k < 200 && n.gravando; k++) Thread.sleep(10);
    ShadowLooper.idleMainLooper();
    assertFalse("acabou: solta o processador", acordado());
    assertFalse("mas segura a conexao", shadowOf(s).isStoppedBySelf());
    assertEquals("DJ6 conectada", agora(app));
    n.radio.estado = "desligada";
    n.ligacao("desligada", "Engraver", "");
    assertTrue("desligou: sai", shadowOf(s).isStoppedBySelf());
    s.onDestroy();
  }

  /** o Android fecha tudo no meio da gravacao e, segundos depois, recria so o servico */
  @Test
  public void voltaSozinhoSeFoiAgora() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    assertTrue(n.gravando);
    morre();
    Servico s = Robolectric.buildService(Servico.class).create().get();
    assertEquals(Service.START_STICKY, s.onStartCommand(null, 0, 1));
    n = Nucleo.de(app);
    ShadowLooper.idleMainLooper();
    assertTrue("retomou", n.gravando && n.comandos.motor.ocupado());
    assertFalse("e foi atras da maquina", n.radio.estado.equals("desligada"));
    assertTrue(acordado());
    assertTrue(agora(app).startsWith("Gravando frente · "));
    s.onDestroy();
  }

  /** o mesmo, mas ja faz tempo: laser nao liga sem ninguem mandar */
  @Test
  public void naoVoltaSozinhoSeFazTempo() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    morre();
    java.io.File f = new java.io.File(app.getFilesDir(), "meio/ponto.json");
    JSONObject o = new JSONObject(new String(Files.readAllBytes(f.toPath())));
    Files.write(f.toPath(), o.put("quando", o.getLong("quando") - 6 * 60000).toString().getBytes());
    Servico s = Robolectric.buildService(Servico.class).create().get();
    assertEquals(Service.START_NOT_STICKY, s.onStartCommand(null, 0, 1));
    n = Nucleo.de(app);
    assertFalse(n.gravando || n.comandos.motor.ocupado());
    assertTrue("sai sem deixar nada ligado", shadowOf(s).isStoppedBySelf() && !acordado());
    assertTrue("e o progresso continua guardado", new JSONObject(n.comandos.chama("meio", "{}")).getBoolean("rodando"));
    s.onDestroy();
  }

  /** nada guardado: o servico recriado sai na hora */
  @Test
  public void semNadaGuardadoSai() throws Exception {
    Servico s = Robolectric.buildService(Servico.class).create().get();
    assertEquals(Service.START_NOT_STICKY, s.onStartCommand(null, 0, 1));
    assertTrue(shadowOf(s).isStoppedBySelf());
    s.onDestroy();
  }

  /** fechar na lista de recentes: parado, solta a maquina; gravando, continua */
  @Test
  public void fecharNosRecentes() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.radio.estado = "ligada";
    n.ligacao("ligada", "Engraver", "");
    Servico s = Robolectric.buildService(Servico.class).create().get();
    s.onStartCommand(new Intent(app, Servico.class), 0, 1);
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    s.onTaskRemoved(null);
    assertTrue("gravando, continua", n.gravando && !n.radio.estado.equals("desligada"));
    n.comandos.motor.para();
    for (int k = 0; k < 200 && n.gravando; k++) Thread.sleep(10);
    ShadowLooper.idleMainLooper();
    s.onTaskRemoved(null);
    ShadowLooper.idleMainLooper();
    assertEquals("desligada", n.radio.estado);
    assertTrue(shadowOf(s).isStoppedBySelf());
    s.onDestroy();
  }

  /** a pessoa abriu o aplicativo e o Android recriou o servico junto: quem decide e a tela, que pergunta */
  @Test
  public void comATelaAbertaNaoRetomaSozinho() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    morre();
    org.robolectric.android.controller.ActivityController<Tela> c = Robolectric.buildActivity(Tela.class).setup();
    Servico s = Robolectric.buildService(Servico.class).create().get();
    s.onStartCommand(null, 0, 1);
    n = Nucleo.de(app);
    assertFalse(n.gravando || n.comandos.motor.ocupado());
    assertTrue(new JSONObject(n.comandos.chama("inicio", "{}")).getJSONObject("meio").getBoolean("rodando"));
    s.onDestroy();
    c.pause().stop().destroy();
  }

  /** o Android nao deixou o servico ficar de pe: sem protecao, o laser nao volta; avisa */
  @Test
  public void semProtecaoNaoRetoma() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.comandos.chama("grava", trabalho().toString());
    ShadowLooper.idleMainLooper();
    morre();
    Servico s = Robolectric.buildService(Servico.class).create().get();
    shadowOf(s).setThrowInStartForeground(new IllegalStateException("nao pode agora"));
    assertEquals(Service.START_NOT_STICKY, s.onStartCommand(null, 0, 1));
    n = Nucleo.de(app);
    assertFalse(n.gravando || n.comandos.motor.ocupado());
    assertTrue(shadowOf(s).isStoppedBySelf() && !acordado());
    Notification q = shadowOf(app.getSystemService(android.app.NotificationManager.class)).getNotification(2);
    assertEquals("A gravação parou", String.valueOf(q.extras.getCharSequence(Notification.EXTRA_TITLE)));
    s.onDestroy();
  }

  /** gravacao longa com a tela apagada: ao acabar, volta a contar o tempo para soltar a maquina */
  @Test
  public void soltaAMaquinaDepoisDeMuitoTempo() throws Exception {
    Nucleo n = Nucleo.de(app);
    n.radio.estado = "ligada";
    n.ligacao("ligada", "Engraver", "");
    n.comandos.chama("grava", trabalho().toString());
    n.escondida();
    ShadowLooper.idleMainLooper(50, java.util.concurrent.TimeUnit.MINUTES);
    assertTrue("gravando, nao solta", n.ligada && n.gravando);
    n.comandos.motor.para();
    for (int k = 0; k < 200 && n.gravando; k++) Thread.sleep(10);
    ShadowLooper.idleMainLooper();
    assertTrue(n.ligada);
    ShadowLooper.idleMainLooper(50, java.util.concurrent.TimeUnit.MINUTES);
    assertFalse("ninguem olhando ha 40 minutos: solta", n.ligada);
  }
}
