package com.zirtuno.laser;

import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** As imagens que a pessoa traz e as que ficam guardadas dentro do aplicativo. */
final class Arquivos {
  private static final int LADO = 2200, PESO = 40 * 1024 * 1024; // mais que isso nao aparece na grade do laser

  /** Pronto para a tela: png, jpeg, o texto de um svg, uma letra (fonte) ou um cartao exportado (json). */
  static final class Item {
    final String nome, tipo;
    final byte[] dados;

    Item(String nome, String tipo, byte[] dados) {
      this.nome = nome;
      this.tipo = tipo;
      this.dados = dados;
    }
  }

  private final Context ctx;
  private final File pasta;
  private volatile List<Item> itens = new ArrayList<>();
  volatile String texto = "";

  Arquivos(Context c) {
    ctx = c;
    pasta = new File(c.getFilesDir(), "imagens");
  }

  // ---- o que fica guardado ----

  private File de(String id) {
    if (!id.matches("[A-Za-z0-9-]{1,64}")) throw new IllegalArgumentException("nome de arquivo");
    return new File(pasta, id);
  }

  void guarda(String id, String b64) {
    try {
      Files.createDirectories(pasta.toPath());
      File f = de(id), t = new File(pasta, id + ".novo");
      try (OutputStream o = new FileOutputStream(t)) {
        o.write(Base64.getDecoder().decode(b64));
      }
      if (!t.renameTo(f)) throw new IOException("nao gravou " + id);
    } catch (IOException e) {
      throw new IllegalArgumentException(e.getMessage());
    }
  }

  String le(String id) throws JSONException {
    File f = de(id);
    if (!f.isFile()) return "";
    try {
      return new JSONObject().put("b64", Base64.getEncoder().encodeToString(Files.readAllBytes(f.toPath()))).toString();
    } catch (IOException e) {
      return "";
    }
  }

  void apaga(String id) {
    File f = de(id);
    if (f.isFile() && !f.delete()) f.deleteOnExit();
  }

  String lista() throws JSONException {
    JSONArray a = new JSONArray();
    String[] n = pasta.list();
    if (n != null) for (String s : n) if (!s.endsWith(".novo")) a.put(s);
    return new JSONObject().put("lista", a).toString();
  }

  // ---- o que a pessoa escolhe ----

  static Intent galeria() {
    if (Build.VERSION.SDK_INT >= 33) return new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
    return new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
  }

  static Intent arquivo() {
    return new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"*/*"});
  }

  static Intent copia() {
    return new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);
  }

  static Intent salva(String nome, String tipo) {
    return new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(tipo).addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, nome);
  }

  int quantos() {
    return itens.size();
  }

  String pega(int i) throws JSONException {
    List<Item> l = itens;
    if (i < 0 || i >= l.size()) return "";
    Item t = l.get(i);
    return new JSONObject().put("nome", t.nome).put("tipo", t.tipo).put("b64", Base64.getEncoder().encodeToString(t.dados)).toString();
  }

  private String nomeDe(Uri u) {
    if ("content".equals(u.getScheme()))
      try (Cursor c = ctx.getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
        if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
      } catch (RuntimeException e) {
        // sem nome, segue
      }
    String s = u.getLastPathSegment();
    return s == null ? "" : s;
  }

  private byte[] tudo(Uri u) throws IOException {
    try (InputStream e = ctx.getContentResolver().openInputStream(u)) {
      if (e == null) throw new IOException("nao abriu");
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] b = new byte[65536];
      for (int k; (k = e.read(b)) > 0; ) {
        o.write(b, 0, k);
        if (o.size() > PESO) throw new IOException("grande demais");
      }
      return o.toByteArray();
    }
  }

  void leTexto(Uri u) throws IOException {
    texto = new String(tudo(u), StandardCharsets.UTF_8);
  }

  void escreve(Uri u, byte[] t) throws IOException {
    try (OutputStream o = ctx.getContentResolver().openOutputStream(u, "wt")) {
      if (o == null) throw new IOException("nao abriu");
      o.write(t);
    }
  }

  /** Deixa uma imagem na pasta que outro aplicativo pode ler. As anteriores saem. */
  Uri vitrine(String nome, String b64) {
    if (!Vitrine.vale(nome)) return null;
    File p = Vitrine.pasta(ctx);
    try {
      Files.createDirectories(p.toPath());
      File[] velhas = p.listFiles();
      if (velhas != null) for (File v : velhas) if (v.isFile() && System.currentTimeMillis() - v.lastModified() > 600000 && !v.delete()) v.deleteOnExit();
      Files.write(new File(p, nome).toPath(), Base64.getDecoder().decode(b64));
      return Vitrine.de(ctx.getPackageName(), nome);
    } catch (IOException | IllegalArgumentException e) {
      return null;
    }
  }

  /** letra do celular: TTF, OTF, TTC, WOFF ou WOFF2, pelo comeco do arquivo */
  private static boolean letra(byte[] b) {
    if (b.length < 12) return false;
    int c = (b[0] & 255) << 24 | (b[1] & 255) << 16 | (b[2] & 255) << 8 | b[3] & 255;
    return c == 0x00010000 || c == 0x4F54544F || c == 0x74727565 || c == 0x774F4646 || c == 0x774F4632;
  }

  /** Abre o que veio. O Android le HEIC, WebP e o resto; a tela recebe sempre PNG, JPEG ou SVG. */
  void abre(Uri u) throws IOException {
    String nome = nomeDe(u), tipo = String.valueOf(ctx.getContentResolver().getType(u)).toLowerCase(Locale.ROOT), fim = nome.toLowerCase(Locale.ROOT);
    List<Item> l = new ArrayList<>();
    if (tipo.contains("svg") || fim.endsWith(".svg")) l.add(new Item(nome, "svg", tudo(u)));
    else if (tipo.contains("json") || fim.endsWith(".json")) l.add(new Item(nome, "json", tudo(u)));
    else if (tipo.contains("font") || fim.matches(".*\\.(ttf|otf|woff2?)")) {
      byte[] b = tudo(u);
      if (!letra(b)) throw new IOException("nao e uma letra");
      l.add(new Item(nome, "fonte", b));
    }
    else if (tipo.contains("pdf") || fim.endsWith(".pdf")) paginas(u, nome, l);
    else l.add(imagem(ImageDecoder.createSource(ctx.getContentResolver(), u), nome));
    itens = l;
  }

  static Item imagem(ImageDecoder.Source s, String nome) throws IOException {
    Bitmap b =
        ImageDecoder.decodeBitmap(
            s,
            (d, i, q) -> {
              d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
              int w = i.getSize().getWidth(), h = i.getSize().getHeight(), m = Math.max(w, h);
              if (m > LADO) d.setTargetSize(Math.max(1, w * LADO / m), Math.max(1, h * LADO / m));
            });
    return pronto(b, nome);
  }

  private static Item pronto(Bitmap b, String nome) {
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    boolean vaza = b.hasAlpha() && temVazio(b), pequena = b.getWidth() * (long) b.getHeight() < 900000;
    b.compress(vaza || pequena ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 93, o);
    b.recycle();
    return new Item(nome, vaza || pequena ? "png" : "jpeg", o.toByteArray());
  }

  private static boolean temVazio(Bitmap b) {
    int w = b.getWidth(), h = b.getHeight(), p = Math.max(1, Math.max(w, h) / 400);
    for (int y = 0; y < h; y += p) for (int x = 0; x < w; x += p) if (Color.alpha(b.getPixel(x, y)) < 250) return true;
    return false;
  }

  /** As duas primeiras paginas de um PDF: frente e verso. */
  private void paginas(Uri u, String nome, List<Item> l) throws IOException {
    try (ParcelFileDescriptor p = ctx.getContentResolver().openFileDescriptor(u, "r")) {
      if (p == null) throw new IOException("nao abriu");
      try (PdfRenderer r = new PdfRenderer(p)) {
        for (int i = 0; i < Math.min(2, r.getPageCount()); i++)
          try (PdfRenderer.Page g = r.openPage(i)) {
            float k = (float) LADO / Math.max(g.getWidth(), g.getHeight());
            Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(g.getWidth() * k)), Math.max(1, Math.round(g.getHeight() * k)), Bitmap.Config.ARGB_8888);
            b.eraseColor(Color.WHITE);
            g.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);
            l.add(pronto(b, nome));
          }
      }
    } catch (SecurityException e) {
      throw new IOException("PDF com senha");
    }
    if (l.isEmpty()) throw new IOException("PDF vazio");
  }
}
