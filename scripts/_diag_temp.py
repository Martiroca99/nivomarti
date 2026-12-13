import sys, numpy as np, collections
sys.path.insert(0, 'scripts')
import modis_diari as md
g = dict(np.load(md.F_GRAELLA)); pal = md.paleta(md.PALETA)
inv = collections.defaultdict(list)
for rgb, v in pal.items(): inv[v].append(rgb)
print('no vistos colors:', inv[-1])
for d in sys.argv[1:]:
    m = md.mosaic('MODIS_Aqua_NDSI_Snow_Cover', d, g, pal)
    v = m.ravel()[g['px']]; ha = g['ha']
    print('==', d, 'vist %.0f%%' % (100*ha[v>=0].sum()/ha.sum()))
    for f0 in range(0, 22, 3):
        s = (g['franja'] >= f0) & (g['franja'] < f0+3)
        vis = s & (v >= 0)
        if ha[s].sum() == 0: continue
        h = np.histogram(v[vis], bins=[0,10,20,30,40,50,60,70,80,90,101], weights=ha[vis])[0]
        print('  %d-%d m: vist %3.0f%%  neu %3.0f%%  hist NDSI %s' % (1000+f0*100, 1300+f0*100, 100*ha[vis].sum()/ha[s].sum(),
              100*ha[vis & (v>=40)].sum()/max(ha[vis].sum(),1), (100*h/max(h.sum(),1)).round().astype(int).tolist()))
