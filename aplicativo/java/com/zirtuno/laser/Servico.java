package com.zirtuno.laser;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Mantem a maquina ligada ao celular com a tela apagada ou outro aplicativo na frente: vive da conexao ate desligar.
 * Gravando, segura tambem o processador acordado e, se o Android fechar tudo no meio, volta sozinho e retoma.
 */
public final class Servico extends Service {
  private static final String CANAL = "gravacao", PRONTA = "pronta", PARAR = "parar", DESLIGAR = "desligar";
  private static volatile Servico vivo;
  private PowerManager.WakeLock acordado;
  private final Handler mao = new Handler(Looper.getMainLooper());
  private boolean marcado, comecou;

  /** Se o servico ainda nem comecou, ele mesmo ve que nao ha mais o que proteger e sai. */
  static void encerra() {
    Servico s = vivo;
    if (s != null && s.comecou) s.stopSelf();
  }

  /** acabou de gravar, mas a maquina continua ligada */
  static void sossega() {
    Servico s = vivo;
    if (s == null) return;
    s.solta();
    atualiza();
  }

  /** com o celular no bolso: toca quando a maquina acaba */
  static void pronta(Context c, String titulo, boolean inteiro) {
    NotificationManager m = c.getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel(PRONTA, "Gravação pronta", NotificationManager.IMPORTANCE_HIGH));
    PendingIntent abre = PendingIntent.getActivity(c, 2, new Intent(c, Tela.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("andamento", true), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    m.notify(2, new Notification.Builder(c, PRONTA).setSmallIcon(R.drawable.marca).setContentTitle(inteiro ? "Gravação pronta" : "A gravação parou").setContentText(inteiro ? "Terminou: " + titulo + "." : "O progresso está guardado. Toque para continuar.").setAutoCancel(true).setContentIntent(abre).build());
  }

  static void atualiza() {
    Servico s = vivo;
    if (s == null || s.marcado) return;
    s.marcado = true;
    s.mao.postDelayed(
        () -> {
          s.marcado = false;
          if (vivo == s && s.comecou) s.getSystemService(NotificationManager.class).notify(1, s.aviso());
        },
        900);
  }

  @Override
  public void onCreate() {
    super.onCreate();
    vivo = this;
    NotificationChannel c = new NotificationChannel(CANAL, "Máquina ligada", NotificationManager.IMPORTANCE_LOW);
    c.setShowBadge(false);
    getSystemService(NotificationManager.class).createNotificationChannel(c);
    acordado = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "zirtuno:gravacao");
    acordado.setReferenceCounted(false);
  }

  private void solta() {
    if (acordado != null && acordado.isHeld()) acordado.release();
  }

  @Override
  public int onStartCommand(Intent i, int f, int id) {
    Nucleo n = Nucleo.de(this);
    if (i != null && PARAR.equals(i.getAction())) {
      n.comandos.motor.para();
      return START_NOT_STICKY;
    }
    if (i != null && DESLIGAR.equals(i.getAction())) {
      n.radio.desliga();
      return START_NOT_STICKY;
    }
    boolean voltou = i == null && !n.gravando; // o Android fechou o aplicativo no meio e trouxe o servico de volta
    try {
      if (Build.VERSION.SDK_INT >= 29) startForeground(1, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
      else startForeground(1, aviso());
      comecou = true;
    } catch (RuntimeException e) {
      n.comandos.motor.anota("servico: " + e);
      // sem protecao, nao se religa um laser: avisa e deixa para a pessoa
      if (voltou && n.comandos.ficouNoMeio()) pronta(this, "", false);
      stopSelf();
      return START_NOT_STICKY;
    }
    // com a tela aberta quem decide e ela: so confere, e pergunta
    if (voltou && !n.temTela() && n.radio.conhece() && n.radio.pode() && n.comandos.retomaSozinho()) {
      n.comandos.motor.anota("o Android tinha fechado o aplicativo: volta sozinho");
      n.radio.conecta();
      atualiza();
    }
    if (n.gravando) {
      acordado.acquire(6 * 60 * 60 * 1000L);
      return START_STICKY;
    }
    if (!n.ligada) stopSelf();
    return START_NOT_STICKY;
  }

  /** fecharam o aplicativo na lista de recentes: gravando, continua; parado, solta a maquina */
  @Override
  public void onTaskRemoved(Intent i) {
    Nucleo.de(this).fechada();
    super.onTaskRemoved(i);
  }

  private Notification aviso() {
    Nucleo n = Nucleo.de(this);
    int m = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    PendingIntent abre = PendingIntent.getActivity(this, 0, new Intent(this, Tela.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("andamento", true), m);
    boolean g = n.gravando;
    PendingIntent acao = PendingIntent.getService(this, g ? 1 : 3, new Intent(this, Servico.class).setAction(g ? PARAR : DESLIGAR), m);
    Notification.Builder b =
        new Notification.Builder(this, CANAL)
            .setSmallIcon(R.drawable.marca)
            .setContentTitle(g ? "Gravando " + n.titulo.toLowerCase(java.util.Locale.ROOT) + " · " + n.porcento + "%" : n.radio.estado.equals("ligada") ? "DJ6 conectada" : "Reconectando com a DJ6")
            .setContentText(g ? n.texto : "Pronta para gravar")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abre)
            .addAction(new Notification.Action.Builder(null, g ? "Parar" : "Desconectar", acao).build());
    if (g) b.setProgress(100, n.porcento, false);
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
    return b.build();
  }

  @Override
  public void onDestroy() {
    vivo = null;
    solta();
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent i) {
    return null;
  }
}
