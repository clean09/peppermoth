using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace DotLab;

static class Program
{
    // Mit PEPPERMOTH_DATA_DIR (nur fuer Tests) bekommt die Instanz eigene Kennungen und stoert die installierte nicht.
    // Freigabe R2: Die Kennungen behalten bewusst ihre alten Namen. So erkennen sich eine alte DotLab.exe und die neue Peppermoth.exe als dieselbe Instanz
    // (kein doppelter Start, kein zweiter Zugriff auf denselben Datenordner); der Name ist fuer Nutzer nirgends sichtbar.
    static readonly string? CustomDir = string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("PEPPERMOTH_DATA_DIR")) ? null : Path.GetFullPath(Environment.GetEnvironmentVariable("PEPPERMOTH_DATA_DIR")!);
    static readonly string? IsoKey = CustomDir ?? (Hooks.Env("PEPPERMOTH_LOCALAPPDATA") is { } la ? Path.GetFullPath(la) : null);   // Testbau: auch umgelenktes %LOCALAPPDATA% trennt die Kennungen
    static readonly string Suffix = IsoKey == null ? "" : "_" + Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(Encoding.UTF8.GetBytes(IsoKey.ToLowerInvariant())))[..8];
    public static readonly string MutexName = "DotLab_SingleInstance_v3" + Suffix;
    /* Freigabe R4: Pipen gelten rechnerweit (Mutexe nur je Sitzung): ohne Benutzerkennung wuerden sich zwei gleichzeitig angemeldete Windows-Benutzer in die Quere kommen. Gleiche Regel wie Env.UserTag im Setup. */
    static readonly string UserTag = ComputeUserTag();
    static string ComputeUserTag()
    {
        try
        {
            var sid = System.Security.Principal.WindowsIdentity.GetCurrent().User;
            return "_" + Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(Encoding.UTF8.GetBytes(sid == null ? Environment.UserName : sid.Value)))[..8];
        }
        catch { return ""; }
    }
    public static readonly string PipeName = "DotLab_Pipe_v3" + Suffix + UserTag;
    public static string SinceStart() { try { return ((int)(DateTime.Now - System.Diagnostics.Process.GetCurrentProcess().StartTime).TotalMilliseconds).ToString(); } catch { return "?"; } }
    public static string? LaunchFile;   // .dotlab-Datei aus der Befehlszeile

    [STAThread]
    static void Main(string[] args)
    {
        Cultures.Init();
        if (args.Length >= 2 && args[0] == "--apply-update")
        {
            // Stufe 16 U: Uebergabeschritt einer Aktualisierung (laeuft als Kopie aus dem Temp-Ordner, siehe UpdateApply.cs)
            Environment.ExitCode = UpdateApply.RunHelper(args[1]);
            return;
        }
        if (args.Length >= 3 && args[0] == "--update-selftest") { Updater.SelfTest(args[1], args[2]); return; }
        if (args.Length >= 2 && args[0] == "--update-check")
        {
            // diagnostics: Peppermoth.exe --update-check <result.json>  (sucht einmal, schreibt das Ergebnis; ohne Update-Adresse geht keine Anfrage raus)
            Dictionary<string, object?> r;
            try { r = Updater.CheckAsync(0, CancellationToken.None).GetAwaiter().GetResult(); }
            catch (Exception ex) { r = Updater.Fail(0, ex); }
            r["available"] = Updater.Available; r["installed"] = Updater.CurrentVersion;
            File.WriteAllText(args[1], JsonSerializer.Serialize(r));
            return;
        }
        if (args.Length >= 3 && args[0] == "--convert-test")
        {
            // diagnostics: Peppermoth.exe --convert-test <file> <result.json>
            var r = MediaConvert.Convert(args[1], null).GetAwaiter().GetResult();
            File.WriteAllText(args[2], JsonSerializer.Serialize(r));
            return;
        }
        bool wallpaperOnly = args.Any(a => a.Equals("--wallpaper", StringComparison.OrdinalIgnoreCase));
        bool withWallpaper = args.Any(a => a.Equals("--with-wallpaper", StringComparison.OrdinalIgnoreCase));   // nach einer Aktualisierung: lief der Hintergrund vorher, wieder starten
        // eine .dotlab-Datei (Doppelklick, "Oeffnen mit", Befehlszeile) wird an die Oberflaeche weitergereicht
        foreach (var a in args)
            if (!a.StartsWith("--") && a.EndsWith(".dotlab", StringComparison.OrdinalIgnoreCase)) { try { var full = Path.GetFullPath(a); if (File.Exists(full)) { LaunchFile = full; break; } } catch { } }
        if (Hooks.On && args.Length >= 2 && args[0] == "--dump-ui") { DumpUi(args[1]); return; }
        using var mutex = new Mutex(true, MutexName, out bool first);
        if (!first)
        {
            // another instance runs: forward the request and quit
            try
            {
                using var c = new NamedPipeClientStream(".", PipeName, PipeDirection.Out);
                c.Connect(1500);
                var b = Encoding.UTF8.GetBytes(LaunchFile != null ? "open\t" + LaunchFile + "\n" : wallpaperOnly ? "wallpaper\n" : "show\n");
                c.Write(b, 0, b.Length);
            }
            catch { }
            return;
        }
        Diag.Install();
        ApplicationConfiguration.Initialize();
        _ = AppCtx.DataDir;   // loest bei Bedarf die Uebernahme des alten Datenordners aus
        if (DataPaths.Notice != null) Diag.Log(DataPaths.Notice);
        if (!Msg.WebViewPresent())
        {
            if (wallpaperOnly) Diag.Log("WebView2-Laufzeit nicht gefunden (Live-Hintergrund beim Anmelden), Start abgebrochen");
            else Msg.ShowWebViewMissing();
            return;
        }
        if (!Msg.WebViewNewEnough(out var wvOld))
        {
            if (wallpaperOnly) Diag.Log("WebView2-Laufzeit zu alt (" + wvOld + "), Live-Hintergrund beim Anmelden abgebrochen");
            else Msg.ShowWebViewOld(wvOld);
            return;
        }
        Autostart.MigrateOld();
        UninstallEntry.Sync();
        MediaConvert.CleanCache();
        var ctx = new AppCtx();
        _ = Task.Run(UpdateApply.Startup);
        if (wallpaperOnly) ctx.StartWallpaper(); else { ctx.ShowMain(); if (withWallpaper) ctx.StartWallpaper(); }
        Application.Run(ctx);
    }

    /* Nur Testbau: schreibt alle sichtbaren Texte der Exe (Tray-Menue, Meldungen) in beiden Sprachen als JSON */
    static void DumpUi(string file)
    {
        ApplicationConfiguration.Initialize();
        var ctx = new AppCtx();
        var all = new Dictionary<string, object?>();
        foreach (var lang in new[] { "de", "en" })
        {
            Tx.Set(lang); ctx.Relabel();
            all[lang] = new Dictionary<string, object?>
            {
                ["tray"] = ctx.MenuTexts(), ["trayTip"] = AppCtx.TrayTip(),
                ["webviewHead"] = Msg.WebViewHead, ["webviewText"] = Msg.WebViewText, ["webviewOpen"] = Msg.OpenPage, ["webviewUrl"] = Msg.WebViewUrl,
                ["ffmpeg"] = Msg.FfmpegHint(AppCtx.DataDir, AppContext.BaseDirectory), ["wallpaperTitle"] = Msg.WallpaperTitle,
                ["permCamera"] = Permissions.PromptText("camera"), ["permMic"] = Permissions.PromptText("microphone"), ["permScreen"] = Permissions.PromptText("screen"),
                ["pickFolder"] = Tx.T("Zielordner für die Stapelverarbeitung", "Target folder for batch processing"), ["save"] = Tx.T("Peppermoth – Speichern", "Peppermoth – Save"),
            };
        }
        File.WriteAllText(file, JsonSerializer.Serialize(all, new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }), new UTF8Encoding(false));
    }
}

/* keeps the process alive while the editor or the wallpaper is open; owns the tray icon */
class AppCtx : ApplicationContext
{
    public static AppCtx I = null!;
    public MainForm? Main;
    public readonly List<WallpaperForm> Walls = new();
    readonly NotifyIcon tray;
    readonly Control invoker = new();
    /* Umgebungsvariable PEPPERMOTH_DATA_DIR lenkt den Datenordner um (Tests); ohne sie gilt %LOCALAPPDATA%\Peppermoth. Ein alter Ordner %LOCALAPPDATA%\DotLab wird dabei uebernommen (Platform.cs, DataPaths). */
    static string? dataDir;
    public static string DataDir => dataDir ??= DataPaths.Resolve();
    public static string WpDir => Path.Combine(DataDir, "wallpaper");
    static Task<CoreWebView2Environment>? envTask;
    public static Task<CoreWebView2Environment> Env() => envTask ??= CoreWebView2Environment.CreateAsync(null, DataDir, new CoreWebView2EnvironmentOptions { AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required" });   // I9: Audio-Analyse (Mikrofon) im Live-Hintergrund startet ohne Klick
    bool wpPaused;
    ToolStripItem? miOpen, miPause, miStop, miQuit;
    /* Sprache der Weboberflaeche wurde gemeldet oder gewechselt: Tray-Menue neu beschriften */
    public void Relabel()
    {
        try
        {
            if (miOpen != null) miOpen.Text = Tx.T("Peppermoth öffnen", "Open Peppermoth");
            if (miPause != null) miPause.Text = Tx.T("Hintergrund pausieren / fortsetzen", "Pause / resume wallpaper");
            if (miStop != null) miStop.Text = Tx.T("Hintergrund stoppen", "Stop wallpaper");
            if (miQuit != null) miQuit.Text = Tx.T("Beenden", "Quit");
            tray.Text = TrayTip();
            foreach (var w in Walls) w.Text = Msg.WallpaperTitle;
        }
        catch { }
    }
    public static string TrayTip() => Tx.T("Peppermoth – Live-Hintergrund", "Peppermoth – Live wallpaper");
    /* Nur fuer den Test-Schalter --dump-ui: die Texte des Tray-Menues, wie sie der Nutzer sieht */
    public string[] MenuTexts() => new[] { miOpen?.Text ?? "", miPause?.Text ?? "", miStop?.Text ?? "", miQuit?.Text ?? "" };

    public AppCtx()
    {
        I = this;
        invoker.CreateControl();
        var menu = new ContextMenuStrip();
        miOpen = menu.Items.Add(Tx.T("Peppermoth öffnen", "Open Peppermoth"), null, (_, _) => ShowMain());
        miPause = menu.Items.Add(Tx.T("Hintergrund pausieren / fortsetzen", "Pause / resume wallpaper"), null, (_, _) => { wpPaused = !wpPaused; foreach (var w in Walls) w.SetPaused(wpPaused, true); });
        miStop = menu.Items.Add(Tx.T("Hintergrund stoppen", "Stop wallpaper"), null, (_, _) => StopWallpaper());
        menu.Items.Add(new ToolStripSeparator());
        miQuit = menu.Items.Add(Tx.T("Beenden", "Quit"), null, (_, _) => { StopWallpaper(); Main?.Close(); ExitThread(); });
        Icon? ico = null; try { ico = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        tray = new NotifyIcon { Icon = ico ?? SystemIcons.Application, Text = TrayTip(), ContextMenuStrip = menu, Visible = false };
        tray.DoubleClick += (_, _) => ShowMain();
        new Thread(PipeLoop) { IsBackground = true }.Start();
    }

    void PipeLoop()
    {
        while (true)
        {
            try
            {
                using var s = new NamedPipeServerStream(Program.PipeName, PipeDirection.In, 1);
                s.WaitForConnection();
                using var r = new StreamReader(s);
                var line = r.ReadLine() ?? "";
                invoker.BeginInvoke(() =>
                {
                    if (line == "wallpaper") StartWallpaper();
                    else if (line == "quit") QuitForUpdate();   // Setup/Deinstallation bitten die laufende Instanz, sich sauber zu beenden
                    else if (line.StartsWith("open\t", StringComparison.Ordinal)) { Program.LaunchFile = line[5..]; ShowMain(); Main?.OfferLaunchFile(); }
                    else ShowMain();
                });
            }
            catch { Thread.Sleep(500); }
        }
    }

    public void ShowMain()
    {
        if (Main == null || Main.IsDisposed)
        {
            Main = new MainForm();
            Main.FormClosed += (_, _) => { Main = null; CheckExit(); };
            Main.Show();
        }
        else
        {
            if (Main.WindowState == FormWindowState.Minimized) Main.WindowState = Main.RestoreState;
            Main.Activate();
        }
    }

    public void StartWallpaper()
    {
        StopWallpaper(refresh: false);
        if (!File.Exists(Path.Combine(WpDir, "config.json"))) { if (Main == null) ShowMain(); return; }
        string monitor = "primary";
        try { using var d = JsonDocument.Parse(File.ReadAllText(Path.Combine(WpDir, "config.json"))); if (d.RootElement.TryGetProperty("opts", out var o) && o.TryGetProperty("monitor", out var m)) monitor = m.GetString() ?? "primary"; } catch { }
        var screens = monitor == "all" ? Screen.AllScreens : new[] { Screen.PrimaryScreen! };
        foreach (var sc in screens)
        {
            var w = new WallpaperForm(sc.Bounds);
            w.FormClosed += (_, _) => { Walls.Remove(w); if (Walls.Count == 0) { tray.Visible = false; CheckExit(); } };
            Walls.Add(w);
            w.Show();
        }
        wpPaused = false;
        tray.Visible = true;
    }

    public void StopWallpaper(bool refresh = true)
    {
        foreach (var w in Walls.ToArray()) w.Close();
        Walls.Clear();
        tray.Visible = false;
        if (refresh) Desktop.RefreshWallpaper();
    }

    public bool WallpaperRunning => Walls.Count > 0;

    /* Stufe 16 U: Beenden fuer die Uebergabe einer Aktualisierung (Hintergrund sauber stoppen, Fenster schliessen, Prozess verlassen) */
    public void QuitForUpdate() { StopWallpaper(); Main?.Close(); ExitThread(); }

    void CheckExit()
    {
        if (Main == null && Walls.Count == 0) { tray.Visible = false; ExitThread(); }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { tray.Visible = false; tray.Dispose(); }
        base.Dispose(disposing);
    }
}

/* Win32 helpers to place a window behind the desktop icons */
static class Desktop
{
    [DllImport("user32.dll", SetLastError = true)] static extern IntPtr FindWindow(string? cls, string? name);
    [DllImport("user32.dll", SetLastError = true)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string? cls, string? name);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr result);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr child, IntPtr parent);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr child, uint flags);   // GA_PARENT = 1 (GetParent liefert bei Popup-Fenstern den Besitzer, nicht den Elternteil)
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);
    [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr h, int idx, int v);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SystemParametersInfo(uint action, uint param, StringBuilder? sb, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SystemParametersInfoW")] static extern bool SystemParametersInfoSet(uint action, uint param, string path, uint flags);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }

    public static IntPtr GetHost()
    {
        IntPtr progman = FindWindow("Progman", null);
        SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out _);
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out _);
        IntPtr worker = IntPtr.Zero;
        EnumWindows((top, _) =>
        {
            if (FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
            {
                var w = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
                if (w != IntPtr.Zero) worker = w;
            }
            return true;
        }, IntPtr.Zero);
        if (worker == IntPtr.Zero) worker = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null); // Windows 11 24H2+
        return worker != IntPtr.Zero ? worker : progman;
    }

    public static string ClassOf(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }

    public static void RefreshWallpaper()
    {
        try
        {
            var sb = new StringBuilder(520);
            if (SystemParametersInfo(0x0073, 520, sb, 0)) SystemParametersInfoSet(0x0014, 0, sb.ToString(), 0x02);
        }
        catch { }
    }

    public static bool SetStatic(string path) => SystemParametersInfoSet(0x0014, 0, path, 0x01 | 0x02);
}

/* Sichtbare Texte der Exe: Sprache der Weboberflaeche (Meldung "lang", gemerkt in lang.txt im Datenordner), sonst Systemsprache */
static class Tx
{
    static string? lang;
    static string LangFile => Path.Combine(AppCtx.DataDir, "lang.txt");
    public static bool En
    {
        get
        {
            if (lang == null)
            {
                try { var f = LangFile; if (File.Exists(f)) lang = File.ReadAllText(f).Trim(); } catch { }
                if (lang != "de" && lang != "en") lang = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de" ? "de" : "en";
            }
            return lang == "en";
        }
    }
    public static void Set(string? l)
    {
        if (l != "de" && l != "en") return;
        lang = l;
        try { Directory.CreateDirectory(AppCtx.DataDir); File.WriteAllText(LangFile, l); } catch { }
    }
    public static string T(string de, string en) => En ? en : de;
}

/* shared message bridge for the editor and the wallpaper pages */
static class Bridge
{
    public static void Attach(CoreWebView2 core, Form owner)
    {
        core.WebMessageReceived += (_, e) => Handle(core, owner, e.WebMessageAsJson, e.AdditionalObjects);
    }

    static readonly Dictionary<string, string> Pending = new();
    static void Reply(CoreWebView2 core, object o) { try { core.PostWebMessageAsJson(JsonSerializer.Serialize(o)); } catch { } }

    static void Handle(CoreWebView2 core, Form owner, string json, System.Collections.IEnumerable? extra)
    {
        int id = 0;
        try
        {
            using var doc = JsonDocument.Parse(json);
            var m = doc.RootElement;
            id = m.TryGetProperty("id", out var idp) ? idp.GetInt32() : 0;
            var cmd = m.GetProperty("cmd").GetString();
            string? Str(string k) => m.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            switch (cmd)
            {
                case "pickFolder":
                {
                    using var fb = new FolderBrowserDialog { Description = Tx.T("Zielordner für die Stapelverarbeitung", "Target folder for batch processing"), UseDescriptionForTitle = true, InitialDirectory = MainForm.LastDir ?? Environment.GetFolderPath(Environment.SpecialFolder.MyPictures) };
                    var ok = fb.ShowDialog(owner) == DialogResult.OK;
                    if (ok) MainForm.LastDir = fb.SelectedPath;
                    Reply(core, new { id, ok, path = ok ? fb.SelectedPath : null });
                    return;
                }
                case "save":
                {
                    var name = Path.GetFileName(Str("name") ?? "peppermoth-export");
                    var dir = Str("dir");
                    var bytes = Convert.FromBase64String(Str("b64") ?? "");
                    string? target = null;
                    if (!string.IsNullOrEmpty(dir)) target = Path.Combine(dir, name);
                    else
                    {
                        var ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
                        using var dlg = new System.Windows.Forms.SaveFileDialog
                        {
                            FileName = name, Title = Tx.T("Peppermoth – Speichern", "Peppermoth – Save"), OverwritePrompt = true,
                            Filter = (ext.Length > 0 ? Tx.T($"{ext.ToUpperInvariant()}-Datei (*.{ext})|*.{ext}|", $"{ext.ToUpperInvariant()} file (*.{ext})|*.{ext}|") : "") + Tx.T("Alle Dateien (*.*)|*.*", "All files (*.*)|*.*"),
                            InitialDirectory = MainForm.LastDir ?? Environment.GetFolderPath(Environment.SpecialFolder.MyPictures)
                        };
                        if (dlg.ShowDialog(owner) == DialogResult.OK) target = dlg.FileName;
                    }
                    if (target == null) { Reply(core, new { id, ok = false, error = (string?)null }); return; }
                    File.WriteAllBytes(target, bytes);
                    MainForm.LastDir = Path.GetDirectoryName(target);
                    Reply(core, new { id, ok = true, path = target });
                    return;
                }
                case "saveBegin":
                {
                    var name = Path.GetFileName(Str("name") ?? "projekt.dotlab");
                    var ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
                    using var dlg = new System.Windows.Forms.SaveFileDialog
                    {
                        FileName = name, Title = Tx.T("Peppermoth – Projekt speichern", "Peppermoth – Save project"), OverwritePrompt = true,
                        Filter = (ext.Length > 0 ? Tx.T($"{ext.ToUpperInvariant()}-Datei (*.{ext})|*.{ext}|", $"{ext.ToUpperInvariant()} file (*.{ext})|*.{ext}|") : "") + Tx.T("Alle Dateien (*.*)|*.*", "All files (*.*)|*.*"),
                        InitialDirectory = MainForm.LastDir ?? Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)
                    };
                    if (dlg.ShowDialog(owner) != DialogResult.OK) { Reply(core, new { id, ok = false, error = (string?)null }); return; }
                    File.WriteAllBytes(dlg.FileName, Array.Empty<byte>());
                    MainForm.LastDir = Path.GetDirectoryName(dlg.FileName);
                    var tok = Guid.NewGuid().ToString("N");
                    lock (Pending) Pending[tok] = dlg.FileName;
                    Reply(core, new { id, ok = true, token = tok, path = dlg.FileName });
                    return;
                }
                case "saveAppend":
                {
                    string? path; lock (Pending) Pending.TryGetValue(Str("token") ?? "", out path);
                    if (path == null) { Reply(core, new { id, ok = false, error = "unbekannter Speichervorgang" }); return; }
                    using (var fs = new FileStream(path, FileMode.Append, FileAccess.Write)) { var b = Convert.FromBase64String(Str("b64") ?? ""); fs.Write(b, 0, b.Length); }
                    Reply(core, new { id, ok = true });
                    return;
                }
                case "saveEnd":
                {
                    string? path; lock (Pending) { Pending.TryGetValue(Str("token") ?? "", out path); Pending.Remove(Str("token") ?? ""); }
                    Reply(core, new { id, ok = path != null, path });
                    return;
                }
                case "wallpaperStart":
                {
                    Directory.CreateDirectory(AppCtx.WpDir);
                    foreach (var f in Directory.GetFiles(AppCtx.WpDir, "source.*")) File.Delete(f);
                    File.WriteAllText(Path.Combine(AppCtx.WpDir, "config.json"), Str("config") ?? "{}");
                    var b64 = Str("b64"); var mime = Str("mime") ?? "";
                    if (!string.IsNullOrEmpty(b64)) { File.WriteAllBytes(Path.Combine(AppCtx.WpDir, "source.bin"), Convert.FromBase64String(b64)); File.WriteAllText(Path.Combine(AppCtx.WpDir, "source.mime"), mime); }
                    AppCtx.I.StartWallpaper();
                    Reply(core, new { id, ok = true });
                    return;
                }
                case "wallpaperGet":
                {
                    var cfg = Path.Combine(AppCtx.WpDir, "config.json");
                    if (!File.Exists(cfg)) { Reply(core, new { id, ok = false }); return; }
                    var src = Path.Combine(AppCtx.WpDir, "source.bin");
                    string? b64 = File.Exists(src) ? Convert.ToBase64String(File.ReadAllBytes(src)) : null;
                    var mimeF = Path.Combine(AppCtx.WpDir, "source.mime");
                    Reply(core, new { id, ok = true, config = File.ReadAllText(cfg), b64, mime = File.Exists(mimeF) ? File.ReadAllText(mimeF) : null });
                    return;
                }
                case "wallpaperStop": AppCtx.I.StopWallpaper(); Reply(core, new { id, ok = true }); return;
                case "wallpaperStatus": Reply(core, new { id, ok = true, running = AppCtx.I.WallpaperRunning, autostart = Autostart.Get() }); return;
                case "lang":
                {
                    Tx.Set(Str("lang"));
                    AppCtx.I.Relabel();
                    Reply(core, new { id, ok = true });
                    return;
                }
                case "autostart":
                {
                    bool on = m.TryGetProperty("on", out var o) && o.ValueKind == JsonValueKind.True;
                    Autostart.Set(on);
                    Reply(core, new { id, ok = true });
                    return;
                }
                case "convert":
                {
                    string? path = null;
                    if (extra != null) foreach (var o in extra) if (o is CoreWebView2File f) { path = f.Path; break; }
                    if (string.IsNullOrEmpty(path) || !File.Exists(path)) { Reply(core, new { id, ok = false, error = Tx.T("Datei nicht gefunden", "File not found") }); return; }
                    var rid = id;
                    void Post(object o) { try { owner.BeginInvoke(() => Reply(core, o)); } catch { } }
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            var r = await MediaConvert.Convert(path, t => Post(new { type = "convertProgress", text = t }));
                            Post(new { id = rid, r.ok, r.url, r.ext, r.mime, r.info, r.error });
                        }
                        catch (Exception ex) { Post(new { id = rid, ok = false, error = ex.Message }); }
                    });
                    return;
                }
                case "appReady": if (Hooks.On) Diag.Log("appReady, " + Program.SinceStart() + " ms nach Start"); (owner as MainForm)?.MarkReady(); Reply(core, new { id, ok = true }); return;
                case "theme": ThemeStore.Set(Str("value"), m.TryGetProperty("auto", out var tauto) && tauto.ValueKind == JsonValueKind.True); Reply(core, new { id, ok = true }); return;
                case "splashPaint": if (Hooks.On) Diag.Log("splashPaint empfangen, " + Program.SinceStart() + " ms nach Start"); if (Hooks.Env("PEPPERMOTH_TEST_KEEP_NATIVE_SPLASH") == null) (owner as MainForm)?.PageShowsSplash(); return;   // Freigabe R4: die Seite hat ihr Startbild gezeichnet: natives Startbild weg, damit der Fortschritt sichtbar ist
                case "log": { var lt = Str("text"); if (!string.IsNullOrEmpty(lt)) Diag.Log("Oberflaeche: " + (lt.Length > 1500 ? lt.Substring(0, 1500) : lt)); return; }   // Freigabe R4: Meldungen der Oberflaeche (Shader-Fehler, Kontextverlust) ins Protokoll
                case "gpuFail":
                    Diag.Log("Oberflaeche meldet: kein WebGL2 (" + (Str("text") ?? "") + ")");
                    (owner as MainForm)?.MarkReady();   // die Meldung der Oberflaeche steht: kein "nicht bereit"-Fehler, kein ewiges Startbild
                    Reply(core, new { id, ok = true }); return;
                case "sysinfo": Reply(core, new { id, ok = true, version = SysInfo.AppVersion, windows = SysInfo.Windows, webview = Msg.WebViewVersion() ?? "", arch = SysInfo.Arch, culture = System.Globalization.CultureInfo.CurrentCulture.Name }); return;
                case "launchFile":
                {
                    // .dotlab-Datei, mit der die Exe gestartet wurde: einmal abholbar (die Oberflaeche kann sie als Projekt laden)
                    var lf = Program.LaunchFile; Program.LaunchFile = null;
                    if (lf == null || !File.Exists(lf)) { Reply(core, new { id, ok = false }); return; }
                    var fi = new FileInfo(lf);
                    if (fi.Length > 512L * 1024 * 1024) { Reply(core, new { id, ok = false, error = Tx.T("Datei zu groß", "File too large") }); return; }
                    Reply(core, new { id, ok = true, name = fi.Name, b64 = Convert.ToBase64String(File.ReadAllBytes(lf)) });
                    return;
                }
                case "permissionsGet": Reply(core, new { id, ok = true, permissions = Permissions.Get(), file = Permissions.FilePath }); return;
                case "permissionsReset": Permissions.Reset(); Reply(core, new { id, ok = true }); return;
                case "titlebar":
                {
                    bool dark = m.TryGetProperty("dark", out var dk) && dk.ValueKind == JsonValueKind.True;
                    MainForm.ApplyTitlebar(owner.Handle, dark);
                    Reply(core, new { id, ok = true });
                    return;
                }
                case "screenInfo":
                {
                    var b = Screen.PrimaryScreen!.Bounds;
                    Reply(core, new { id, ok = true, w = b.Width, h = b.Height });
                    return;
                }
                case "setStatic":
                {
                    Directory.CreateDirectory(AppCtx.DataDir);
                    var path = Path.Combine(AppCtx.DataDir, "hintergrund-" + DateTime.Now.ToString("yyyyMMdd-HHmmss", System.Globalization.CultureInfo.InvariantCulture) + ".png");
                    File.WriteAllBytes(path, Convert.FromBase64String(Str("b64") ?? ""));
                    var ok = Desktop.SetStatic(path);
                    Reply(core, new { id, ok, path, error = ok ? null : Tx.T("Windows hat das Bild abgelehnt", "Windows rejected the image") });
                    return;
                }
            }
            if (cmd != null && cmd.StartsWith("update", StringComparison.Ordinal) && UpdateBridge.Handle(cmd, id, m, o => Reply(core, o), owner)) return;   // Stufe 16 U
            Reply(core, new { id, ok = false, error = "unbekannter Befehl" });
        }
        catch (Exception ex) { Reply(core, new { id, ok = false, error = ex.Message }); }
    }
}

static class Web
{
    public static async Task Init(WebView2 web, Form owner, string page)
    {
        var env = await AppCtx.Env();
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping("dotlab.local", Path.Combine(AppContext.BaseDirectory, "web"), CoreWebView2HostResourceAccessKind.Allow);
        var s = core.Settings;
        s.IsStatusBarEnabled = false;
        // Auslieferung: kein Browser-Werkzeug. Entwickler schalten es mit PEPPERMOTH_DEVTOOLS=1 (oder im Debug-Bau) wieder ein.
        bool dev = DevTools;
        s.AreDevToolsEnabled = dev;
        s.AreDefaultContextMenusEnabled = dev;
        s.AreBrowserAcceleratorKeysEnabled = dev;
        s.IsZoomControlEnabled = false; s.IsPinchZoomEnabled = false; s.IsSwipeNavigationEnabled = false;
        s.IsGeneralAutofillEnabled = false; s.IsPasswordAutosaveEnabled = false;
        // Rechte: Kamera und Mikrofon werden beim ersten Bedarf gefragt und gemerkt; Zwischenablage-Lesen nur nach Klick; alles andere abgelehnt
        core.PermissionRequested += (_, e) =>
        {
            e.SavesInProfile = false;
            if (!IsLocal(e.Uri)) { e.State = CoreWebView2PermissionState.Deny; return; }
            var kind = Permissions.KindName(e.PermissionKind);
            if (kind != null) { e.State = Permissions.Decide(kind, owner) ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny; return; }
            e.State = e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead && e.IsUserInitiated ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
        };
        // Navigation: nur die eigene lokale Herkunft; fremde Adressen nur nach Klick im Standardbrowser; keine neuen Fenster
        core.NavigationStarting += (_, e) => { if (AllowNav(e.Uri)) return; e.Cancel = true; OpenExternal(e.Uri, e.IsUserInitiated); };
        core.FrameNavigationStarting += (_, e) => { if (!AllowNav(e.Uri) && !e.Uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => { e.Handled = true; OpenExternal(e.Uri, e.IsUserInitiated); };
        Bridge.Attach(core, owner);
        core.Navigate("https://dotlab.local/" + page);
    }

    public static bool DevTools =>
#if DEBUG
        true;
#else
        Environment.GetEnvironmentVariable("PEPPERMOTH_DEVTOOLS") == "1";
#endif
    static bool IsLocal(string? uri) => Uri.TryCreate(uri, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps && u.Host == "dotlab.local";
    static bool AllowNav(string uri) => IsLocal(uri) || uri == "about:blank" || uri.StartsWith("blob:https://dotlab.local/", StringComparison.Ordinal);
    static void OpenExternal(string uri, bool userInitiated)
    {
        if (!userInitiated || !Uri.TryCreate(uri, UriKind.Absolute, out var u) || (u.Scheme != Uri.UriSchemeHttps && u.Scheme != Uri.UriSchemeHttp)) { Diag.Log("Navigation blockiert: " + uri); return; }
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
        catch (Exception ex) { Diag.Log("Adresse konnte nicht geoeffnet werden: " + ex.Message); }
    }
}

class MainForm : Form
{
    public static string? LastDir;
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
    readonly WebView2 web = new() { Dock = DockStyle.Fill };
    readonly bool dark = ThemeStore.Dark();
    SplashPanel? splash;
    System.Windows.Forms.Timer? readyTimer;
    bool ready;

    public MainForm()
    {
        // Startbild: vom ersten sichtbaren Moment an Papierfarbe + Motte + Schriftzug (nie weiss oder leer); die WebView hat dieselbe Hintergrundfarbe
        web.DefaultBackgroundColor = ThemeStore.Paper(dark);
        Text = "Peppermoth";
        // Mindestgroesse in 96-dpi-Einheiten, bei hoher Skalierung vergroessert (OnHandleCreated / OnDpiChanged); passt auf 1366 x 768 bei 100 %
        MinimumSize = new Size(820, 540);
        Size = new Size(1500, 920);
        WindowMemory.Restore(this, MinimumSize);
        BackColor = ThemeStore.Paper(dark);
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        Controls.Add(web);
        splash = new SplashPanel(dark); Controls.Add(splash); splash.BringToFront();
        Load += async (_, _) =>
        {
            try
            {
                await Web.Init(web, this, "index.html");
                web.CoreWebView2.DownloadStarting += OnDownload;
                web.CoreWebView2.NavigationCompleted += (_, _) => { if (Hooks.On) Diag.Log("NavigationCompleted, " + Program.SinceStart() + " ms nach Start"); HideSplash(); OfferLaunchFile(); };
                // Obergrenze: meldet die Oberflaeche nicht innerhalb von 20 s "bereit", greift der Fehlerweg statt eines endlosen Startbilds
                readyTimer = new System.Windows.Forms.Timer { Interval = ReadyLimitMs }; readyTimer.Tick += (_, _) => { readyTimer!.Stop(); if (!ready) StartFailed(); }; readyTimer.Start();
            }
            catch (Exception ex)
            {
                Diag.Log("WebView2-Start: " + ex);
                MessageBox.Show(Tx.T("WebView2 konnte nicht gestartet werden:", "WebView2 could not be started:") + "\n" + ex.Message, "Peppermoth", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        };
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyTitlebar(Handle, dark);
        ScaleMin();
    }
    public static int ReadyLimitMs => int.TryParse(Hooks.Env("PEPPERMOTH_TEST_READY_MS"), out var v) && v >= 500 ? v : 20000;
    public void PageShowsSplash() { HideSplash(); }
    void HideSplash() { if (splash == null) return; var s = splash; splash = null; Controls.Remove(s); s.Dispose(); }
    /* Die Oberflaeche ist bedienbar (Nachricht appReady oder updateHealthy): Obergrenze beenden */
    public void MarkReady() { ready = true; readyTimer?.Stop(); HideSplash(); }
    void StartFailed()
    {
        HideSplash();
        Diag.Log("Oberflaeche meldete nicht innerhalb von " + ReadyLimitMs / 1000 + " s, dass sie bereit ist");
        if (Hooks.Env("PEPPERMOTH_TEST_NO_DIALOG") != null) return;
        MessageBox.Show(this, Tx.T("Die Oberfläche von Peppermoth hat nicht fertig gestartet. Schließe Peppermoth und starte es neu. Hilft das nicht, steht Näheres in der Datei:\n", "The Peppermoth interface did not finish starting. Close Peppermoth and start it again. If that does not help, details are in the file:\n") + Diag.LogFile, "Peppermoth", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); ScaleMin(); }
    void ScaleMin() { var k = DeviceDpi / 96.0; var wa = Screen.FromControl(this).WorkingArea; MinimumSize = new Size(Math.Min((int)(820 * k), wa.Width), Math.Min((int)(540 * k), wa.Height)); }
    protected override void OnFormClosing(FormClosingEventArgs e) { WindowMemory.Save(this); base.OnFormClosing(e); }
    public FormWindowState RestoreState => WindowState == FormWindowState.Minimized ? (restoreMax ? FormWindowState.Maximized : FormWindowState.Normal) : WindowState;
    bool restoreMax = true;
    protected override void OnResize(EventArgs e) { base.OnResize(e); if (WindowState != FormWindowState.Minimized) restoreMax = WindowState == FormWindowState.Maximized; }
    /* .dotlab-Datei aus der Befehlszeile: als Nachricht an die Oberflaeche (und abholbar ueber den Befehl launchFile) */
    string? offered;
    public void OfferLaunchFile()
    {
        var lf = Program.LaunchFile;
        if (lf == null || web.CoreWebView2 == null || offered == lf || !File.Exists(lf)) return;
        offered = lf;
        try
        {
            var fi = new FileInfo(lf); if (fi.Length > 512L * 1024 * 1024) return;
            web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { type = "openFile", name = fi.Name, b64 = Convert.ToBase64String(File.ReadAllBytes(lf)) }));
        }
        catch (Exception ex) { Diag.Log("launch file: " + ex.Message); }
    }

    // Windows 11 paints the caption in the user's accent colour (here: green). Use the app's paper/ink colours instead.
    public static void ApplyTitlebar(IntPtr h, bool dark)
    {
        // Freigabe R4: nur Attribute setzen, die es in dieser Windows-Version gibt (sonst stiller Rueckfall auf die Systemfarben). Windows 10 vor 1809 (Build 17763): nichts;
        // dunkle Titelleiste: Attribut 19 ab 17763, 20 ab 18985; Titelleistenfarben und Rahmen (34 bis 36) erst ab Windows 11 (Build 22000).
        try
        {
            int build = SysInfo.Build; if (build < 17763) return;
            int on = dark ? 1 : 0;
            if (build < 18985) DwmSetWindowAttribute(h, 19, ref on, 4);
            else if (DwmSetWindowAttribute(h, 20, ref on, 4) != 0) DwmSetWindowAttribute(h, 19, ref on, 4);
            if (build < 22000) return;
            int caption = dark ? 0x00101112 : 0x00E0EAEF;   // COLORREF 0x00BBGGRR: #121110 / #efeae0
            int text = dark ? 0x00E0EAEF : 0x00101214;      // #efeae0 / #141210
            int border = dark ? 0x00232729 : 0x00C2D2D9;
            DwmSetWindowAttribute(h, 35, ref caption, 4);
            DwmSetWindowAttribute(h, 36, ref text, 4);
            DwmSetWindowAttribute(h, 34, ref border, 4);
        }
        catch (Exception ex) { Diag.Log("Titelleiste: " + ex.Message); }
    }

    void OnDownload(object? sender, CoreWebView2DownloadStartingEventArgs e)
    {
        var name = Path.GetFileName(e.ResultFilePath);
        if (string.IsNullOrEmpty(name)) name = "peppermoth-export";
        var ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
        using var dlg = new System.Windows.Forms.SaveFileDialog
        {
            FileName = name, Title = Tx.T("Peppermoth – Speichern", "Peppermoth – Save"),
            Filter = (ext.Length > 0 ? Tx.T($"{ext.ToUpperInvariant()}-Datei (*.{ext})|*.{ext}|", $"{ext.ToUpperInvariant()} file (*.{ext})|*.{ext}|") : "") + Tx.T("Alle Dateien (*.*)|*.*", "All files (*.*)|*.*"),
            InitialDirectory = LastDir ?? Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), OverwritePrompt = true
        };
        if (dlg.ShowDialog(this) == DialogResult.OK) { e.ResultFilePath = dlg.FileName; e.Handled = true; LastDir = Path.GetDirectoryName(dlg.FileName); }
        else e.Cancel = true;
    }
}

/* borderless window parented behind the desktop icons */
class WallpaperForm : Form
{
    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
    readonly Rectangle screen;
    readonly System.Windows.Forms.Timer timer = new() { Interval = 33 };
    bool paused, manualPause, ready;
    Point lastMouse = new(-1, -1);
    int fsCheck;

    public WallpaperForm(Rectangle bounds)
    {
        screen = bounds;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Bounds = bounds;
        BackColor = Color.Black;
        Text = Msg.WallpaperTitle;
        Controls.Add(web);
        Load += async (_, _) =>
        {
            try { AttachToDesktop(); }
            catch (Exception ex)   // Freigabe R4: Einhaengen hinter die Desktopsymbole schlug fehl (andere Windows-Fassung, Shell ersetzt): klare Meldung, Programm laeuft weiter
            {
                Diag.Log("Live-Hintergrund: Einhaengen am Desktop fehlgeschlagen: " + ex.Message);
                var msg = Tx.T("Der Live-Hintergrund ließ sich auf diesem Windows nicht hinter die Desktopsymbole legen und wurde nicht gestartet. Peppermoth selbst läuft weiter; ein Standbild kannst du weiterhin als Hintergrund setzen.", "The live wallpaper could not be placed behind the desktop icons on this version of Windows and was not started. Peppermoth itself keeps running; you can still set a still image as your wallpaper.");
                BeginInvoke(() => { Close(); if (Hooks.Env("PEPPERMOTH_TEST_NO_DIALOG") == null) MessageBox.Show(msg, "Peppermoth", MessageBoxButtons.OK, MessageBoxIcon.Warning); });
                return;
            }
            try { await Web.Init(web, this, "index.html?wp=1"); ready = true; } catch { Close(); }
        };
        timer.Tick += (_, _) => Poll();
        timer.Start();
        FormClosed += (_, _) => timer.Stop();
    }

    protected override CreateParams CreateParams
    {
        get { var cp = base.CreateParams; cp.ExStyle |= 0x80 | 0x08000000; return cp; } // TOOLWINDOW | NOACTIVATE
    }

    void AttachToDesktop()
    {
        var host = Desktop.GetHost();
        if (Hooks.Env("PEPPERMOTH_TEST_WALLPAPER_FAIL") != null) throw new InvalidOperationException("Test: Einhaengen schlaegt fehl");
        Desktop.SetParent(Handle, host);
        if (Desktop.GetAncestor(Handle, 1) != host) throw new InvalidOperationException("SetParent ohne Wirkung");
        const int GWL_STYLE = -16; const int WS_CHILD = 0x40000000, WS_POPUP = unchecked((int)0x80000000);
        Desktop.SetWindowLong(Handle, GWL_STYLE, (Desktop.GetWindowLong(Handle, GWL_STYLE) & ~WS_POPUP) | WS_CHILD);
        var vs = SystemInformation.VirtualScreen;
        Desktop.SetWindowPos(Handle, IntPtr.Zero, screen.X - vs.X, screen.Y - vs.Y, screen.Width, screen.Height, 0x0010 | 0x0040); // NOACTIVATE | SHOWWINDOW
    }

    public void SetPaused(bool on, bool manual)
    {
        if (manual) manualPause = on;
        bool p = on || manualPause;
        if (p == paused || !ready) { paused = p; return; }
        paused = p;
        Post(new { type = "pause", on = p });
    }

    void Post(object o) { try { web.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(o)); } catch { } }

    void Poll()
    {
        if (!ready) return;
        var cfgPause = true;
        // pause while a fullscreen program covers this screen
        if (++fsCheck % 15 == 0 && cfgPause)
        {
            var fg = Desktop.GetForegroundWindow();
            bool full = false;
            if (fg != IntPtr.Zero && Desktop.GetWindowRect(fg, out var r))
            {
                var cls = Desktop.ClassOf(fg);
                if (cls != "Progman" && cls != "WorkerW" && cls != "Shell_TrayWnd")
                    full = r.Left <= screen.Left && r.Top <= screen.Top && r.Right >= screen.Right && r.Bottom >= screen.Bottom;
            }
            SetPaused(full && PauseOnFullscreen(), false);
        }
        if (paused) return;
        var p = Cursor.Position;
        if (p != lastMouse && screen.Contains(p))
        {
            lastMouse = p;
            Post(new { type = "mouse", x = (p.X - screen.X) / (double)screen.Width, y = (p.Y - screen.Y) / (double)screen.Height });
        }
    }

    bool? pauseFull;
    bool PauseOnFullscreen()
    {
        if (pauseFull != null) return pauseFull.Value;
        try
        {
            using var d = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppCtx.WpDir, "config.json")));
            pauseFull = !(d.RootElement.TryGetProperty("opts", out var o) && o.TryGetProperty("pauseFull", out var v) && v.ValueKind == JsonValueKind.False);
        }
        catch { pauseFull = true; }
        return pauseFull.Value;
    }
}
