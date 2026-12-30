package com.zirtuno.laser;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Empresta uma imagem pronta ao aplicativo que a pessoa escolher em Enviar. So leitura, e so do que esta na pasta vitrine. */
public final class Vitrine extends ContentProvider {
  static Uri de(String pacote, String nome) {
    return new Uri.Builder().scheme("content").authority(pacote + ".vitrine").appendPath(nome).build();
  }

  static File pasta(android.content.Context c) {
    return new File(c.getCacheDir(), "vitrine");
  }

  static boolean vale(String n) {
    return n.matches("[a-z0-9-]{1,60}\\.(png|jpg)");
  }

  private File arquivo(Uri u) throws FileNotFoundException {
    List<String> p = u.getPathSegments();
    if (p.size() != 1 || !vale(p.get(0))) throw new FileNotFoundException("nome");
    File f = new File(pasta(getContext()), p.get(0));
    if (!f.isFile()) throw new FileNotFoundException("nao existe");
    return f;
  }

  @Override
  public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
    if (!"r".equals(modo)) throw new FileNotFoundException("so leitura");
    return ParcelFileDescriptor.open(arquivo(u), ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override
  public String getType(Uri u) {
    return String.valueOf(u.getLastPathSegment()).endsWith(".png") ? "image/png" : "image/jpeg";
  }

  @Override
  public Cursor query(Uri u, String[] q, String s, String[] a, String o) {
    MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
    try {
      File f = arquivo(u);
      c.addRow(new Object[] {f.getName(), f.length()});
    } catch (FileNotFoundException e) {
      // sem linhas
    }
    return c;
  }

  @Override
  public boolean onCreate() {
    return true;
  }

  @Override
  public Uri insert(Uri u, ContentValues v) {
    throw new UnsupportedOperationException();
  }

  @Override
  public int delete(Uri u, String s, String[] a) {
    throw new UnsupportedOperationException();
  }

  @Override
  public int update(Uri u, ContentValues v, String s, String[] a) {
    throw new UnsupportedOperationException();
  }
}
