package io.github.martiroca99.neuenxifres;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** Els llocs que es poden triar per al giny: tot el Pirineu, les 7 zones nivoclimàtiques (ICGC), els cims i les estacions. */
final class GinyLlocs {
    /** Les zones amb el nom de dades/avui.json i un nom curt per al giny (el sencer no hi cap). */
    static final String[][] ZONES = {
        {"Aran - Franja Nord de la Pallaresa", "Aran – Franja Nord"},
        {"Ribagorçana - Vall Fosca", "Ribagorçana – Vall Fosca"},
        {"Pallaresa", "Pallaresa"},
        {"Perafita - Puigpedrós", "Perafita – Puigpedrós"},
        {"Vessant Nord del Cadí - Moixeró", "Cadí – Moixeró"},
        {"Ter - Freser", "Ter – Freser"},
        {"Prepirineu", "Prepirineu"},
    };

    static final class Lloc {
        final String clau, nom, detall;
        Lloc(String clau, String nom, String detall) { this.clau = clau; this.nom = nom; this.detall = detall; }
    }

    private GinyLlocs() { }

    static String nomCurtZona(String nom) {
        for (String[] z : ZONES) { if (z[0].equals(nom)) { return z[1]; } }
        return nom;
    }

    /** Nom per mostrar d'una clau ("tot", "zona:…", "cim:…", "estacio:…"). */
    static String nom(Context c, String clau) {
        if (GinyDades.TOT.equals(clau)) { return c.getString(R.string.giny_pirineu); }
        if (clau.startsWith("zona:")) { return nomCurtZona(clau.substring(5)); }
        for (Lloc l : llista(c, clau.startsWith("cim:") ? "cims" : "estacions")) { if (l.clau.equals(clau)) { return l.nom; } }
        return "";
    }

    /** Cims o estacions: de l'última llocs.json baixada o, si no n'hi ha, de la llista que porta l'app. */
    static List<Lloc> llista(Context c, String mena) {
        List<Lloc> out = new ArrayList<>();
        JSONObject ll = null;
        try {
            String s = GinyDades.llegeixCopia(c, "llocs.json");
            if (s != null) { ll = new JSONObject(s); }
        } catch (Exception ignored) { }
        try {
            if (ll == null || !ll.has(mena)) { ll = new JSONObject(llegeixRaw(c)); }
            JSONObject o = ll.getJSONObject(mena);
            String pre = "cims".equals(mena) ? "cim:" : "estacio:";
            for (Iterator<String> it = o.keys(); it.hasNext(); ) {
                String id = it.next();
                JSONObject l = o.getJSONObject(id);
                String detall = l.has("alt") ? GinyDades.nf(c, l.getInt("alt"), 0) + "\u00a0m · " + nomCurtZona(l.optString("zona")) : nomCurtZona(l.optString("zona"));
                out.add(new Lloc(pre + id, l.getString("nom"), detall));
            }
        } catch (Exception ignored) { }
        return out;
    }

    private static String llegeixRaw(Context c) throws java.io.IOException {
        try (InputStream in = c.getResources().openRawResource(R.raw.giny_llocs)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); }
            return new String(b.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
