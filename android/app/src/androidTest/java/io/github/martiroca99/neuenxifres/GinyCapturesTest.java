package io.github.martiroca99.neuenxifres;

import android.app.Activity;
import android.app.Instrumentation;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * No és una prova de comportament: pinta el giny de veritat (RemoteViews d'Android) a totes les mides, llocs i idiomes
 * amb les dades del dia i en desa les imatges, per mirar-les abans de publicar (workflow giny-captures.yml).
 */
@RunWith(AndroidJUnit4.class)
public class GinyCapturesTest {
    private static final String[] LLOCS = {"tot", "zona:Aran - Franja Nord de la Pallaresa", "zona:Ter - Freser", "cim:pica-estats", "cim:vulturo", "estacio:baqueira", "sense"};
    // amplada x alçada en dp i disposició
    private static final int[][] MIDES = {{320, 170, R.layout.giny_gran}, {250, 160, R.layout.giny_gran}, {300, 150, R.layout.giny_baix}, {330, 78, R.layout.giny_baix}, {150, 78, R.layout.giny_petit}, {150, 160, R.layout.giny_petit}};

    @Test
    public void captures() throws Exception {
        Instrumentation ins = InstrumentationRegistry.getInstrumentation();
        Context prova = ins.getContext(), app = ins.getTargetContext();
        String avui = asset(prova, "avui.json"), llocs = asset(prova, "llocs.json");
        File dir = new File(app.getFilesDir(), "captures");
        dir.mkdirs();
        for (String idioma : new String[] {"ca", "es", "en"}) {
            Configuration cf = new Configuration(app.getResources().getConfiguration());
            cf.setLocale(new Locale(idioma, "en".equals(idioma) ? "GB" : "ES"));
            final Context c = app.createConfigurationContext(cf);
            float d = c.getResources().getDisplayMetrics().density;
            int marge = Math.round(16 * d);
            for (String lloc : LLOCS) {
                GinyDades.Vista v = "sense".equals(lloc) ? GinyDades.vista(c, "cim:pica-estats", null, null) : GinyDades.vista(c, lloc, avui, llocs);
                int ample = 0, alt = marge;
                for (int[] m : MIDES) { ample = Math.max(ample, Math.round(m[0] * d)); alt += Math.round(m[1] * d) + marge; }
                Bitmap full = Bitmap.createBitmap(ample + 2 * marge, alt, Bitmap.Config.ARGB_8888);
                Canvas cv = new Canvas(full);
                Paint fons = new Paint();
                fons.setShader(new LinearGradient(0, 0, full.getWidth(), full.getHeight(), 0xFF5E7A6A, 0xFFC9B79C, Shader.TileMode.CLAMP));
                cv.drawRect(0, 0, full.getWidth(), full.getHeight(), fons);      // com un fons de pantalla
                int y = marge;
                for (int[] m : MIDES) {
                    final int w = Math.round(m[0] * d), h = Math.round(m[1] * d), lay = m[2];
                    final View[] vista = new View[1];
                    ins.runOnMainSync(() -> {
                        RemoteViews rv = GinyNeu.pinta(c, lay, v, null);
                        FrameLayout pare = new FrameLayout(c);
                        View vv = rv.apply(c, pare);
                        vv.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
                        vv.layout(0, 0, w, h);
                        vista[0] = vv;
                    });
                    final Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                    ins.runOnMainSync(() -> vista[0].draw(new Canvas(b)));
                    cv.drawBitmap(b, marge, y, null);
                    y += h + marge;
                }
                String nom = idioma + "_" + lloc.replaceAll("[^a-z]+", "-") + ".png";
                try (FileOutputStream o = new FileOutputStream(new File(dir, nom))) { full.compress(Bitmap.CompressFormat.PNG, 100, o); }
            }
        }
        // La pantalla «Tria el teu racó», tal com surt (captura de pantalla real)
        GinyNeu.desaLloc(app, 4242, "cim:pica-estats");
        Intent i = new Intent(app, GinyTriaActivity.class);
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 4242);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity a = ins.startActivitySync(i);
        ins.waitForIdleSync();
        SystemClock.sleep(1500);
        Bitmap s = ins.getUiAutomation().takeScreenshot();
        try (FileOutputStream o = new FileOutputStream(new File(dir, "tria.png"))) { s.compress(Bitmap.CompressFormat.PNG, 100, o); }
        a.finish();
    }

    private static String asset(Context c, String nom) throws java.io.IOException {
        try (InputStream in = c.getAssets().open(nom)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); }
            return new String(b.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
