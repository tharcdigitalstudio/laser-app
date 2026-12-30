package com.zirtuno.laser;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/** A tela: uma pagina que vem dentro do aplicativo, sem internet. */
public final class Tela extends Activity implements Nucleo.Tela, SensorEventListener {
  private static final int PEDE = 7, RADIO = 8, IMAGEM = 9, SALVA = 10, COPIA = 11, AVISOS = 12;
  private Nucleo n;
  private final java.util.List<String[]> recados = new java.util.ArrayList<>();
  private FrameLayout raiz;
  private WebView web;
  private volatile boolean pronta;
  private String margens = "{\"cima\":0,\"baixo\":0}";
  private boolean querLigar;
  private float bx, by, ux, uy;
  private byte[] paraSalvar;
  private boolean frente;
  private long quando;

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    n = Nucleo.de(this);
    n.mostra(this);
    raiz = new FrameLayout(this);
    raiz.setBackgroundColor(getColor(R.color.fundo));
    setContentView(raiz);
    if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
    raiz.setOnApplyWindowInsetsListener(this::encaixa);
    barras();
    monta();
    gravando(n.gravando && n.acesa);
    if (b == null) compartilhada(getIntent());
  }

  @Override
  protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    compartilhada(i);
  }

  /** uma imagem mandada de outro aplicativo vira um cartao novo */
  private void compartilhada(Intent i) {
    if (i == null) return;
    if (i.getBooleanExtra("andamento", false)) {
      i.removeExtra("andamento");
      espera("andamento", "{}"); // tocou na notificacao: mostra a gravacao
    }
    Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : null;
    if (Intent.ACTION_SEND.equals(i.getAction())) u = Build.VERSION.SDK_INT >= 33 ? i.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class) : velho(i);
    if (u != null) traz(u, true);
  }

  @SuppressWarnings("deprecation")
  private static Uri velho(Intent i) {
    return i.getParcelableExtra(Intent.EXTRA_STREAM);
  }

  /** abre fora da tela, que imagem grande demora */
  private void traz(Uri u, boolean novo) {
    new Thread(
            () -> {
              try {
                n.arquivos.abre(u);
                espera("arquivo", "{\"n\":" + n.arquivos.quantos() + ",\"novo\":" + novo + "}");
              } catch (IOException | RuntimeException | OutOfMemoryError e) {
                n.comandos.motor.anota("imagem: " + e);
                espera("falhou", "{\"porque\":\"Não consegui abrir esse arquivo. Tente PNG, JPG, SVG ou PDF.\"}");
              }
            },
            "imagem")
        .start();
  }

  /** a pagina pode ainda estar abrindo: guarda o recado ate ela responder */
  private void espera(String tipo, String json) {
    raiz.post(
        () -> {
          if (pronta) recebe(tipo, json);
          else recados.add(new String[] {tipo, json});
        });
  }

  @SuppressLint("SetJavaScriptEnabled")
  private void monta() {
    pronta = false;
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.fundo));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHapticFeedbackEnabled(true);
    web.setOnLongClickListener(v -> !(web.getHitTestResult().getType() == WebView.HitTestResult.EDIT_TEXT_TYPE));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    s.setMediaPlaybackRequiresUserGesture(false); // o som de terminar
    s.setSupportZoom(false);
    web.addJavascriptInterface(new Ponte(), "Dj6");
    web.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true; // nada sai daqui
          }

          @Override
          public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            raiz.removeView(web);
            web.destroy();
            monta();
            return true;
          }
        });
    raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    web.loadUrl("file:///android_asset/app/index.html");
  }

  final class Ponte {
    @JavascriptInterface
    public String chama(String nome, String json) {
      return n.comandos.chama(nome, json);
    }
  }

  // ---- da maquina para a pagina ----

  @Override
  public void recebe(String tipo, String json) {
    if (!pronta) return;
    raiz.post(
        () -> {
          if (web != null) web.evaluateJavascript("recebe('" + tipo + "'," + json + ")", null);
        });
  }

  @Override
  public void gravando(boolean sim) {
    if (sim) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  }

  @Override
  public boolean naFrente() {
    return frente;
  }

  // ---- da pagina para o Android ----

  @Override
  public String trata(String nome, JSONObject d) throws JSONException {
    switch (nome) {
      case "inicio":
        JSONObject r = new JSONObject();
        r.put("versao", getString(R.string.versao)).put("android", Build.VERSION.RELEASE).put("aparelho", Build.MODEL);
        r.put("escuro", escuro()).put("margens", new JSONObject(margens));
        r.put("guardado", n.pref.getString("guardado", null)).put("engraver", temEngraver());
        if (!n.comandos.maquina().isEmpty()) r.put("maquina", new JSONObject(n.comandos.maquina()));
        JSONObject meio = n.comandos.meio();
        if (meio != null) r.put("meio", meio);
        return r.put("energia", energia()).toString();
      case "energia": // o que no celular pode atrapalhar uma gravacao com a tela apagada
        return energia().toString();
      case "libera":
        raiz.post(() -> libera(d.optString("o")));
        return "";
      case "pronto":
        pronta = true;
        boolean ligar = d.optBoolean("liga", true);
        raiz.post(
            () -> {
              n.radio.muda();
              if (n.radio.estado.equals("desligada") && ligar && n.radio.conhece() && n.radio.pode()) conecta();
              for (String[] q : recados) recebe(q[0], q[1]);
              recados.clear();
            });
        return "";
      case "guarda":
        n.pref.edit().putString("guardado", d.getString("v")).apply();
        return "";
      case "conecta":
        raiz.post(this::conecta);
        return "";
      case "liga":
        String mac = d.getString("mac"), quem = d.getString("nome");
        raiz.post(() -> n.radio.escolhe(mac, quem));
        return "";
      case "desliga":
        raiz.post(n.radio::desliga);
        return "";
      case "esquece":
        raiz.post(n.radio::esquece);
        return "";
      case "vibra":
        String t = d.optString("t");
        raiz.post(() -> web.performHapticFeedback(t.equals("tique") ? HapticFeedbackConstants.CLOCK_TICK : Build.VERSION.SDK_INT < 30 ? HapticFeedbackConstants.LONG_PRESS : t.equals("erro") ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.CONFIRM));
        return "";
      case "engraver": // a tela do Android onde fica o botao Forcar parada
        raiz.post(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", ENGRAVER, null))));
        return "";
      case "escolhe":
        String de = d.optString("de");
        raiz.post(() -> pede(de.equals("galeria") ? Arquivos.galeria() : Arquivos.arquivo(), IMAGEM));
        return "";
      case "exporta":
        paraSalvar = d.has("b64") ? java.util.Base64.getDecoder().decode(d.getString("b64")) : d.getString("texto").getBytes(java.nio.charset.StandardCharsets.UTF_8);
        String nomeCopia = d.getString("nome"), tipoCopia = d.optString("tipo", "application/json");
        raiz.post(() -> pede(Arquivos.salva(nomeCopia, tipoCopia), SALVA));
        return "";
      case "manda":
        Uri u = n.arquivos.vitrine(d.getString("nome"), d.getString("b64"));
        if (u == null) return "{\"erro\":\"sem espaco\"}";
        String tipoFoto = d.optString("tipo", "image/jpeg");
        raiz.post(
            () -> {
              Intent s = new Intent(Intent.ACTION_SEND).setType(tipoFoto).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              s.setClipData(ClipData.newRawUri("", u));
              try {
                startActivity(Intent.createChooser(s, null));
              } catch (RuntimeException e) {
                n.comandos.motor.anota("enviar: " + e);
              }
            });
        return "{}";
      case "importa":
        raiz.post(() -> pede(Arquivos.copia(), COPIA));
        return "";
      case "avisos":
        if (Build.VERSION.SDK_INT >= 33) raiz.post(() -> requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, AVISOS));
        return "";
      case "tema":
        boolean esc = d.getBoolean("escuro");
        raiz.post(() -> pinta(esc));
        return "";
      case "copia":
        String texto = d.getString("texto");
        raiz.post(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Zirtuno Laser", texto)));
        return "{\"ok\":true}";
      default:
        return "";
    }
  }

  private JSONObject energia() throws JSONException {
    PowerManager p = getSystemService(PowerManager.class);
    boolean avisos = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    return new JSONObject().put("livre", p.isIgnoringBatteryOptimizations(getPackageName())).put("economia", p.isPowerSaveMode()).put("avisos", avisos);
  }

  /** abre a janela do Android que libera o aplicativo, ou a tela da economia de energia */
  @SuppressLint("BatteryLife")
  private void libera(String o) {
    Uri eu = Uri.fromParts("package", getPackageName(), null);
    Intent[] quais =
        o.equals("economia")
            ? new Intent[] {new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS), new Intent(Intent.ACTION_POWER_USAGE_SUMMARY), new Intent(Settings.ACTION_SETTINGS)}
            : new Intent[] {new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, eu), new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, eu)};
    for (Intent i : quais) {
      try {
        startActivity(i);
        return;
      } catch (RuntimeException e) {
        n.comandos.motor.anota("energia: " + e);
      }
    }
  }

  private static final String ENGRAVER = "com.yscoco.sculpture"; // o aplicativo da fabrica, que segura a maquina se ficar aberto

  private boolean temEngraver() {
    try {
      getPackageManager().getPackageInfo(ENGRAVER, 0);
      return true;
    } catch (PackageManager.NameNotFoundException e) {
      return false;
    }
  }

  private void pede(Intent i, int c) {
    try {
      startActivityForResult(i, c);
    } catch (RuntimeException e) {
      n.comandos.motor.anota("escolher: " + e);
      recebe("falhou", "{\"porque\":\"Este celular não abriu a escolha de arquivos.\"}");
    }
  }

  private void voltouArquivo(int c, Uri u) {
    if (c == IMAGEM) {
      traz(u, false);
      return;
    }
    byte[] t = paraSalvar;
    paraSalvar = null;
    new Thread(
            () -> {
              try {
                if (c == SALVA) n.arquivos.escreve(u, t == null ? new byte[0] : t);
                else n.arquivos.leTexto(u);
                espera(c == SALVA ? "contou" : "copia", c == SALVA ? "{\"texto\":\"Arquivo salvo.\"}" : "{}");
              } catch (IOException | RuntimeException e) {
                n.comandos.motor.anota("copia: " + e);
                espera("falhou", "{\"porque\":\"Não deu certo com esse arquivo.\"}");
              }
            },
            "copia")
        .start();
  }

  // ---- bluetooth ----

  private void conecta() {
    if (n.radio.adaptador() == null) {
      n.radio.procura();
      return;
    }
    if (!n.radio.pode()) {
      querLigar = true;
      requestPermissions(Radio.permissoes(), PEDE);
      return;
    }
    if (!n.radio.adaptador().isEnabled()) {
      try {
        startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), RADIO);
      } catch (RuntimeException e) {
        n.ligacao("desligada", "", "Ligue o Bluetooth do celular.");
      }
      return;
    }
    n.radio.conecta();
  }

  @Override
  public void onRequestPermissionsResult(int c, String[] p, int[] r) {
    super.onRequestPermissionsResult(c, p, r);
    if (c != PEDE || !querLigar) return;
    querLigar = false;
    if (n.radio.pode()) {
      conecta();
      return;
    }
    n.ligacao("desligada", "", "Sem a permissão de aparelhos próximos, o aplicativo não fala com a máquina.");
    if (r.length > 0 && !shouldShowRequestPermissionRationale(p[0])) startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
  }

  @Override
  protected void onActivityResult(int c, int r, Intent i) {
    super.onActivityResult(c, r, i);
    if ((c == IMAGEM || c == SALVA || c == COPIA) && r == RESULT_OK && i != null && i.getData() != null) voltouArquivo(c, i.getData());
    if (c != RADIO) return;
    if (r == RESULT_OK) conecta();
    else n.ligacao("desligada", "", "Ligue o Bluetooth do celular.");
  }

  // ---- tela cheia, tema, teclado ----

  private WindowInsets encaixa(View v, WindowInsets w) {
    float k = getResources().getDisplayMetrics().density;
    int cima, baixo, teclado;
    if (Build.VERSION.SDK_INT >= 30) {
      Insets b = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
      cima = b.top;
      baixo = b.bottom;
      teclado = w.getInsets(WindowInsets.Type.ime()).bottom;
    } else {
      cima = baixo = teclado = 0;
    }
    raiz.setPadding(0, 0, 0, teclado);
    margens = String.format(Locale.ROOT, "{\"cima\":%.1f,\"baixo\":%.1f}", cima / k, teclado > 0 ? 0 : baixo / k);
    recebe("margens", margens);
    return w;
  }

  private boolean escuro() {
    return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
  }

  private boolean pintado = true;

  /** o tema e do aplicativo: as barras do Android acompanham */
  private void pinta(boolean esc) {
    pintado = esc;
    int cor = esc ? 0xFF090A0B : 0xFFECEEF1;
    raiz.setBackgroundColor(cor);
    if (web != null) web.setBackgroundColor(cor);
    barras();
  }

  private void barras() {
    if (Build.VERSION.SDK_INT < 30) return;
    WindowInsetsController c = getWindow().getInsetsController();
    int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
    if (c != null) c.setSystemBarsAppearance(pintado ? 0 : m, m);
  }

  @Override
  public void onConfigurationChanged(Configuration c) {
    super.onConfigurationChanged(c);
    recebe("tema", "{\"escuro\":" + escuro() + "}");
  }

  @SuppressWarnings("deprecation")
  @Override
  public void onBackPressed() {
    if (web == null) return;
    web.evaluateJavascript(
        "volta()",
        r -> {
          if (r == null || !r.contains("sim")) moveTaskToBack(true);
        });
  }

  // ---- vida ----

  @Override
  protected void onStart() {
    super.onStart();
    n.mostra(this);
  }

  @Override
  protected void onResume() {
    super.onResume();
    frente = true;
    if (web != null) web.onResume();
    if (pronta) {
      n.radio.volta();
      try {
        recebe("energia", energia().toString());
      } catch (JSONException e) {
        // fica com o que ja sabia
      }
    }
    SensorManager m = getSystemService(SensorManager.class);
    Sensor s = m.getDefaultSensor(Sensor.TYPE_GRAVITY);
    if (s == null) s = m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
    if (s != null) m.registerListener(this, s, 33000);
    bx = Float.NaN;
  }

  @Override
  protected void onPause() {
    frente = false;
    getSystemService(SensorManager.class).unregisterListener(this);
    super.onPause();
  }

  @Override
  protected void onStop() {
    n.escondida();
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    n.esconde(this);
    pronta = false;
    raiz.removeAllViews();
    if (web != null) web.destroy();
    web = null;
    super.onDestroy();
  }

  /** Inclinar o celular move a luz sobre o metal. A posicao de repouso se ajusta devagar ao jeito de segurar. */
  @Override
  public void onSensorChanged(SensorEvent e) {
    float x = e.values[0] / 9.81f, y = (e.values[1] - e.values[2] * .6f) / 9.81f;
    if (Float.isNaN(bx)) {
      bx = x;
      by = y;
    }
    bx += (x - bx) * .012f;
    by += (y - by) * .012f;
    float a = lim((x - bx) * -2.4f), b = lim((y - by) * -2.4f);
    long t = e.timestamp / 1000000;
    if (n.gravando || t - quando < 30 || Math.abs(a - ux) + Math.abs(b - uy) < .02f) return;
    quando = t;
    ux = a;
    uy = b;
    recebe("inclina", String.format(Locale.ROOT, "{\"x\":%.3f,\"y\":%.3f}", a, b));
  }

  private static float lim(float v) {
    return Math.max(-1, Math.min(1, v));
  }

  @Override
  public void onAccuracyChanged(Sensor s, int a) {}
}
