using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using Microsoft.Win32;

namespace DotLab;

/* Thema der Oberflaeche ("light" oder "dark"): die Weboberflaeche meldet es ueber die Bruecke ({cmd:'theme', value}), die Exe merkt es in theme.txt im
   Datenordner (wie lang.txt). Ohne gemerktes Thema gilt das Windows-Thema. Farben wie die Tokens in style.css (:root und :root[data-theme="dark"]). */
static class ThemeStore
{
    static string FilePath => Path.Combine(AppCtx.DataDir, "theme.txt");
    public static readonly Color PaperLight = Color.FromArgb(0xef, 0xea, 0xe0), InkLight = Color.FromArgb(0x14, 0x12, 0x10);
    public static readonly Color PaperDark = Color.FromArgb(0x12, 0x11, 0x10), InkDark = Color.FromArgb(0xef, 0xea, 0xe0);

    public static bool Dark()
    {
        string t = "";
        try { if (File.Exists(FilePath)) t = File.ReadAllText(FilePath).Trim(); } catch { }
        if (t == "dark") return true; if (t == "light") return false;   // ausdruecklich gewaehlt
        // "auto-dark" / "auto-light": die Oberflaeche folgt dem Windows-Thema, also auch das Startbild (das gemerkte gilt nur, wenn Windows nichts liefert)
        try { using var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"); if (k?.GetValue("AppsUseLightTheme") is int v) return v == 0; } catch { }
        return t == "auto-dark";
    }
    public static void Set(string? v, bool auto = false)
    {
        if (v != "light" && v != "dark") return;
        try { Directory.CreateDirectory(AppCtx.DataDir); File.WriteAllText(FilePath, auto ? "auto-" + v : v); } catch { }
    }
    public static Color Paper(bool dark) => dark ? PaperDark : PaperLight;
    public static Color Ink(bool dark) => dark ? InkDark : InkLight;
}

/* Natives Startbild: Papierfarbe, mittig das Motten-Zeichen, darunter der Schriftzug. Liegt vom ersten sichtbaren Moment an ueber der WebView,
   bis die Seite ihr eigenes (gleich aussehendes) Startbild zeigt. Masse in 96-dpi-Einheiten: Zeichen 88 breit, Mitte 18 ueber der Fenstermitte, Schriftzug darunter. */
sealed class SplashPanel : Panel
{
    public const float MarkWidth = 88f, MarkLift = 18f, TextGap = 22f, TextSize = 22f, LetterSpacing = -0.045f, DotsGap = 18f;
    readonly bool dark;
    static PrivateFontCollection? fonts;
    static FontFamily? display;

    public SplashPanel(bool dark)
    {
        this.dark = dark;
        Dock = DockStyle.Fill;
        BackColor = ThemeStore.Paper(dark);
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
        TabStop = false;
    }

    static FontFamily? Display()
    {
        if (display != null) return display;
        try
        {
            var f = Path.Combine(AppContext.BaseDirectory, "web", "pm-display.ttf");
            if (File.Exists(f)) { fonts = new PrivateFontCollection(); fonts.AddFontFile(f); display = fonts.Families[0]; }
        }
        catch { }
        return display;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(ThemeStore.Paper(dark));
        g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        float k = DeviceDpi / 96f, w = MarkWidth * k, s = w / MothMark.W, h = MothMark.H * s;
        float cx = ClientSize.Width / 2f, cy = ClientSize.Height / 2f - MarkLift * k;
        float ox = cx - w / 2f - MothMark.X * s, oy = cy - h / 2f - MothMark.Y * s;
        PointF[] Pts(float[] a) { var p = new PointF[a.Length / 2]; for (int i = 0; i < p.Length; i++) p[i] = new PointF(ox + a[2 * i] * s, oy + a[2 * i + 1] * s); return p; }
        using var ink = new SolidBrush(ThemeStore.Ink(dark)); using var paper = new SolidBrush(ThemeStore.Paper(dark));
        using (var wings = new GraphicsPath(FillMode.Winding)) { foreach (var p in MothMark.Wings) { wings.StartFigure(); wings.AddPolygon(Pts(p)); } g.FillPath(ink, wings); }
        foreach (var p in MothMark.Holes) g.FillPolygon(paper, Pts(p));
        foreach (var p in MothMark.Body) g.FillPolygon(ink, Pts(p));
        using (var pen = new Pen(ThemeStore.Ink(dark), MothMark.AntennaWidth * s) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            foreach (var p in MothMark.Antennae) g.DrawLines(pen, Pts(p));
        var fam = Display();
        using var font = fam != null ? new Font(fam, TextSize * k, FontStyle.Bold, GraphicsUnit.Pixel) : new Font("Segoe UI Semibold", TextSize * k, FontStyle.Regular, GraphicsUnit.Pixel);
        // Schriftzug wie in der Seite (index.html, #pmSplashWord): GROSSBUCHSTABEN, 22 px, Zeichenabstand -0.045 em, Zeilenhoehe 22 px, mittig zur Fensterbreite.
        // GDI+ kennt keinen Zeichenabstand: Buchstabe fuer Buchstabe, Vorschub = Breite des Paars minus Breite des Folgebuchstabens (enthaelt die Unterschneidung), dazu der Abstand.
        const string word = "PEPPERMOTH";
        var fmt = new StringFormat(StringFormat.GenericTypographic) { FormatFlags = StringFormatFlags.MeasureTrailingSpaces | StringFormatFlags.NoWrap };
        float W(string t) => g.MeasureString(t, font, int.MaxValue, fmt).Width;
        float ls = LetterSpacing * TextSize * k, total = 0; var adv = new float[word.Length];
        for (int i = 0; i < word.Length; i++) { adv[i] = (i + 1 < word.Length ? W(word.Substring(i, 2)) - W(word.Substring(i + 1, 1)) : W(word.Substring(i, 1))) + ls; total += adv[i]; }
        float lineTop = cy + h / 2f + TextGap * k, lineH = TextSize * k, cell = font.FontFamily.GetCellAscent(font.Style) + font.FontFamily.GetCellDescent(font.Style), em = font.FontFamily.GetEmHeight(font.Style);
        float cellPx = cell / em * font.Size, y = lineTop + (lineH - cellPx) / 2f, x = cx - total / 2f;   // halber Zeilenabstand oben, wie CSS bei line-height 22 px
        for (int i = 0; i < word.Length; i++) { g.DrawString(word[i].ToString(), font, ink, x, y, fmt); x += adv[i]; }
        // Punktzeile wie #pmSplashDots: 12 Punkte zu 3 px, Abstand 4 px, 18 px unter dem Schriftzug; der erste in Akzentfarbe, die anderen blass (16 % Tinte, auf 2/3 verkleinert)
        float dTop = lineTop + lineH + DotsGap * k, dSize = 3f * k, dStep = 7f * k, rowW = 12 * 3f * k + 11 * 4f * k, dx = cx - rowW / 2f;
        using var accent = new SolidBrush(Color.FromArgb(0xff, 0x3b, 0x1f)); using var faint = new SolidBrush(Color.FromArgb(41, ThemeStore.Ink(dark)));
        for (int i = 0; i < 12; i++)
        {
            float sc = i == 0 ? 1f : .66f, d = dSize * sc, off = (dSize - d) / 2f;
            g.FillEllipse(i == 0 ? accent : faint, dx + i * dStep + off, dTop + off, d, d);
        }
    }
}
