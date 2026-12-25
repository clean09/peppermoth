using System.Diagnostics;
using System.IO;
using System.Text.Json;

namespace DotLab;

/* Stufe 16 U: Einspielen einer Aktualisierung und Rueckweg.

   Warum so: Eine laufende Exe kann sich nicht selbst ersetzen, und ein Ordner mit laufender Exe laesst sich nicht umbenennen.
   Deshalb entpackt die laufende Exe die neue Fassung vorab in einen NACHBARORDNER ("<Programmordner>.new", gleiche Platte, also ist das Umbenennen
   unteilbar schnell) und startet dann eine Kopie der eigenen Programmdateien aus dem Temp-Ordner als kleinen Uebergabeschritt (--apply-update).
   Der wartet, bis die alte Exe beendet ist, und benennt die Ordner um:   <Programmordner> -> <Programmordner>.previous,  <Programmordner>.new -> <Programmordner>.
   Danach startet er die neue Fassung und wartet auf deren "gesund"-Signal (die Weboberflaeche meldet nach dem Start "updateHealthy", sobald app.js fertig ist).
   Kommt es nicht innerhalb der Frist (oder beendet sich die neue Exe vorher), wird sie beendet und der Tausch rueckgaengig gemacht; die vorige Fassung startet wieder
   und meldet beim naechsten Start, was passiert ist. Die vorige Fassung bleibt als "<Programmordner>.previous" liegen und laesst sich per Dialog wiederherstellen
   (Modus "restore": Programmordner und .previous tauschen die Plaetze, mit derselben Gesundpruefung).
   Der Datenordner (Einstellungen, Hintergrund, Projekte der Exe) wird nie angefasst. Zustand und Protokoll: <Datenordner>\update\state.json, notice.json, update.log. */

sealed class UpdState
{
    public string Phase { get; set; } = "pending";   // pending | trial | done | rolledback | failed
    public string Mode { get; set; } = "update";     // update | restore
    public string From { get; set; } = "";
    public string To { get; set; } = "";
    public string AppDir { get; set; } = "";
    public string NewDir { get; set; } = "";
    public string PrevDir { get; set; } = "";
    public int OldPid { get; set; }
    public int HelperPid { get; set; }
    public bool WithWallpaper { get; set; }
    public int HealthSec { get; set; } = 60;
    public string? Created { get; set; }
}

sealed class UpdNotice
{
    public string Kind { get; set; } = "";   // updated | restored | rolledback | failed
    public string From { get; set; } = "";
    public string To { get; set; } = "";
    public string? Reason { get; set; }
}

static class UpdateApply
{
    static string Dir => Path.Combine(AppCtx.DataDir, "update");
    static string StateFile => Path.Combine(Dir, "state.json");
    static string NoticeFile => Path.Combine(Dir, "notice.json");
    static string HealthyFile => Path.Combine(Dir, "healthy.flag");
    static string LogFile => Path.Combine(Dir, "update.log");
    static readonly JsonSerializerOptions J = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true };
    const string ExeName = "Peppermoth.exe";

    public static void Log(string s)
    {
        try
        {
            Directory.CreateDirectory(Dir);
            var fi = new FileInfo(LogFile);
            if (fi.Exists && fi.Length > 200_000) File.Delete(LogFile);
            File.AppendAllText(LogFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture) + " [" + Environment.ProcessId + "] " + s + Environment.NewLine);
        }
        catch { }
    }
    static T? Read<T>(string f) where T : class { try { return File.Exists(f) ? JsonSerializer.Deserialize<T>(File.ReadAllText(f), J) : null; } catch { return null; } }
    static void Write(string f, object o)
    {
        Directory.CreateDirectory(Dir);
        var tmp = f + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(o, J));
        File.Move(tmp, f, true);
    }
    static bool Alive(int pid) { if (pid <= 0) return false; try { using var p = Process.GetProcessById(pid); return !p.HasExited; } catch { return false; } }

    /* ---------------- Meldungen fuer die Oberflaeche ---------------- */
    static void SetNotice(string kind, UpdState s, string? reason = null) { try { Write(NoticeFile, new UpdNotice { Kind = kind, From = s.From, To = s.To, Reason = reason }); } catch { } }
    public static void ClearNotice() { try { File.Delete(NoticeFile); } catch { } }
    public static object? NoticeView()
    {
        var n = Read<UpdNotice>(NoticeFile);
        if (n == null) return null;
        string text = n.Kind switch
        {
            "updated" => Tx.T($"Peppermoth wurde auf Version {n.To} aktualisiert.", $"Peppermoth was updated to version {n.To}."),
            "restored" => Tx.T($"Die vorige Version {n.To} wurde wiederhergestellt.", $"The previous version {n.To} was restored."),
            "rolledback" => Tx.T($"Die neue Version {n.To} ist nicht richtig gestartet. Peppermoth läuft wieder mit der vorigen Version {n.From}.", $"The new version {n.To} did not start properly. Peppermoth is running the previous version {n.From} again."),
            "failed" => Tx.T($"Die Aktualisierung auf Version {n.To} wurde nicht eingespielt ({n.Reason}). Das Programm ist unverändert (Version {n.From}).", $"The update to version {n.To} was not installed ({n.Reason}). The program is unchanged (version {n.From})."),
            _ => ""
        };
        return new { kind = n.Kind, text, from = n.From, to = n.To };
    }

    /* ---------------- alte Exe: Uebergabe starten ---------------- */
    static int HealthSeconds()
    {
        // Frist bis zum "gesund"-Signal; PEPPERMOTH_UPDATE_HEALTH_SEC (nur Tests) darf sie kuerzen
        return int.TryParse(Environment.GetEnvironmentVariable("PEPPERMOTH_UPDATE_HEALTH_SEC"), out var v) && v >= 3 && v <= 600 ? v : 60;
    }

    public static void StartHandoff(string mode, string from, string to)
    {
        var s = new UpdState
        {
            Mode = mode, From = from, To = to, AppDir = Updater.AppDir, NewDir = Updater.NewDir, PrevDir = Updater.PrevDir,
            OldPid = Environment.ProcessId, WithWallpaper = AppCtx.I.WallpaperRunning, HealthSec = HealthSeconds(), Created = DateTime.UtcNow.ToString("o")
        };
        Write(StateFile, s);
        ClearNotice();
        try { File.Delete(HealthyFile); } catch { }
        var hd = Path.Combine(Path.GetTempPath(), "pm-upd-" + Guid.NewGuid().ToString("N")[..8]);
        Directory.CreateDirectory(hd);
        foreach (var f in Directory.GetFiles(Updater.AppDir))
        {
            var ext = Path.GetExtension(f).ToLowerInvariant();
            if (ext is ".pdb" or ".xml") continue;
            File.Copy(f, Path.Combine(hd, Path.GetFileName(f)), true);
        }
        var psi = new ProcessStartInfo(Path.Combine(hd, Path.GetFileName(Environment.ProcessPath ?? ExeName))) { UseShellExecute = false, WorkingDirectory = hd, CreateNoWindow = true };
        psi.ArgumentList.Add("--apply-update"); psi.ArgumentList.Add(StateFile);
        Log($"Uebergabe ({mode}) {from} -> {to} gestartet, Helfer in {hd}");
        Process.Start(psi);
    }

    /* ---------------- Uebergabe-Prozess (Kopie aus Temp) ---------------- */
    static bool Retry(Func<bool> act, int ms = 20000)
    {
        var sw = Stopwatch.StartNew();
        while (true)
        {
            try { if (act()) return true; } catch (IOException) { } catch (UnauthorizedAccessException) { }
            if (sw.ElapsedMilliseconds > ms) return false;
            Thread.Sleep(250);
        }
    }
    static bool Move(string a, string b, int ms = 20000) => Retry(() => { Directory.Move(a, b); return true; }, ms);
    static bool DeleteDir(string d, int ms = 20000) => Retry(() => { if (Directory.Exists(d)) Directory.Delete(d, true); return !Directory.Exists(d); }, ms);

    static string BusyText() => Tx.T("Der Programmordner ist von einem anderen Programm belegt (z. B. ein geöffnetes Explorer-Fenster)", "The program folder is in use by another program (e.g. an open Explorer window)");

    /* Tausch; null = geklappt, sonst der Grund */
    static string? Swap(UpdState s)
    {
        string a = s.AppDir, p = s.PrevDir;
        if (s.Mode == "update")
        {
            if (!Directory.Exists(s.NewDir)) return Tx.T("der vorbereitete neue Stand fehlt", "the prepared new version is missing");
            if (!DeleteDir(p)) return BusyText();
            if (!Move(a, p)) return BusyText();
            if (!Move(s.NewDir, a)) { Move(p, a); return Tx.T("der neue Stand ließ sich nicht einsetzen", "the new version could not be put in place"); }
            return null;
        }
        string t = a + ".swap";
        if (!Directory.Exists(p)) return Tx.T("es gibt keine vorige Version", "there is no previous version");
        if (!DeleteDir(t)) return BusyText();
        if (!Move(a, t)) return BusyText();
        if (!Move(p, a)) { Move(t, a); return BusyText(); }
        Move(t, p);
        return null;
    }

    /* Rueckgaengig: update -> Programmordner weg, .previous zurueck; restore -> noch einmal tauschen */
    static bool Rollback(UpdState s)
    {
        string a = s.AppDir, p = s.PrevDir;
        if (s.Mode == "update")
        {
            string failed = a + ".failed";
            DeleteDir(failed, 3000);
            if (!Move(a, failed)) return false;
            if (!Move(p, a)) { Move(failed, a); return false; }
            DeleteDir(failed, 5000);
            return true;
        }
        string t = a + ".swap";
        DeleteDir(t, 3000);
        if (!Move(a, t)) return false;
        if (!Move(p, a)) { Move(t, a); return false; }
        Move(t, p);
        return true;
    }

    /* Die alte Exe ist weg, ihr WebView2-Browserprozess raeumt aber noch kurz auf und haelt <Datenordner>EBWebViewlockfile: warten, bis sie frei ist */
    static void WaitWebViewFree(int ms)
    {
        var lf = Path.Combine(AppCtx.DataDir, "EBWebView", "lockfile");
        var sw = Stopwatch.StartNew();
        while (sw.ElapsedMilliseconds < ms)
        {
            try { if (!File.Exists(lf)) return; using var fs = new FileStream(lf, FileMode.Open, FileAccess.ReadWrite, FileShare.None); return; }
            catch (IOException) { Thread.Sleep(200); }
            catch (UnauthorizedAccessException) { Thread.Sleep(200); }
        }
        Log("WebView2-Sperre noch belegt, starte trotzdem");
    }

    static Process? Launch(UpdState s)
    {
        var psi = new ProcessStartInfo(Path.Combine(s.AppDir, ExeName)) { UseShellExecute = false, WorkingDirectory = s.AppDir };
        psi.ArgumentList.Add("--after-update");
        if (s.WithWallpaper) psi.ArgumentList.Add("--with-wallpaper");
        try { return Process.Start(psi); } catch (Exception ex) { Log("Start fehlgeschlagen: " + ex.Message); return null; }
    }

    public static int RunHelper(string stateFile)
    {
        var s = Read<UpdState>(stateFile);
        if (s == null) return 2;
        s.HelperPid = Environment.ProcessId;
        Log($"Helfer gestartet: {s.Mode} {s.From} -> {s.To}");
        // 1. die alte Exe muss beendet sein
        try { using var old = Process.GetProcessById(s.OldPid); if (!old.WaitForExit(30000)) { SetNotice("failed", s, Tx.T("die laufende Exe ließ sich nicht beenden", "the running exe did not quit")); Log("alte Exe laeuft noch"); return 3; } }
        catch (ArgumentException) { /* schon weg */ }
        // 2. Einzelinstanz-Sperre halten, solange getauscht wird (kein zweiter Start dazwischen)
        var mutex = new Mutex(false, Program.MutexName);   // vor jedem Start der Exe wieder freigeben UND schliessen: sonst sieht die neue Exe die Kennung als vergeben und beendet sich
        bool owned = false;
        try { owned = mutex.WaitOne(15000); } catch (AbandonedMutexException) { owned = true; }
        if (!owned) { mutex.Dispose(); SetNotice("failed", s, Tx.T("Peppermoth wurde inzwischen von Hand wieder gestartet", "Peppermoth was started again meanwhile")); Log("Mutex nicht frei"); return 3; }
        string? why;
        try { why = Swap(s); }
        catch (Exception ex) { why = ex.Message; }
        if (why != null)
        {
            Log("Tausch fehlgeschlagen: " + why);
            s.Phase = "failed"; Write(stateFile, s); SetNotice("failed", s, why);
            try { mutex.ReleaseMutex(); } catch { }
            mutex.Dispose();
            Launch(s);
            return 4;
        }
        try { File.Delete(HealthyFile); } catch { }
        s.Phase = "trial"; Write(stateFile, s);
        Log("Tausch fertig, starte neue Fassung");
        try { mutex.ReleaseMutex(); } catch { }
        mutex.Dispose();
        WaitWebViewFree(20000);
        var proc = Launch(s);
        // 3. Gesundpruefung
        bool healthy = false; string reason = Tx.T("die Oberfläche hat sich nicht innerhalb der Frist gemeldet", "the interface did not report back in time");
        var sw = Stopwatch.StartNew();
        while (proc != null && sw.Elapsed.TotalSeconds < s.HealthSec)
        {
            try { if (File.Exists(HealthyFile) && File.ReadAllText(HealthyFile).Trim() == s.To) { healthy = true; break; } } catch { }
            if (proc.HasExited) { reason = Tx.T("die neue Exe hat sich vorzeitig beendet", "the new exe quit early"); Log("neue Exe beendet, Exitcode " + proc.ExitCode); break; }
            Thread.Sleep(250);
        }
        if (proc == null) reason = Tx.T("die neue Exe ließ sich nicht starten", "the new exe could not be started");
        if (healthy)
        {
            s.Phase = "done"; Write(stateFile, s);   // die Meldung "aktualisiert" schreibt die neue Exe selbst (MarkHealthy), damit die Oberflaeche sie sofort abfragen kann
            Log("neue Fassung gesund, fertig");
            return 0;
        }
        // 4. Rueckweg
        Log("neue Fassung nicht gesund (" + reason + "), Rueckweg");
        try { if (proc != null && !proc.HasExited) { proc.Kill(true); proc.WaitForExit(10000); } } catch (Exception ex) { Log("Beenden: " + ex.Message); }
        Thread.Sleep(1500);   // WebView2-Prozesse der neuen Fassung loslassen
        bool back = Rollback(s);
        s.Phase = back ? "rolledback" : "failed"; Write(stateFile, s);
        SetNotice(back ? "rolledback" : "failed", s, back ? reason : reason + "; " + Tx.T("die Rückkehr zur vorigen Version schlug fehl, bitte den Ordner .previous von Hand zurückkopieren", "returning to the previous version failed, please copy the .previous folder back by hand"));
        Log(back ? "zurueck auf die vorige Fassung" : "Rueckweg fehlgeschlagen");
        if (back) Launch(s);
        return back ? 5 : 6;
    }

    /* ---------------- neue Exe: Start und gesund ---------------- */
    public static void MarkHealthy()
    {
        try
        {
            var st = Read<UpdState>(StateFile);
            if (st == null || st.Phase != "trial") return;
            Directory.CreateDirectory(Dir);
            SetNotice(st.Mode == "restore" ? "restored" : "updated", st);
            File.WriteAllText(HealthyFile, Updater.CurrentVersion);
            if (!Alive(st.HelperPid)) { st.Phase = "done"; Write(StateFile, st); }   // Uebergabe-Prozess nicht mehr da: selbst abschliessen
        }
        catch { }
    }

    /* beim Start: liegengebliebene Reste aufraeumen (nie waehrend einer laufenden Uebergabe) */
    public static void Startup()
    {
        try
        {
            var st = Read<UpdState>(StateFile);
            bool active = st != null && (st.Phase == "trial" || (st.Phase == "pending" && Alive(st.HelperPid != 0 ? st.HelperPid : st.OldPid)));
            if (!active)
            {
                if (st != null && st.Phase == "pending") { st.Phase = "failed"; Write(StateFile, st); }
                try { var n = Updater.NewDir; if (Directory.Exists(n)) Directory.Delete(n, true); } catch { }
                try { var f = Updater.AppDir + ".failed"; if (Directory.Exists(f)) Directory.Delete(f, true); } catch { }
                try { var w = Updater.AppDir + ".swap"; if (Directory.Exists(w) && !Directory.Exists(Updater.PrevDir)) Directory.Move(w, Updater.PrevDir); else if (Directory.Exists(w)) Directory.Delete(w, true); } catch { }
            }
            foreach (var d in Directory.GetDirectories(Path.GetTempPath(), "pm-upd-*"))
                if (Directory.GetCreationTimeUtc(d) < DateTime.UtcNow.AddMinutes(-10)) try { Directory.Delete(d, true); } catch { }
        }
        catch { }
    }
}
