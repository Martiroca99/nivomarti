package io.github.martiroca99.neuenxifres;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Giny (widget) «La neu d'avui» de la pantalla d'inici: la neu d'avui del teu racó (o de tot el Pirineu).
 * Es refà cada 3 hores (giny_info.xml), en posar-lo i en canviar-ne el lloc. Tocar-lo obre la seva pàgina a l'app.
 * Tres disposicions: petita (estreta), baixa i ampla (4x1) i gran (3x2 o més, des de 160 dp d'alçada).
 */
public class GinyNeu extends AppWidgetProvider {
    static final String PREFS = "giny";
    private static final ExecutorService FIL = Executors.newSingleThreadExecutor();

    static String lloc(Context c, int id) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("lloc_" + id, GinyDades.TOT);
    }

    static void desaLloc(Context c, int id, String lloc) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("lloc_" + id, lloc).apply();
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        // goAsync: el sistema espera que acabi la baixada (uns segons) abans de deixar dormir l'app
        final PendingResult pr = goAsync();
        final Context app = c.getApplicationContext();
        FIL.execute(() -> {
            try { refes(app, ids, true); } finally { pr.finish(); }
        });
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle opcions) {
        // canvi de mida: es repinta amb la còpia desada
        final PendingResult pr = goAsync();
        final Context app = c.getApplicationContext();
        FIL.execute(() -> {
            try { refes(app, new int[] {id}, false); } finally { pr.finish(); }
        });
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        for (int id : ids) { e.remove("lloc_" + id); }
        e.apply();
    }

    /** Baixa les dades (si xarxa) i pinta els ginys, fora del fil principal. */
    static void refesAsincron(Context c, int[] ids, boolean xarxa) {
        final Context app = c.getApplicationContext();
        FIL.execute(() -> refes(app, ids, xarxa));
    }

    static void refesTots(Context c, boolean xarxa) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, GinyNeu.class));
        if (ids.length > 0) { refesAsincron(c, ids, xarxa); }
    }

    static void refes(Context c, int[] ids, boolean xarxa) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        boolean calenLlocs = false;
        for (int id : ids) { calenLlocs |= GinyDades.calenLlocs(lloc(c, id)); }
        String avui = xarxa ? GinyDades.baixa(c, "avui.json") : GinyDades.llegeixCopia(c, "avui.json");
        if (avui == null && !xarxa) { avui = GinyDades.baixa(c, "avui.json"); }
        String llocs = null;
        if (calenLlocs) {
            llocs = xarxa ? GinyDades.baixa(c, "llocs.json") : GinyDades.llegeixCopia(c, "llocs.json");
            if (llocs == null && !xarxa) { llocs = GinyDades.baixa(c, "llocs.json"); }
        }
        for (int id : ids) {
            GinyDades.Vista v = GinyDades.vista(c, lloc(c, id), avui, llocs);
            m.updateAppWidget(id, vistes(c, m, id, v));
        }
    }

    // ---------- Pintar ----------

    static RemoteViews vistes(Context c, AppWidgetManager m, int id, GinyDades.Vista v) {
        PendingIntent obre = obre(c, id, v.url);
        if (Build.VERSION.SDK_INT >= 31) {
            // Android 12 o més: el telèfon tria la disposició que hi cap a cada mida
            Map<SizeF, RemoteViews> mides = new HashMap<>();
            mides.put(new SizeF(100f, 40f), pinta(c, R.layout.giny_petit, v, obre));
            mides.put(new SizeF(200f, 40f), pinta(c, R.layout.giny_baix, v, obre));
            mides.put(new SizeF(170f, 160f), pinta(c, R.layout.giny_gran, v, obre));
            return new RemoteViews(mides);
        }
        Bundle o = m.getAppWidgetOptions(id);
        int amp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        int alt = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110);
        return pinta(c, disposicio(amp, alt), v, obre);
    }

    /** La disposició que cap en una mida (dp), la mateixa tria que fa Android 12 amb el mapa de mides. */
    static int disposicio(int ampDp, int altDp) {
        if (ampDp >= 170 && altDp >= 160) { return R.layout.giny_gran; }
        if (ampDp >= 200) { return R.layout.giny_baix; }
        return R.layout.giny_petit;
    }

    static RemoteViews pinta(Context c, int layout, GinyDades.Vista v, PendingIntent obre) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), layout);
        rv.setTextViewText(R.id.g_nom, v.nom);
        rv.setTextViewText(R.id.g_valor, v.valor);
        // En una sola línia, la data va davant perquè no quedi tallada en pantalles estretes.
        boolean dataDavant = layout == R.layout.giny_petit && !v.dataCurta.isEmpty();
        rv.setTextViewText(R.id.g_sub, dataDavant ? v.dataCurta + " · " + v.sub : v.sub);
        rv.setTextColor(R.id.g_sub, v.colorSub);
        if (layout == R.layout.giny_baix) { rv.setTextViewText(R.id.g_linia, v.img); }
        if (layout == R.layout.giny_gran) {
            rv.setTextViewText(R.id.g_linia, v.linia);
            rv.setViewVisibility(R.id.g_linia, v.linia.isEmpty() ? View.GONE : View.VISIBLE);
            rv.setTextViewText(R.id.g_img, v.img);
            rv.setTextViewText(R.id.g_conf, v.conf);
            rv.setViewVisibility(R.id.g_conf, v.colorConf != 0 ? View.VISIBLE : View.GONE);
        }
        if (v.colorConf != 0) {
            rv.setViewVisibility(R.id.g_punt, View.VISIBLE);
            rv.setInt(R.id.g_punt, "setColorFilter", v.colorConf);
        } else {
            rv.setViewVisibility(R.id.g_punt, View.GONE);
        }
        String desc = v.nom + ": " + v.valor.replace('\u00a0', ' ') + " " + v.sub + ". " + (v.linia.isEmpty() ? "" : v.linia + ". ") + v.img + (v.conf.isEmpty() ? "" : ", " + v.conf);
        rv.setContentDescription(android.R.id.background, desc);
        if (obre != null) { rv.setOnClickPendingIntent(android.R.id.background, obre); }
        return rv;
    }

    /** Obre la pàgina del lloc dins l'app (la mateixa activitat que la icona, amb l'adreça). */
    static PendingIntent obre(Context c, int id, String url) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.setClass(c, LauncherActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
