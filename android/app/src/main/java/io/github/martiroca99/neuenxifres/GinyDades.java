package io.github.martiroca99.neuenxifres;

import android.content.Context;
import android.content.res.Resources;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Les dades del giny: els mateixos fitxers diaris que la web (dades/avui.json i dades/llocs.json, sense Earth Engine)
 * i les mateixes regles, perquè la xifra del giny sigui sempre la mateixa que la de la web (una sola veritat):
 *  - Tot el Pirineu: els km² de neu, la posició entre temporades i el % de l'habitual d'avui.json, en aquest ordre, com el resum de la portada.
 *  - Zona: el % del terreny nevat i la cota (només si hi ha almenys un 2 % de neu i avui.json la dóna), com el racó.
 *  - Cim o estació: el pct de llocs.json, com la seva fitxa i el racó.
 *  - Confiança: la regla de comu.js (window.confianca) i widget.html.
 */
final class GinyDades {
    static final String WEB = "https://laneuenxifres.cat/";
    static final String TOT = "tot";

    /** El que pinta el giny. */
    static final class Vista {
        String nom = "", valor = "", sub = "", linia = "", img = "", dataCurta = "", conf = "", url = WEB;
        int colorSub = 0xFFDFE7F2;
        int colorConf = 0;          // 0: sense punt
        boolean ambDades;
    }

    private GinyDades() { }

    // ---------- Xarxa i còpia desada (si no hi ha cobertura, el giny mostra l'última xifra baixada) ----------

    static String baixa(Context c, String fitxer) {
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(WEB + "dades/" + fitxer).openConnection();
            h.setConnectTimeout(8000);
            h.setReadTimeout(10000);
            h.setUseCaches(false);
            h.setRequestProperty("Cache-Control", "no-cache");
            try {
                if (h.getResponseCode() != 200) { return llegeixCopia(c, fitxer); }
                String s = llegeix(h.getInputStream());
                new JSONObject(s);                      // només es desa si és JSON bo
                desa(c, fitxer, s);
                return s;
            } finally {
                h.disconnect();
            }
        } catch (Exception e) {
            return llegeixCopia(c, fitxer);
        }
    }

    static String llegeixCopia(Context c, String fitxer) {
        File f = new File(c.getFilesDir(), "giny_" + fitxer);
        if (!f.exists()) { return null; }
        try (InputStream in = new FileInputStream(f)) { return llegeix(in); } catch (Exception e) { return null; }
    }

    private static void desa(Context c, String fitxer, String s) {
        File f = new File(c.getFilesDir(), "giny_" + fitxer), tmp = new File(c.getFilesDir(), "giny_" + fitxer + ".tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) {
            o.write(s.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return;
        }
        if (!tmp.renameTo(f)) { tmp.delete(); }
    }

    private static String llegeix(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); }
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    static boolean calenLlocs(String lloc) {
        return lloc.startsWith("cim:") || lloc.startsWith("estacio:");
    }

    /** Mateixos llindars que window.confianca i widget.html. -1 indica visibilitat desconeguda. */
    static int nivellConfianca(int dies, int visible) {
        if (dies > 10 || (visible >= 0 && visible < 50)) { return 2; }
        if (dies > 5 || (visible >= 0 && visible < 70)) { return 1; }
        return 0;
    }

    // ---------- La vista ----------

    static Vista vista(Context c, String lloc, String avuiS, String llocsS) {
        Resources r = c.getResources();
        Vista v = new Vista();
        v.url = WEB + r.getString(R.string.giny_web);
        try {
            JSONObject avui = new JSONObject(avuiS);
            JSONObject zones = avui.getJSONObject("zones");
            String data;
            int visible = -1;
            if (TOT.equals(lloc)) {
                v.nom = r.getString(R.string.giny_pirineu);
                data = avui.getString("data");
                JSONObject z = zones.getJSONObject("Tota l'àrea");
                double km2 = z.getDouble("km2");
                v.valor = nf(c, Math.round(km2), 0) + "\u00a0km²";
                JSONObject p = z.optJSONObject("posicio");      // null si aquell dia no hi ha prou temporades per comparar
                v.sub = p == null ? r.getString(R.string.giny_de_neu)
                        : r.getString(R.string.giny_posicio, ordinal(c, p.getInt("lloc")), String.valueOf(p.getInt("de")));
                if (!avui.isNull("habitual")) {
                    long h = Math.round(avui.getDouble("habitual"));
                    v.colorSub = h == 100 ? 0xFFDFE7F2 : h < 100 ? 0xFFFBBF24 : 0xFF34D399;     // els colors del widget web en fosc
                    v.linia = r.getString(R.string.giny_habitual, (h == 0 && km2 > 0 ? "<\u00a01" : nf(c, h, 0)) + "\u00a0%");
                }
                visible = z.optInt("visible", -1);
            } else if (lloc.startsWith("zona:")) {
                String nom = lloc.substring(5);
                JSONObject nova = nova(avui, "zones", nom);
                JSONObject z = nova != null ? nova : zones.getJSONObject(nom);
                v.nom = GinyLlocs.nomCurtZona(nom);
                v.url += "index.html#zona=" + android.net.Uri.encode(nom);
                data = nova != null ? dataNova(avui, nova) : avui.getString("data");
                double p = z.getDouble("pct_nevat");
                v.valor = nf(c, p, 1) + "\u00a0%";
                v.sub = r.getString(R.string.giny_nevat);
                if (p >= 2 && !z.isNull("cota")) {
                    v.linia = r.getString(R.string.giny_cota, nf(c, Math.round(z.getDouble("cota") / 50.0) * 50, 0));
                }
                visible = z.optInt("visible", -1);
            } else {
                boolean cim = lloc.startsWith("cim:");
                String id = lloc.substring(lloc.indexOf(':') + 1);
                JSONObject ll = new JSONObject(llocsS);
                String grup = cim ? "cims" : "estacions";
                JSONObject o = ll.getJSONObject(grup).getJSONObject(id), nova = nova(ll, grup, id);
                v.nom = o.getString("nom");
                v.url += (cim ? "cims/" : "estacions/") + id + ".html";
                data = nova != null ? dataNova(ll, nova) : ll.getString("data");
                v.valor = nf(c, Math.round((nova != null && nova.has("pct") ? nova : o).getDouble("pct")), 0) + "\u00a0%";
                v.sub = r.getString(cim ? R.string.giny_nevat_cim : R.string.giny_pistes);
                String zona = o.optString("zona");
                JSONObject zn = nova(avui, "zones", zona), z = zn != null ? zn : zones.optJSONObject(zona);
                if (z != null && data.equals(zn != null ? dataNova(avui, zn) : avui.optString("data"))) { visible = z.optInt("visible", -1); }
            }
            v.img = textImatge(c, data);          // la imatge, en una línia a part (sempre sencera)
            v.dataCurta = dataCurta(c, data);
            int n = nivellConfianca(diesDes(data), visible);
            v.conf = r.getString(n == 2 ? R.string.giny_conf_baixa : n == 1 ? R.string.giny_conf_mitjana : R.string.giny_conf_alta);
            v.colorConf = n == 2 ? 0xFFF87171 : n == 1 ? 0xFFFBBF24 : 0xFF4ADE80;
            v.ambDades = true;
        } catch (Exception e) {
            if (v.nom.isEmpty()) { v.nom = TOT.equals(lloc) ? r.getString(R.string.giny_pirineu) : GinyLlocs.nom(c, lloc); }
            v.valor = "–";
            v.sub = r.getString(R.string.giny_sense_dades);
            v.linia = "";
            v.img = r.getString(R.string.giny_obre);
            v.ambDades = false;
        }
        return v;
    }

    /** «Sentinel-2 · imatge del 15 des.» o «Sentinel-2 · imatge d'avui» (comu.js quanImatge). */
    static String textImatge(Context c, String dataIso) {
        Resources r = c.getResources();
        if (diesDes(dataIso) == 0) { return r.getString(R.string.giny_img_avui); }
        return r.getString(R.string.giny_img_data, dataCurta(c, dataIso));
    }

    /** Data explícita al giny petit, vàlida encara que no es pugui actualitzar de matinada. */
    static String dataCurta(Context c, String dataIso) {
        Resources r = c.getResources();
        String[] p = dataIso.split("-");
        String[] mesos = r.getStringArray(R.array.giny_mesos);
        String m = mesos[Integer.parseInt(p[1]) - 1];
        return Integer.parseInt(p[2]) + "\u00a0" + m;
    }

    /**
     * El bloc «est»: les zones i els llocs que tenen una imatge més nova que la de tota l'àrea, només amb els camps que canvien
     * (comu.js llocsVista). Null si aquest no hi és, i aleshores val la xifra de sempre.
     */
    static JSONObject nova(JSONObject dades, String grup, String clau) {
        JSONObject est = dades.optJSONObject("est");
        if (est == null || est.optString("data").compareTo(dades.optString("data")) <= 0) { return null; }
        JSONObject g = est.optJSONObject(grup);
        return g == null ? null : g.optJSONObject(clau);
    }

    /** La data de la seva imatge: la pròpia o, si no en porta, la del bloc. */
    static String dataNova(JSONObject dades, JSONObject nova) {
        String d = nova.optString("data");
        return d.isEmpty() ? dades.optJSONObject("est").optString("data") : d;
    }

    /** Dies entre la data de la imatge i avui a Madrid (com window.diesDes). */
    static int diesDes(String dataIso) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            SimpleDateFormat madrid = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
            madrid.setTimeZone(TimeZone.getTimeZone("Europe/Madrid"));
            long avui = f.parse(madrid.format(new Date())).getTime();
            long d = f.parse(dataIso).getTime();
            return (int) Math.max(0, Math.round((avui - d) / 86400000.0));
        } catch (Exception e) {
            return 0;
        }
    }

    /** «8a», «8.ª», «8th» (comu.js posicioText). */
    static String ordinal(Context c, int n) {
        String idioma = c.getString(R.string.giny_idioma);
        if ("es".equals(idioma)) { return n + ".ª"; }
        if (!"en".equals(idioma)) { return n + "a"; }
        int u = n % 10, d = n % 100;
        return n + (d >= 10 && d <= 20 ? "th" : u == 1 ? "st" : u == 2 ? "nd" : u == 3 ? "rd" : "th");
    }

    /** Xifres com toLocaleString a la web: ca «2.050» i «14,2»; es «2050» i «14,2»; en «2,050» i «14.2». */
    static String nf(Context c, double x, int decimals) {
        String idioma = c.getString(R.string.giny_idioma);
        String s = String.format(Locale.ROOT, "%." + decimals + "f", x);
        String enter = s, dec = "";
        int punt = s.indexOf('.');
        if (punt >= 0) { enter = s.substring(0, punt); dec = s.substring(punt + 1); }
        boolean neg = enter.startsWith("-");
        if (neg) { enter = enter.substring(1); }
        char grup = "en".equals(idioma) ? ',' : '.';
        int minim = "es".equals(idioma) ? 5 : 4;            // el castellà no agrupa els números de 4 xifres
        if (enter.length() >= minim) {
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < enter.length(); i++) {
                if (i > 0 && (enter.length() - i) % 3 == 0) { b.append(grup); }
                b.append(enter.charAt(i));
            }
            enter = b.toString();
        }
        return (neg ? "-" : "") + enter + (dec.isEmpty() ? "" : ("en".equals(idioma) ? "." : ",") + dec);
    }

}
