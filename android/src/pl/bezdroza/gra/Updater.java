package pl.bezdroza.gra;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

/** Pobiera pliki gry z GitHuba. Każdy plik ma sumę SHA-256; wersja włącza się dopiero, gdy wszystkie się zgadzają. */
final class Updater {
    interface Source { InputStream open(String path) throws IOException; }
    interface Progress { void at(double part); }

    private static final long MAX = 60L * 1024 * 1024;
    private final File dir;
    private final String base;
    private final Source builtIn;

    Updater(File dir, String base, Source builtIn) { this.dir = dir; this.base = base; this.builtIn = builtIn; dir.mkdirs(); }

    /** Katalog pobranej wersji albo null, gdy obowiązuje wersja wbudowana w aplikację. */
    File active() {
        try {
            File d = new File(dir, "game-" + Integer.parseInt(text(new File(dir, "current")).trim()));
            if (!new File(d, "version.json").isFile()) return null;
            int mine = build(text(new File(d, "version.json"))), in = build(new String(all(builtIn.open("version.json")), StandardCharsets.UTF_8));
            return mine > in ? d : null;
        } catch (Exception e) { return null; }
    }

    /** Wołane przed startem gry. Dwa nieudane starty pobranej wersji i wracamy do wbudowanej. */
    void starting() {
        if (active() == null) return;
        File f = new File(dir, "tries"); int n = 0;
        try { n = Integer.parseInt(text(f).trim()); } catch (Exception ignored) { }
        if (n >= 2) { new File(dir, "current").delete(); f.delete(); return; }
        try { write(f, String.valueOf(n + 1)); } catch (IOException ignored) { }
    }

    void started() { new File(dir, "tries").delete(); }

    InputStream open(String path) throws IOException {
        if (!safe(path)) throw new FileNotFoundException(path);
        File d = active();
        return d != null ? new FileInputStream(new File(d, path)) : builtIn.open(path);
    }

    String manifest() throws IOException { return new String(all(get("version.json")), StandardCharsets.UTF_8); }

    void install(Progress p) throws Exception {
        String raw = manifest(); JSONObject m = new JSONObject(raw); JSONArray files = m.getJSONArray("files");
        int build = m.getInt("build"); long total = 0, done = 0;
        for (int i = 0; i < files.length(); i++) total += files.getJSONObject(i).getLong("size");
        if (total <= 0 || total > MAX) throw new IOException("Zły rozmiar aktualizacji");
        File cur = active(), tmp = new File(dir, "tmp"), out = new File(dir, "game-" + build);
        wipe(tmp); if (!tmp.mkdirs()) throw new IOException("Brak miejsca w pamięci");
        for (int i = 0; i < files.length(); i++) {
            JSONObject f = files.getJSONObject(i); String path = f.getString("path"), sum = f.getString("sha256"); long size = f.getLong("size");
            if (!safe(path)) throw new IOException("Zła ścieżka: " + path);
            File to = new File(tmp, path); to.getParentFile().mkdirs();
            if (!reuse(cur, path, sum, to)) {                       // niezmienione pliki kopiujemy z telefonu
                String got; InputStream in = get(path);
                try { got = copy(in, to, size, p, done, total); } finally { in.close(); }
                if (!got.equalsIgnoreCase(sum)) throw new IOException("Plik uszkodzony: " + path);
            }
            done += size; p.at((double) done / total);
        }
        write(new File(tmp, "version.json"), raw);
        if (out.exists()) wipe(out);
        if (!tmp.renameTo(out)) throw new IOException("Nie można zapisać aktualizacji");
        File next = new File(dir, "current.new"); write(next, String.valueOf(build));
        if (!next.renameTo(new File(dir, "current"))) throw new IOException("Nie można włączyć aktualizacji");
        started();
        File[] old = dir.listFiles();
        if (old != null) for (File o : old) if (o.getName().startsWith("game-") && !o.equals(out)) wipe(o);
    }

    private boolean reuse(File cur, String path, String sum, File to) {
        try {
            InputStream in = cur != null ? new FileInputStream(new File(cur, path)) : builtIn.open(path);
            try { if (copy(in, to, MAX, null, 0, 1).equalsIgnoreCase(sum)) return true; } finally { in.close(); }
        } catch (Exception ignored) { }
        to.delete(); return false;
    }

    private InputStream get(String path) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        c.setConnectTimeout(12000); c.setReadTimeout(20000); c.setUseCaches(false); c.setRequestProperty("Cache-Control", "no-cache");
        int code = c.getResponseCode();
        if (code != 200) { c.disconnect(); throw new IOException("GitHub odpowiedział kodem " + code); }
        return c.getInputStream();
    }

    static boolean safe(String p) { return p.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*(/[A-Za-z0-9_-][A-Za-z0-9._-]*)*"); }
    static int build(String json) throws Exception { return new JSONObject(json).getInt("build"); }

    private static String copy(InputStream in, File to, long max, Progress p, long done, long total) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256"); byte[] b = new byte[32768]; long n = 0; int r;
        OutputStream o = new FileOutputStream(to);
        try {
            while ((r = in.read(b)) > 0) { n += r; if (n > max) throw new IOException("Plik większy, niż powinien"); d.update(b, 0, r); o.write(b, 0, r); if (p != null) p.at((double) (done + n) / total); }
        } finally { o.close(); }
        StringBuilder s = new StringBuilder(); for (byte x : d.digest()) s.append(String.format("%02x", x)); return s.toString();
    }

    private static byte[] all(InputStream in) throws IOException {
        try { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int r; while ((r = in.read(b)) > 0) { o.write(b, 0, r); if (o.size() > 1 << 20) throw new IOException("Za duży plik"); } return o.toByteArray(); } finally { in.close(); }
    }
    private static String text(File f) throws IOException { return new String(all(new FileInputStream(f)), StandardCharsets.UTF_8); }
    private static void write(File f, String s) throws IOException { FileOutputStream o = new FileOutputStream(f); try { o.write(s.getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); } finally { o.close(); } }
    private static void wipe(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) wipe(x); f.delete(); }
}
