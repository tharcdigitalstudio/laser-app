package com.zirtuno.laser;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.app.NotificationManager;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.ComponentName;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Looper;
import android.view.WindowManager;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowWebView;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {35})
public class TelaTest {
  static JSONObject trabalho() throws Exception {
    JSONObject p = new JSONObject().put("nome", "Símbolo").put("x", 10).put("y", 10).put("w", 16).put("h", 4).put("pot", 100).put("vel", 40).put("passadas", 1).put("dados", Base64.getEncoder().encodeToString(new byte[8]));
    return new JSONObject().put("titulo", "Frente").put("partes", new JSONArray().put(p));
  }

  @Test
  public void vidaInteira() throws Exception {
    Application app = RuntimeEnvironment.getApplication();
    ActivityController<Tela> c = Robolectric.buildActivity(Tela.class).setup();
    Tela t = c.get();
    Nucleo n = Nucleo.de(app);
    // a pagina certa, sem sair do aplicativo
    android.view.ViewGroup raiz = (android.view.ViewGroup) ((android.view.ViewGroup) t.findViewById(android.R.id.content)).getChildAt(0);
    android.webkit.WebView w = (android.webkit.WebView) raiz.getChildAt(0);
    ShadowWebView s = shadowOf(w);
    assertEquals("file:///android_asset/app/index.html", s.getLastLoadedUrl());
    JSONObject ini = new JSONObject(n.comandos.chama("inicio", "{}"));
    assertTrue(ini.has("margens") && ini.has("escuro") && ini.getString("versao").length() > 2);
    n.comandos.chama("guarda", "{\"v\":\"{\\\"v\\\":1}\"}");
    assertEquals("{\"v\":1}", new JSONObject(n.comandos.chama("inicio", "")).getString("guardado"));
    n.comandos.chama("pronto", "{}");
    ShadowLooper.idleMainLooper();
    assertTrue(s.getLastEvaluatedJavascript().contains("recebe('ligacao'"));
    // conectar pede a permissao antes de tudo
    n.comandos.chama("conecta", "{}");
    ShadowLooper.idleMainLooper();
    assertNotNull("pediu permissao", shadowOf(t).getLastRequestedPermission());
    shadowOf(app).grantPermissions(Radio.permissoes());
    t.onRequestPermissionsResult(7, Radio.permissoes(), new int[Radio.permissoes().length]);
    ShadowLooper.idleMainLooper();
    BluetoothAdapter a = n.radio.adaptador();
    if (a != null && !a.isEnabled()) {
      Intent i = shadowOf(t).getNextStartedActivity();
      assertEquals(BluetoothAdapter.ACTION_REQUEST_ENABLE, i.getAction());
      shadowOf(a).setEnabled(true);
      t.onActivityResult(8, -1, null);
      ShadowLooper.idleMainLooper();
    }
    assertEquals("procurando", n.radio.estado);
    // acha e tenta ligar
    if (a != null) {
      BluetoothDevice d = a.getRemoteDevice("AA:BB:CC:00:0A:6B");
      shadowOf(d).setName("Engraver-000A6B");
      app.sendBroadcast(new Intent(BluetoothDevice.ACTION_FOUND).putExtra(BluetoothDevice.EXTRA_DEVICE, d));
      ShadowLooper.idleMainLooper();
      assertTrue("ligando ou ligada: " + n.radio.estado, !n.radio.estado.equals("procurando"));
    }
    n.comandos.chama("desliga", "{}"); // daqui para a frente, so os recados que interessam
    ShadowLooper.idleMainLooper();
    // escolher imagem: o SVG chega inteiro, e um arquivo ruim vira aviso
    n.comandos.chama("escolhe", "{\"de\":\"arquivo\"}");
    ShadowLooper.idleMainLooper();
    Intent esc = shadowOf(t).getNextStartedActivity();
    assertEquals(Intent.ACTION_OPEN_DOCUMENT, esc.getAction());
    android.net.Uri us = android.net.Uri.parse("content://teste/logo.svg"), ur = android.net.Uri.parse("content://teste/ruim.png"), up = android.net.Uri.parse("content://teste/foto.png");
    byte[] svg = "<svg xmlns='http://www.w3.org/2000/svg'/>".getBytes("UTF-8");
    shadowOf(app.getContentResolver()).registerInputStream(us, new java.io.ByteArrayInputStream(svg));
    t.onActivityResult(9, -1, new Intent().setData(us));
    JSONObject arq = null;
    for (int i = 0; i < 100 && arq == null; i++) {
      Thread.sleep(20);
      ShadowLooper.idleMainLooper();
      String q = n.comandos.chama("pega", "{\"i\":0}");
      if (!q.isEmpty()) arq = new JSONObject(q);
    }
    assertEquals("svg", arq.getString("tipo"));
    assertEquals("logo.svg", arq.getString("nome"));
    assertArrayEquals(svg, Base64.getDecoder().decode(arq.getString("b64")));
    ShadowLooper.idleMainLooper();
    assertTrue(s.getLastEvaluatedJavascript(), s.getLastEvaluatedJavascript().contains("recebe('arquivo',{\"n\":1,\"novo\":false})"));
    n.comandos.chama("escolhe", "{\"de\":\"galeria\"}");
    ShadowLooper.idleMainLooper();
    assertEquals("image/*", shadowOf(t).getNextStartedActivity().getType());
    // imagem mandada de outro aplicativo
    shadowOf(app.getContentResolver()).registerInputStream(us, new java.io.ByteArrayInputStream(svg));
    t.onNewIntent(new Intent(Intent.ACTION_SEND).setType("image/svg+xml").putExtra(Intent.EXTRA_STREAM, us));
    for (int i = 0; i < 100 && !s.getLastEvaluatedJavascript().contains("\"novo\":true"); i++) {
      Thread.sleep(20);
      ShadowLooper.idleMainLooper();
    }
    assertTrue(s.getLastEvaluatedJavascript().contains("\"novo\":true"));
    // guardar, ler, listar, apagar; nome de fora da pasta nao passa
    String b64 = Base64.getEncoder().encodeToString(new byte[] {1, 2, 3});
    n.comandos.chama("guardaArquivo", "{\"id\":\"abc1\",\"b64\":\"" + b64 + "\"}");
    assertEquals(b64, new JSONObject(n.comandos.chama("leArquivo", "{\"id\":\"abc1\"}")).getString("b64"));
    assertTrue(n.comandos.chama("arquivos", "{}").contains("abc1"));
    assertEquals("", n.comandos.chama("leArquivo", "{\"id\":\"../shared_prefs/zirtuno.xml\"}"));
    n.comandos.chama("apagaArquivo", "{\"id\":\"abc1\"}");
    assertFalse(n.comandos.chama("arquivos", "{}").contains("abc1"));
    // copia de seguranca
    n.comandos.chama("exporta", "{\"nome\":\"a.json\",\"texto\":\"oi\"}");
    ShadowLooper.idleMainLooper();
    assertEquals(Intent.ACTION_CREATE_DOCUMENT, shadowOf(t).getNextStartedActivity().getAction());
    java.io.ByteArrayOutputStream fora = new java.io.ByteArrayOutputStream();
    shadowOf(app.getContentResolver()).registerOutputStream(up, fora);
    t.onActivityResult(10, -1, new Intent().setData(up));
    for (int i = 0; i < 100 && fora.size() == 0; i++) Thread.sleep(20);
    assertEquals("oi", fora.toString("UTF-8"));
    // imagem salva com o tipo certo
    n.comandos.chama("exporta", "{\"nome\":\"a.png\",\"tipo\":\"image/png\",\"b64\":\"AQID\"}");
    ShadowLooper.idleMainLooper();
    assertEquals("image/png", shadowOf(t).getNextStartedActivity().getType());
    java.io.ByteArrayOutputStream fora2 = new java.io.ByteArrayOutputStream();
    shadowOf(app.getContentResolver()).registerOutputStream(ur, fora2);
    t.onActivityResult(10, -1, new Intent().setData(ur));
    for (int i = 0; i < 100 && fora2.size() < 3; i++) Thread.sleep(20);
    assertArrayEquals(new byte[] {1, 2, 3}, fora2.toByteArray());
    // letra do celular, letra falsa e cartao exportado
    byte[] ttf = new byte[64];
    ttf[1] = 1;
    android.net.Uri ul = android.net.Uri.parse("content://teste/letra.ttf"), uf = android.net.Uri.parse("content://teste/falsa.otf"), uj = android.net.Uri.parse("content://teste/cartao.json");
    shadowOf(app.getContentResolver()).registerInputStream(ul, new java.io.ByteArrayInputStream(ttf));
    n.arquivos.abre(ul);
    JSONObject le = new JSONObject(n.comandos.chama("pega", "{\"i\":0}"));
    assertEquals("fonte", le.getString("tipo"));
    assertArrayEquals(ttf, Base64.getDecoder().decode(le.getString("b64")));
    shadowOf(app.getContentResolver()).registerInputStream(uf, new java.io.ByteArrayInputStream("nao sou letra".getBytes("UTF-8")));
    try {
      n.arquivos.abre(uf);
      fail("aceitou letra falsa");
    } catch (java.io.IOException e) {
      // certo
    }
    shadowOf(app.getContentResolver()).registerInputStream(uj, new java.io.ByteArrayInputStream("{}".getBytes("UTF-8")));
    n.arquivos.abre(uj);
    assertEquals("json", new JSONObject(n.comandos.chama("pega", "{\"i\":0}")).getString("tipo"));
    // enviar: a imagem vai por um endereco que so le aquela pasta
    assertEquals("{}", n.comandos.chama("manda", "{\"nome\":\"meu-cartao.jpg\",\"b64\":\"" + b64 + "\"}"));
    ShadowLooper.idleMainLooper();
    Intent ch = shadowOf(t).getNextStartedActivity();
    assertEquals(Intent.ACTION_CHOOSER, ch.getAction());
    Intent env = ch.getParcelableExtra(Intent.EXTRA_INTENT);
    android.net.Uri foto = env.getParcelableExtra(Intent.EXTRA_STREAM);
    assertEquals("content://com.zirtuno.laser.vitrine/meu-cartao.jpg", foto.toString());
    assertTrue((env.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
    Vitrine vit = Robolectric.setupContentProvider(Vitrine.class, "com.zirtuno.laser.vitrine");
    try (java.io.InputStream e = new android.os.ParcelFileDescriptor.AutoCloseInputStream(vit.openFile(foto, "r"))) {
      assertArrayEquals(new byte[] {1, 2, 3}, e.readAllBytes());
    }
    assertEquals(1, vit.query(foto, null, null, null, null).getCount());
    for (String mau : new String[] {"../shared_prefs/zirtuno.xml", "..%2Fshared_prefs%2Fzirtuno.xml", "outra.jpg", "a/b.jpg"})
      try {
        vit.openFile(android.net.Uri.parse("content://com.zirtuno.laser.vitrine/" + mau), "r");
        fail("abriu " + mau);
      } catch (java.io.FileNotFoundException e) {
        // certo
      }
    try {
      vit.openFile(foto, "rw");
      fail("deixou escrever");
    } catch (java.io.FileNotFoundException e) {
      // certo
    }
    assertTrue(n.comandos.chama("manda", "{\"nome\":\"../x.jpg\",\"b64\":\"" + b64 + "\"}").contains("erro"));
    n.comandos.chama("tema", "{\"escuro\":false}");
    ShadowLooper.idleMainLooper();
    // gravar liga o servico e segura a tela; parar solta
    n.comandos.chama("grava", trabalho().put("volta", new JSONObject().put("o", new JSONObject().put("face", "f"))).toString());
    ShadowLooper.idleMainLooper();
    assertTrue(n.gravando);
    JSONObject meio = new JSONObject(n.comandos.chama("inicio", "{}")).getJSONObject("meio");
    assertTrue(meio.toString(), meio.getBoolean("vivo") && meio.getBoolean("rodando") && meio.getJSONObject("volta").getJSONObject("o").getString("face").equals("f"));
    assertTrue("tela acesa", (t.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0);
    android.os.PowerManager pm = app.getSystemService(android.os.PowerManager.class);
    Intent sv = shadowOf(app).getNextStartedService();
    assertEquals(new ComponentName(app, Servico.class), sv.getComponent());
    Servico serv = Robolectric.buildService(Servico.class, sv).create().startCommand(0, 1).get();
    assertNotNull("notificacao", shadowOf(serv).getLastForegroundNotification());
    n.progresso("Símbolo · 40%", 40);
    ShadowLooper.idleMainLooper(2, java.util.concurrent.TimeUnit.SECONDS);
    assertEquals(1, shadowOf(app.getSystemService(NotificationManager.class)).size());
    serv.onStartCommand(new Intent(app, Servico.class).setAction("parar"), 0, 2);
    for (int i = 0; i < 100 && n.gravando; i++) {
      Thread.sleep(20);
      ShadowLooper.idleMainLooper();
    }
    ShadowLooper.idleMainLooper();
    assertFalse("parou", n.gravando);
    assertTrue("servico sai", shadowOf(serv).isStoppedBySelf());
    assertEquals(0, t.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    serv.onDestroy();
    // o que pode atrapalhar com a tela apagada: diz e abre a janela certa do Android
    while (shadowOf(t).getNextStartedActivity() != null) {}
    JSONObject en = new JSONObject(n.comandos.chama("energia", "{}"));
    assertTrue(en.toString(), !en.getBoolean("livre") && !en.getBoolean("economia"));
    n.comandos.chama("libera", "{\"o\":\"bateria\"}");
    ShadowLooper.idleMainLooper();
    Intent lib = shadowOf(t).getNextStartedActivity();
    assertEquals(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, lib.getAction());
    assertEquals("package:com.zirtuno.laser", lib.getData().toString());
    n.comandos.chama("libera", "{\"o\":\"economia\"}");
    ShadowLooper.idleMainLooper();
    assertEquals(android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS, shadowOf(t).getNextStartedActivity().getAction());
    // parou no meio: fica guardado ate descartar
    meio = new JSONObject(n.comandos.chama("meio", "{}"));
    assertTrue(meio.toString(), !meio.getBoolean("vivo") && !meio.getBoolean("rodando") && meio.getString("porque").equals("parou"));
    n.comandos.chama("descarta", "{}");
    assertEquals("null", n.comandos.chama("meio", "{}"));
    // terminou: com a gravacao a vista, so ela; sem ela a vista, avisa e o toque leva para la
    NotificationManager nm = app.getSystemService(NotificationManager.class);
    nm.cancelAll();
    for (boolean vendo : new boolean[] {true, false}) {
      n.comecou("Frente", new JSONObject().put("avisa", true));
      ShadowLooper.idleMainLooper();
      n.comandos.chama("vendo", new JSONObject().put("sim", vendo).toString());
      n.terminou(true, "");
      ShadowLooper.idleMainLooper();
      assertEquals("vendo " + vendo, vendo, shadowOf(nm).getNotification(2) == null);
    }
    android.app.Notification pronta = shadowOf(nm).getNotification(2);
    assertEquals("Gravação pronta", String.valueOf(pronta.extras.getCharSequence(android.app.Notification.EXTRA_TITLE)));
    Intent toque = shadowOf(pronta.contentIntent).getSavedIntent();
    assertTrue(toque.getBooleanExtra("andamento", false));
    t.onNewIntent(toque);
    ShadowLooper.idleMainLooper();
    assertTrue(s.getLastEvaluatedJavascript(), s.getLastEvaluatedJavascript().contains("recebe('andamento'"));
    // tema, voltar, sair e entrar
    Configuration q = new Configuration(t.getResources().getConfiguration());
    q.uiMode = Configuration.UI_MODE_NIGHT_YES;
    t.onConfigurationChanged(q);
    t.onBackPressed();
    n.comandos.chama("vibra", "{\"t\":\"tique\"}");
    n.comandos.chama("vibra", "{\"t\":\"erro\"}");
    n.comandos.chama("copia", "{\"texto\":\"oi\"}");
    ShadowLooper.idleMainLooper();
    assertEquals("oi", app.getSystemService(android.content.ClipboardManager.class).getPrimaryClip().getItemAt(0).getText().toString());
    assertTrue(n.comandos.chama("relatorio", "{}").contains("bluetooth"));
    n.pref.edit().putString("mac", "AA:BB:CC:00:0A:6B").apply();
    assertTrue(n.radio.conhece());
    n.comandos.chama("esquece", "{}");
    ShadowLooper.idleMainLooper();
    assertFalse("esqueceu", n.radio.conhece());
    n.comandos.chama("desliga", "{}");
    ShadowLooper.idleMainLooper();
    assertEquals("desligada", n.radio.estado);
    c.pause().stop().restart().start().resume();
    c.pause().stop().destroy();
    n.paraTela("andou", "{}"); // sem tela, nao pode quebrar
    java.lang.reflect.Field f = Nucleo.class.getDeclaredField("unico");
    f.setAccessible(true);
    f.set(null, null);
  }
}
