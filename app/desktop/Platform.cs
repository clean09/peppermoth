using System.IO;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace DotLab;

/* Freigabe R2: Orte, Protokoll, Autostart-Uebernahme, Rechte, Fensterzustand und WebView2-Pruefung der Exe.
   Test-Schalter (Umgebungsvariablen) gibt es nur in Builds mit der Bedingung TESTHOOKS; die ausgelieferte Exe enthaelt sie nicht. */

static class Hooks
{
#if TESTHOOKS
    public const bool On = true;
    public static string? Env(string name) { var v = Environment.GetEnvironmentVariable(name); return string.IsNullOrWhiteSpace(v) ? null : v; }
#else
    public const bool On = false;
    public static string? Env(string name) => null;
#endif
}

/* Datenordner: %LOCALAPPDATA%\Peppermoth. Ein vorhandener alter Ordner %LOCALAPPDATA%\DotLab wird beim ersten Start umbenannt (verschoben). */
static class DataPaths
{
    public const string NewName = "Peppermoth", OldName = "DotLab";
    public static string? Notice;   // Protokollzeile zur Uebernahme

    public static string LocalAppData => Hooks.Env("PEPPERMOTH_LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

    /* Reihenfolge der Sicherheit: (1) neuer Ordner existiert: nehmen. (2) nur der alte existiert: Directory.Move auf demselben Laufwerk ist eine einzige
       Umbenennung, die ganz oder gar nicht klappt (kein halb kopierter Profilordner, kein doppelter Speicher). Klappt sie nicht (Datei gesperrt, z. B. von einer
       noch laufenden alten Fassung), wird der alte Ordner unveraendert weiterverwendet und beim naechsten Start erneut versucht. Nichts wird geloescht. */
    public static string Resolve()
    {
        var custom = Environment.GetEnvironmentVariable("PEPPERMOTH_DATA_DIR");
        if (!string.IsNullOrWhiteSpace(custom)) return Path.GetFullPath(custom);
        var la = LocalAppData;
        var neu = Path.Combine(la, NewName); var alt = Path.Combine(la, OldName);
        try
        {
            if (!Directory.Exists(neu) && Directory.Exists(alt))
            {
                try { Directory.Move(alt, neu); Notice = "Datenordner uebernommen: " + alt + " -> " + neu; return neu; }
                catch (Exception ex) { Notice = "Datenordner liess sich nicht umbenennen (" + ex.GetType().Name + "), der alte Ordner wird weiterverwendet: " + alt; return alt; }
            }
        }
        catch { }
        return neu;
    }
}

/* Protokolldatei im Datenordner (peppermoth.log), ab 300 KB neu begonnen */
static class Diag
{
    public static string LogFile => Path.Combine(AppCtx.DataDir, "peppermoth.log");
    public static void Log(string s)
    {
        try
        {
            Directory.CreateDirectory(AppCtx.DataDir);
            var fi = new FileInfo(LogFile);
            if (fi.Exists && fi.Length > 300_000) File.Delete(LogFile);
            File.AppendAllText(LogFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture) + " [" + Environment.ProcessId + "] " + s + Environment.NewLine);
        }
        catch { }
    }
    static int shown;
    public static void Install()
    {
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => Report(e.Exception, false);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Report(e.ExceptionObject as Exception ?? new Exception(e.ExceptionObject?.ToString()), e.IsTerminating);
        TaskScheduler.UnobservedTaskException += (_, e) => { Log("Unbeobachteter Task-Fehler: " + e.Exception.GetBaseException()); e.SetObserved(); };
    }
    static void Report(Exception ex, bool fatal)
    {
        Log((fatal ? "ABSTURZ: " : "Fehler: ") + ex);
        if (Interlocked.Increment(ref shown) > 3) return;   // keine Dialogflut bei Folgefehlern
        try
        {
            var text = Tx.T("Peppermoth hat einen unerwarteten Fehler gemeldet.", "Peppermoth hit an unexpected error.") + "\n\n" + ex.GetType().Name + ": " + ex.Message + "\n\n"
                + (fatal ? Tx.T("Das Programm muss beendet werden. ", "The program has to close. ") : Tx.T("Du kannst weiterarbeiten; sichere zur Vorsicht dein Projekt. ", "You can keep working; to be safe, save your project. "))
                + Tx.T("Details stehen in der Datei:\n", "Details are in the file:\n") + LogFile;
            MessageBox.Show(text, "Peppermoth", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        catch { }
    }
}

/* Autostart (Live-Hintergrund) in HKCU\...\Run; der alte Eintrag "DotLab Live-Hintergrund" wird auf die neue Exe umgeschrieben */
static class Autostart
{
    public const string Name = "Peppermoth Live-Hintergrund", OldName = "DotLab Live-Hintergrund";
    static string Key => Hooks.Env("PEPPERMOTH_REG_ROOT") is { } r ? r.TrimEnd('\\') + @"\Run" : @"Software\Microsoft\Windows\CurrentVersion\Run";
    public static bool Get() { try { using var k = Registry.CurrentUser.OpenSubKey(Key); return k?.GetValue(Name) != null; } catch { return false; } }
    public static void Set(bool on)
    {
        using var k = Registry.CurrentUser.OpenSubKey(Key, true) ?? Registry.CurrentUser.CreateSubKey(Key);
        if (on) k.SetValue(Name, $"\"{Application.ExecutablePath}\" --wallpaper"); else { k.DeleteValue(Name, false); k.DeleteValue(OldName, false); }
    }
    /* Beim Start: gibt es noch den alten Namen, wird er durch den neuen ersetzt (Ziel: diese Exe). Fehler sind harmlos. */
    public static void MigrateOld()
    {
        try
        {
            using var k = Registry.CurrentUser.OpenSubKey(Key, true);
            if (k?.GetValue(OldName) is not string old) return;
            if (k.GetValue(Name) == null) k.SetValue(Name, $"\"{Application.ExecutablePath}\" --wallpaper");
            k.DeleteValue(OldName, false);
            Diag.Log("Autostart-Eintrag von '" + OldName + "' auf '" + Name + "' umgeschrieben (alt: " + old + ")");
        }
        catch (Exception ex) { Diag.Log("Autostart-Uebernahme: " + ex.Message); }
    }
    /* Der alte Eintrag zeigt auf die alte Exe an einem anderen Ort; wird er nicht umgeschrieben, startet beim Anmelden die alte Fassung. */
}

/* Eintrag unter "Apps & Features": die Version dort folgt der laufenden Exe (nach einer Aktualisierung aus dem Programm heraus) */
static class UninstallEntry
{
    static string Key => (Hooks.Env("PEPPERMOTH_REG_ROOT") is { } r ? r.TrimEnd('\\') + @"\Uninstall" : @"Software\Microsoft\Windows\CurrentVersion\Uninstall") + @"\Peppermoth";
    public static void Sync()
    {
        try
        {
            using var k = Registry.CurrentUser.OpenSubKey(Key, true);
            if (k == null) return;
            var loc = (k.GetValue("InstallLocation") as string ?? "").TrimEnd('\\');
            if (!string.Equals(loc, Updater.AppDir, StringComparison.OrdinalIgnoreCase)) return;
            if ((k.GetValue("DisplayVersion") as string) != Updater.CurrentVersion) k.SetValue("DisplayVersion", Updater.CurrentVersion);
        }
        catch { }
    }
}

/* Rechte der Weboberflaeche: Kamera, Mikrofon, Bildschirmaufnahme werden beim ersten Bedarf gefragt, die Antwort steht in permissions.json im Datenordner
   (Datei loeschen oder den Eintrag aendern = widerrufen; Befehle permissionsGet/permissionsReset fuer die Oberflaeche). Alles andere wird abgelehnt. */
static class Permissions
{
    static readonly object Gate = new();
    static Dictionary<string, string>? cache;
    public static string FilePath => Path.Combine(AppCtx.DataDir, "permissions.json");
    static Dictionary<string, string> Load()
    {
        if (cache != null) return cache;
        try { cache = JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(FilePath)) ?? new(); } catch { cache = new(); }
        return cache;
    }
    public static Dictionary<string, string> Get() { lock (Gate) return new(Load()); }
    public static void Reset() { lock (Gate) { cache = new(); try { File.Delete(FilePath); } catch { } } }
    static void Save() { try { Directory.CreateDirectory(AppCtx.DataDir); File.WriteAllText(FilePath, JsonSerializer.Serialize(Load(), new JsonSerializerOptions { WriteIndented = true })); } catch (Exception ex) { Diag.Log("permissions.json: " + ex.Message); } }

    public static string? KindName(CoreWebView2PermissionKind k) => k switch
    {
        CoreWebView2PermissionKind.Camera => "camera",
        CoreWebView2PermissionKind.Microphone => "microphone",
        _ => null
    };
    public static string Label(string kind) => kind switch
    {
        "camera" => Tx.T("die Kamera", "the camera"),
        "microphone" => Tx.T("das Mikrofon", "the microphone"),
        "screen" => Tx.T("die Bildschirmaufnahme", "screen capture"),
        _ => kind
    };
    public static string PromptText(string kind) =>
        Tx.T($"Peppermoth möchte {Label(kind)} verwenden.", $"Peppermoth would like to use {Label(kind)}.") + "\n"
        + Tx.T("Das Bild bzw. der Ton bleibt auf diesem Rechner. Deine Antwort wird gemerkt; du kannst sie widerrufen, indem du die Datei permissions.json im Datenordner löschst.",
               "The image or sound stays on this computer. Your answer is remembered; you can revoke it by deleting permissions.json in the data folder.");

    /* true = erlaubt */
    public static bool Decide(string kind, Form? owner)
    {
        lock (Gate)
        {
            var d = Load();
            if (d.TryGetValue(kind, out var v)) return v == "allow";
        }
        bool allow = false;
        void Ask()
        {
            if (Hooks.Env("PEPPERMOTH_TEST_PERMISSION") is { } forced) { allow = forced == "allow"; return; }
            try
            {
                var page = new TaskDialogPage
                {
                    Caption = "Peppermoth", Heading = PromptText(kind).Split('\n')[0], Text = PromptText(kind).Split('\n')[1], Icon = TaskDialogIcon.Information,
                    Buttons = { new TaskDialogButton(Tx.T("Erlauben", "Allow")), new TaskDialogButton(Tx.T("Nicht erlauben", "Don't allow")) },
                    DefaultButton = null, AllowCancel = true
                };
                var r = owner != null ? TaskDialog.ShowDialog(owner, page) : TaskDialog.ShowDialog(page);
                allow = r == page.Buttons[0];
            }
            catch (Exception ex) { Diag.Log("Rechte-Dialog: " + ex.Message); allow = false; }
        }
        if (owner != null && owner.IsHandleCreated && owner.InvokeRequired) owner.Invoke(Ask); else Ask();
        lock (Gate) { Load()[kind] = allow ? "allow" : "deny"; Save(); }
        Diag.Log("Recht " + kind + ": " + (allow ? "erlaubt" : "abgelehnt"));
        return allow;
    }
}

/* Fensterzustand des Hauptfensters (window.json im Datenordner) */
static class WindowMemory
{
    class Saved { public int X { get; set; } public int Y { get; set; } public int W { get; set; } public int H { get; set; } public bool Max { get; set; } }
    static string FilePath => Path.Combine(AppCtx.DataDir, "window.json");

    public static void Save(Form f)
    {
        try
        {
            var b = f.WindowState == FormWindowState.Normal ? f.Bounds : f.RestoreBounds;
            if (f.WindowState == FormWindowState.Minimized) return;
            Directory.CreateDirectory(AppCtx.DataDir);
            File.WriteAllText(FilePath, JsonSerializer.Serialize(new Saved { X = b.X, Y = b.Y, W = b.Width, H = b.Height, Max = f.WindowState == FormWindowState.Maximized }));
        }
        catch { }
    }

    /* Stellt Groesse, Lage und Maximierung wieder her, wenn der gemerkte Ort noch auf einem angeschlossenen Monitor liegt; sonst Mitte des Hauptmonitors. */
    public static void Restore(Form f, Size min)
    {
        Saved? s = null;
        try { s = JsonSerializer.Deserialize<Saved>(File.ReadAllText(FilePath)); } catch { }
        if (s == null || s.W < 100 || s.H < 100) { Default(f); return; }
        var r = new Rectangle(s.X, s.Y, Math.Max(s.W, min.Width), Math.Max(s.H, min.Height));
        // sichtbar genug: ein Streifen der Titelleiste (mindestens 120 x 40 Pixel) muss auf einem Monitor liegen
        var strip = new Rectangle(r.X, r.Y, r.Width, 40);
        bool ok = false;
        foreach (var sc in Screen.AllScreens) { var i = Rectangle.Intersect(sc.WorkingArea, strip); if (i.Width >= 120 && i.Height >= 30) { ok = true; break; } }
        if (!ok) { Default(f, s.Max); return; }
        f.StartPosition = FormStartPosition.Manual;
        f.Bounds = r;
        f.WindowState = s.Max ? FormWindowState.Maximized : FormWindowState.Normal;
    }

    static void Default(Form f, bool max = true)
    {
        var wa = (Screen.PrimaryScreen ?? Screen.AllScreens[0]).WorkingArea;
        f.StartPosition = FormStartPosition.Manual;
        var w = Math.Min(1500, wa.Width - 40); var h = Math.Min(920, wa.Height - 40);
        f.Bounds = new Rectangle(wa.X + (wa.Width - w) / 2, wa.Y + (wa.Height - h) / 2, w, h);
        f.WindowState = max ? FormWindowState.Maximized : FormWindowState.Normal;
    }
}

/* Freigabe R4: Kultur. Daten (Protokoll, Zeitstempel, Versionen, Dateinamen, JSON) werden ueberall mit der invarianten Kultur geschrieben und gelesen; zusaetzlich
   steht die Formatierungskultur des Programms fest auf "invariant" (ein tuerkisches i/I, ein Dezimalkomma oder ein anderer Kalender, z. B. Hijri oder Buddhistisch,
   aendert so nie einen Dateinamen, Zeitstempel oder Vergleich). Die Sprache der Oberflaeche (CurrentUICulture) bleibt unberuehrt. Test-Schalter: PEPPERMOTH_TEST_CULTURE (z. B. tr-TR, ar-SA, th-TH) setzt
   dagegen eine fremde Kultur, um zu beweisen, dass nichts von ihr abhaengt. */
static class Cultures
{
    public static void Init()
    {
        try
        {
            var t = Hooks.Env("PEPPERMOTH_TEST_CULTURE");
            if (t != null)
            {
                var ci = System.Globalization.CultureInfo.GetCultureInfo(t);
                System.Globalization.CultureInfo.DefaultThreadCurrentCulture = ci; System.Globalization.CultureInfo.DefaultThreadCurrentUICulture = ci;
                System.Globalization.CultureInfo.CurrentCulture = ci; System.Globalization.CultureInfo.CurrentUICulture = ci;
                return;
            }
            var inv = System.Globalization.CultureInfo.InvariantCulture;
            System.Globalization.CultureInfo.DefaultThreadCurrentCulture = inv; System.Globalization.CultureInfo.CurrentCulture = inv;
        }
        catch { }
    }
}

/* Freigabe R4: Angaben fuer "Systeminfo kopieren" und fuer Versionsabfragen (Windows 10 / 11 stillschweigend unterscheiden) */
static class SysInfo
{
    public static string AppVersion => Updater.CurrentVersion;
    public static string Arch => System.Runtime.InteropServices.RuntimeInformation.OSArchitecture + " (Prozess " + System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture + ")";
    public static int Build => Environment.OSVersion.Version.Build;
    public static bool IsWin11 => Build >= 22000;
    public static string Windows
    {
        get
        {
            string name = "", disp = "", ubr = "";
            try
            {
                using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
                name = k?.GetValue("ProductName") as string ?? ""; disp = k?.GetValue("DisplayVersion") as string ?? ""; ubr = k?.GetValue("UBR")?.ToString() ?? "";
            }
            catch { }
            if (IsWin11) name = name.Replace("Windows 10", "Windows 11");   // die Registry nennt Windows 11 oft noch "Windows 10"
            return (name + " " + disp).Trim() + " (Build " + Environment.OSVersion.Version.Major + "." + Environment.OSVersion.Version.Minor + "." + Build + (ubr != "" ? "." + ubr : "") + ")";
        }
    }
}

/* Zweisprachige Meldungen der Exe an einem Ort (auch fuer die Ausgabe im Test-Schalter) */
static class Msg
{
    public const string WebViewUrl = "https://developer.microsoft.com/microsoft-edge/webview2/";
    public static string WebViewHead => Tx.T("Microsoft Edge WebView2 Runtime fehlt", "Microsoft Edge WebView2 Runtime is missing");
    public static string WebViewText => Tx.T(
        "Peppermoth braucht die „Microsoft Edge WebView2 Runtime“, um seine Oberfläche anzuzeigen. Sie ist auf Windows 11 und den meisten Windows-10-Rechnern schon vorhanden, auf diesem Rechner aber nicht gefunden worden.\n\nMit „Microsoft-Seite öffnen“ öffnet sich die offizielle Microsoft-Seite im Browser. Dort die „Evergreen Standalone Installer“-Fassung herunterladen und installieren, danach Peppermoth erneut starten. Peppermoth lädt selbst nichts herunter.",
        "Peppermoth needs the “Microsoft Edge WebView2 Runtime” to show its interface. It is already part of Windows 11 and most Windows 10 PCs, but it was not found on this computer.\n\n“Open Microsoft page” opens the official Microsoft page in your browser. Download and install the “Evergreen Standalone Installer” there, then start Peppermoth again. Peppermoth does not download anything itself.");
    public static string OpenPage => Tx.T("Microsoft-Seite öffnen", "Open Microsoft page");
    public static string Close => Tx.T("Schließen", "Close");

    public static string FfmpegHint(string dataDir, string appDir) => Tx.T(
        $"Dieses Format kann Peppermoth allein nicht lesen. Dafür braucht es das kostenlose Programm ffmpeg (nicht im Lieferumfang, optional: JPG, PNG, WebP und die Windows-Formate gehen auch ohne). ffmpeg.exe und ffprobe.exe in den Ordner „ffmpeg“ neben Peppermoth.exe ({Path.Combine(appDir, "ffmpeg")}) oder in „{Path.Combine(dataDir, "ffmpeg")}“ legen und Peppermoth neu starten.",
        $"Peppermoth cannot read this format on its own. It needs the free program ffmpeg (not included, optional: JPG, PNG, WebP and the Windows formats work without it). Put ffmpeg.exe and ffprobe.exe into the “ffmpeg” folder next to Peppermoth.exe ({Path.Combine(appDir, "ffmpeg")}) or into “{Path.Combine(dataDir, "ffmpeg")}” and restart Peppermoth.");

    public static string WallpaperTitle => Tx.T("Peppermoth Live-Hintergrund", "Peppermoth Live Wallpaper");
    public static string NavBlocked => Tx.T("Peppermoth öffnet fremde Adressen nur im Standardbrowser.", "Peppermoth opens outside addresses only in your default browser.");

    /* true = WebView2-Laufzeit vorhanden */
    public static bool WebViewPresent()
    {
        if (Hooks.Env("PEPPERMOTH_TEST_NO_WEBVIEW2") != null) return false;
        try { return !string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString()); }
        catch { return false; }
    }
    /* Freigabe R4: Mindestversion der WebView2-Laufzeit. Begruendung: Die Oberflaeche nutzt color-mix() und :has() (beide Chromium 111, Maerz 2023); gleicher Wert in gpucaps.js (MIN_CHROMIUM). */
    public const string MinWebView = "111.0.1661.41";
    public static string? WebViewVersion()
    {
        var t = Hooks.Env("PEPPERMOTH_TEST_WEBVIEW2_VERSION"); if (t != null) return t;
        try { return CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { return null; }
    }
    /* Versionsvergleich "a >= b" ueber bis zu vier Zahlen; Zusaetze wie " beta" und Nicht-Ziffern werden ignoriert, Kultur unabhaengig */
    public static bool VersionAtLeast(string? a, string b)
    {
        static int[] P(string? s)
        {
            var r = new int[4]; if (string.IsNullOrWhiteSpace(s)) return r;
            var parts = s.Trim().Split(' ')[0].Split('.');
            for (int i = 0; i < 4 && i < parts.Length; i++)
            {
                int n = 0; foreach (var ch in parts[i]) { if (ch < '0' || ch > '9') break; n = n * 10 + (ch - '0'); if (n > 100000000) break; }
                r[i] = n;
            }
            return r;
        }
        var x = P(a); var y = P(b);
        for (int i = 0; i < 4; i++) if (x[i] != y[i]) return x[i] > y[i];
        return true;
    }
    public static string WebViewOldHead => Tx.T("Die WebView2-Laufzeit ist zu alt", "The WebView2 Runtime is too old");
    public static string WebViewOldText(string v) => Tx.T(
        "Peppermoth braucht die „Microsoft Edge WebView2 Runtime“ ab Version " + MinWebView + ". Auf diesem Rechner ist Version " + v + " installiert. Mit einer älteren Version würde die Oberfläche nur halb funktionieren.\n\nAktualisiere die Runtime: Windows Update oder Microsoft Edge aktualisieren (auf Rechnern mit Edge zieht er die Runtime mit), oder den Installer über „Microsoft-Seite öffnen“ laden. Starte Peppermoth danach neu.",
        "Peppermoth needs the “Microsoft Edge WebView2 Runtime” version " + MinWebView + " or newer. Version " + v + " is installed on this computer. With an older version the interface would only work in part.\n\nUpdate the runtime: use Windows Update or update Microsoft Edge (on PCs with Edge it updates the runtime too), or download the installer via “Open Microsoft page”. Then restart Peppermoth.");
    /* true = Laufzeit ist neu genug (oder ihre Version nicht lesbar: dann nicht bremsen) */
    public static bool WebViewNewEnough(out string version)
    {
        version = WebViewVersion() ?? ""; return string.IsNullOrEmpty(version) || VersionAtLeast(version, MinWebView);
    }
    public static void ShowWebViewOld(string v)
    {
        Diag.Log("WebView2-Laufzeit zu alt: " + v + " (noetig: " + MinWebView + ")");
        if (Hooks.Env("PEPPERMOTH_TEST_NO_DIALOG") != null) return;
        try
        {
            var open = new TaskDialogButton(OpenPage); var close = new TaskDialogButton(Close);
            var page = new TaskDialogPage { Caption = "Peppermoth", Heading = WebViewOldHead, Text = WebViewOldText(v), Icon = TaskDialogIcon.Warning, Buttons = { open, close }, AllowCancel = true };
            var r = TaskDialog.ShowDialog(page);
            if (r == open) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(WebViewUrl) { UseShellExecute = true });
        }
        catch (Exception ex) { Diag.Log("WebView2-Meldung: " + ex.Message); }
    }
    public static void ShowWebViewMissing()
    {
        Diag.Log("WebView2-Laufzeit nicht gefunden");
        if (Hooks.Env("PEPPERMOTH_TEST_NO_DIALOG") != null) return;
        try
        {
            var open = new TaskDialogButton(OpenPage); var close = new TaskDialogButton(Close);
            var page = new TaskDialogPage { Caption = "Peppermoth", Heading = WebViewHead, Text = WebViewText, Icon = TaskDialogIcon.Warning, Buttons = { open, close }, AllowCancel = true };
            var r = TaskDialog.ShowDialog(page);
            if (r == open) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(WebViewUrl) { UseShellExecute = true });
        }
        catch (Exception ex) { Diag.Log("WebView2-Meldung: " + ex.Message); }
    }
}
