using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace DotLab;

/* Stufe 16 U: Aktualisierung der Exe. Dieser Teil: Version, Manifest, Signatur, Download, Pruefsumme, Entpacken in einen Nachbarordner.
   Das Einspielen (Ordnertausch, Neustart, Rueckweg) steht in UpdateApply.cs, die Anbindung an die Weboberflaeche unten (UpdateBridge).
   Es gibt NIE eine Anfrage ins Netz, solange keine Update-Adresse gesetzt ist; Suchen und Laden passieren nur nach Klick im Dialog. */

sealed class UpdateException : Exception
{
    public string Code { get; }
    public UpdateException(string code, string message, Exception? inner = null) : base(message, inner) { Code = code; }
}

/* Versionen: 2 bis 4 Zahlen, durch Punkte getrennt ("1.2" / "1.2.3" / "1.2.3.4"); alles andere (Vorabversionen, Buchstaben) ist ungueltig */
static class UpdVersion
{
    static readonly Regex Re = new(@"^[0-9]{1,5}(\.[0-9]{1,5}){1,3}\z", RegexOptions.CultureInvariant);
    public static bool TryParse(string? s, out int[] v)
    {
        v = new int[4];
        if (s == null || !Re.IsMatch(s)) return false;
        var p = s.Split('.');
        for (int i = 0; i < p.Length; i++) v[i] = int.Parse(p[i], System.Globalization.CultureInfo.InvariantCulture);
        return true;
    }
    public static int Compare(int[] a, int[] b)
    {
        for (int i = 0; i < 4; i++) if (a[i] != b[i]) return a[i] < b[i] ? -1 : 1;
        return 0;
    }
    public static string Format(int[] v) => v[3] != 0 ? $"{v[0]}.{v[1]}.{v[2]}.{v[3]}" : $"{v[0]}.{v[1]}.{v[2]}";
}

/* Page: optionale Download-Seite (Freigabe R6, nur https; im Test http auf localhost). HasPackage: im Benachrichtigungs-Modus braucht das Manifest kein Paket. */
sealed record UpdateManifest(string Version, string? Date, string? MinVersion, Uri PackageUri, long Size, string Sha256, string[] NotesDe, string[] NotesEn, Uri? Page = null, bool HasPackage = true);

enum UpdateMode { Notify, Install }

/* Freigabe R6: Gemerktes zur Benachrichtigung (<Datenordner>\update\notify.json): Zeitpunkt der letzten Suche beim Start und die Version, die der Nutzer mit "Spaeter" weggelegt hat. */
sealed class NotifyState
{
    public string? LastCheck { get; set; }
    public string? Dismissed { get; set; }
}

static class UpdateNotify
{
    public const int IntervalHours = 24;
    static string File_ => Path.Combine(AppCtx.DataDir, "update", "notify.json");
    static readonly JsonSerializerOptions J = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true };
    public static NotifyState Load() { try { return File.Exists(File_) ? JsonSerializer.Deserialize<NotifyState>(File.ReadAllText(File_), J) ?? new() : new(); } catch { return new(); } }
    public static void Save(NotifyState s)
    {
        try { Directory.CreateDirectory(Path.GetDirectoryName(File_)!); var tmp = File_ + ".tmp"; File.WriteAllText(tmp, JsonSerializer.Serialize(s, J)); File.Move(tmp, File_, true); } catch { }
    }
    /* Ist eine Suche beim Start faellig? Hoechstens eine je 24 Stunden; fehlender, unlesbarer oder in der Zukunft liegender Zeitpunkt gilt als faellig. */
    public static bool Due(string? last, DateTime nowUtc)
    {
        if (string.IsNullOrWhiteSpace(last) || !DateTime.TryParse(last, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal, out var t)) return true;
        if (t > nowUtc.AddMinutes(5)) return true;
        return nowUtc - t >= TimeSpan.FromHours(IntervalHours);
    }
    /* Version "found" ist weggelegt, wenn sie nicht neuer ist als die gemerkte */
    public static bool Hidden(string? found, string? dismissed)
    {
        if (dismissed == null || !UpdVersion.TryParse(found, out var f) || !UpdVersion.TryParse(dismissed, out var d)) return false;
        return UpdVersion.Compare(f, d) <= 0;
    }
}

static class Updater
{
    /* Freigabe R6: Standard ist "nur benachrichtigen": Peppermoth meldet eine neuere Fassung und fuehrt zur Download-Seite, laedt und installiert aber nichts.
       Der Weg "laden und installieren" (PrepareAsync, UpdateApply) bleibt im Code, ist in dieser Fassung abgeschaltet und wird nur vom Selbsttest und von Entwicklungs-Tests
       ueber PEPPERMOTH_UPDATE_MODE=install eingeschaltet. */
    public const UpdateMode DefaultMode = UpdateMode.Notify;
    public static readonly UpdateMode Mode = string.Equals(Environment.GetEnvironmentVariable("PEPPERMOTH_UPDATE_MODE")?.Trim(), "install", StringComparison.OrdinalIgnoreCase) ? UpdateMode.Install : DefaultMode;
    public static bool Notify => Mode == UpdateMode.Notify;

    /* Update-Adresse = Adresse der Datei manifest.json (https, oder http nur fuer localhost zum Testen).
       Im Auslieferungszustand LEER: dann gilt die Funktion als nicht verfuegbar. Eintragen, sobald es Hosting gibt (siehe AKTUALISIERUNG.md). */
    public const string DefaultUrl = "";

    /* PLATZHALTER: Das ist der oeffentliche TESTSCHLUESSEL aus der Entwicklung (der zugehoerige private Schluessel liegt nur im Testordner und ist wertlos).
       Vor der ersten echten Veroeffentlichung ersetzen: eigenes Schluesselpaar mit "node tools/update-sign.js keygen <name>" erzeugen und den Wert aus
       <name>-oeffentlich.txt hier eintragen. Der private Schluessel bleibt geheim und gehoert in keinen Ordner, der veroeffentlicht oder versioniert wird. */
    public const string PublicKeySpkiB64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQ2Ih8g/DoH6iLYSXas68EXv/OpwUmuuvjaDxtCx+2aNB9wRW4kMBva8ZAXOTUigWgFM9Y9WBRT/e3aUyLgSakQ==";

    public const long MaxPackage = 1L << 30;        // 1 GiB Zip
    public const long MaxUnpacked = 2L << 30;       // 2 GiB entpackt
    const int MaxManifest = 256 * 1024;

    public static readonly string CurrentVersion = ReadVersion();
    static string ReadVersion()
    {
        var v = typeof(Updater).Assembly.GetName().Version;
        return v == null ? "0.0.0" : UpdVersion.Format(new[] { v.Major, v.Minor, Math.Max(0, v.Build), Math.Max(0, v.Revision) });
    }

    /* Adresse: Umgebungsvariable PEPPERMOTH_UPDATE_URL (nur fuer Tests) vor der Konstanten; ungueltige Werte schalten die Funktion aus */
    public static readonly Uri? ManifestUri = ResolveUrl(Environment.GetEnvironmentVariable("PEPPERMOTH_UPDATE_URL"), DefaultUrl);
    public static bool Available => ManifestUri != null;
    static Uri? ResolveUrl(string? env, string def)
    {
        var s = string.IsNullOrWhiteSpace(env) ? def : env.Trim();
        if (string.IsNullOrWhiteSpace(s) || !Uri.TryCreate(s, UriKind.Absolute, out var u)) return null;
        return IsAllowed(u) ? u : null;
    }
    public static bool IsAllowed(Uri u)
    {
        if (!u.IsAbsoluteUri || u.UserInfo.Length > 0) return false;
        if (u.Scheme == Uri.UriSchemeHttps) return true;
        return u.Scheme == Uri.UriSchemeHttp && (u.Host == "localhost" || u.Host == "127.0.0.1" || u.Host == "[::1]");
    }
    public static bool SameOrigin(Uri a, Uri b) => a.Scheme == b.Scheme && string.Equals(a.Host, b.Host, StringComparison.OrdinalIgnoreCase) && a.Port == b.Port;

    public static string AppDir => Path.TrimEndingDirectorySeparator(AppContext.BaseDirectory);
    public static string NewDir => AppDir + ".new";
    public static string PrevDir => AppDir + ".previous";

    /* zuletzt gefundenes, gepruefte Manifest (nur im Speicher: der Installationsschritt nimmt nie Werte von der Weboberflaeche) und vorbereiteter Stand */
    public static UpdateManifest? Pending;
    public static string? StagedVersion;
    public static bool Busy;

    /* ---------------- HTTP ---------------- */
    static readonly HttpClient Http = MakeHttp();
    static HttpClient MakeHttp()
    {
        var h = new SocketsHttpHandler { AllowAutoRedirect = false, ConnectTimeout = TimeSpan.FromSeconds(10), AutomaticDecompression = System.Net.DecompressionMethods.None };
        var c = new HttpClient(h) { Timeout = Timeout.InfiniteTimeSpan };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("Peppermoth-Updater/" + CurrentVersion);
        return c;
    }
    static string Short(Exception ex) { var m = (ex.InnerException ?? ex).Message; return m.Length > 120 ? m[..120] : m; }

    /* GET mit Umleitungen nur innerhalb derselben Herkunft (Schema, Host, Port) */
    static async Task<HttpResponseMessage> GetAsync(Uri u, Uri origin, CancellationToken ct)
    {
        for (int hop = 0; ; hop++)
        {
            HttpResponseMessage r;
            try { r = await Http.SendAsync(new HttpRequestMessage(HttpMethod.Get, u), HttpCompletionOption.ResponseHeadersRead, ct); }
            catch (OperationCanceledException) { throw; }
            catch (Exception ex) { throw new UpdateException("net", Tx.T("Keine Verbindung zum Update-Server", "Cannot reach the update server") + " (" + Short(ex) + ").", ex); }
            int code = (int)r.StatusCode;
            if (code is 301 or 302 or 303 or 307 or 308)
            {
                var loc = r.Headers.Location; r.Dispose();
                if (loc == null || hop >= 3) throw new UpdateException("http", Tx.T("Der Update-Server leitet falsch weiter.", "The update server redirects incorrectly."));
                var next = loc.IsAbsoluteUri ? loc : new Uri(u, loc);
                if (!IsAllowed(next) || !SameOrigin(next, origin)) throw new UpdateException("origin", Tx.T("Weiterleitung auf einen fremden Server abgelehnt.", "Redirect to a foreign server refused."));
                u = next; continue;
            }
            if (!r.IsSuccessStatusCode)
            {
                r.Dispose();
                throw new UpdateException("http", Tx.T($"Der Update-Server antwortet mit Fehler {code}.", $"The update server answered with error {code}."));
            }
            return r;
        }
    }

    static async Task<byte[]> FetchBytes(Uri u, int max, int timeoutMs, CancellationToken userCt)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(userCt);
        cts.CancelAfter(timeoutMs);
        try
        {
            using var r = await GetAsync(u, ManifestUri!, cts.Token);
            if (r.Content.Headers.ContentLength > max) throw new UpdateException("manifest", Tx.T("Die Antwort des Servers ist zu groß.", "The server's answer is too large."));
            await using var s = await r.Content.ReadAsStreamAsync(cts.Token);
            var ms = new MemoryStream(); var buf = new byte[8192]; int n;
            while ((n = await s.ReadAsync(buf, cts.Token)) > 0)
            {
                ms.Write(buf, 0, n);
                if (ms.Length > max) throw new UpdateException("manifest", Tx.T("Die Antwort des Servers ist zu groß.", "The server's answer is too large."));
            }
            return ms.ToArray();
        }
        catch (OperationCanceledException) when (!userCt.IsCancellationRequested) { throw new UpdateException("net", Tx.T("Zeitüberschreitung: Der Update-Server antwortet nicht.", "Timeout: the update server does not answer.")); }
        catch (IOException ex) { throw new UpdateException("net", Tx.T("Die Verbindung zum Update-Server wurde unterbrochen.", "The connection to the update server was interrupted."), ex); }
    }

    /* ---------------- Signatur und Manifest ---------------- */
    /* ECDSA P-256 / SHA-256, Signatur 64 Bytes (r||s) in Base64; wirft nie */
    public static bool VerifySignature(byte[] data, string sigText, string publicKeyB64)
    {
        try
        {
            var sig = Convert.FromBase64String(sigText.Trim().TrimStart('﻿'));
            if (sig.Length != 64) return false;
            using var ec = ECDsa.Create();
            ec.ImportSubjectPublicKeyInfo(Convert.FromBase64String(publicKeyB64), out _);
            if (ec.KeySize != 256) return false;
            return ec.VerifyData(data, sig, HashAlgorithmName.SHA256, DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
        }
        catch { return false; }
    }

    static UpdateException BadManifest(string de, string en) => new("manifest", Tx.T("Das Manifest ist fehlerhaft: ", "The manifest is invalid: ") + Tx.T(de, en));

    static string[] Notes(JsonElement root, string lang)
    {
        if (!root.TryGetProperty("notes", out var notes) || notes.ValueKind != JsonValueKind.Object) return Array.Empty<string>();
        if (!notes.TryGetProperty(lang, out var arr)) return Array.Empty<string>();
        if (arr.ValueKind != JsonValueKind.Array || arr.GetArrayLength() > 12) throw BadManifest("Notizen ungültig.", "notes invalid.");
        var l = new List<string>();
        foreach (var e in arr.EnumerateArray())
        {
            var t = e.ValueKind == JsonValueKind.String ? e.GetString() : null;
            if (string.IsNullOrWhiteSpace(t) || t.Length > 300) throw BadManifest("Notizen ungültig.", "notes invalid.");
            l.Add(t.Trim());
        }
        return l.ToArray();
    }

    /* Download-Seite aus dem Manifest: nur https (http nur, wenn das Manifest selbst von localhost ueber http kommt: Testbetrieb), ohne Zugangsdaten, hoechstens 2048 Zeichen; alles andere wird ignoriert (null) */
    public static Uri? ParsePage(string? s, Uri manifestUri)
    {
        if (string.IsNullOrWhiteSpace(s) || s.Length > 2048 || !Uri.TryCreate(s.Trim(), UriKind.Absolute, out var u) || u.UserInfo.Length > 0 || u.Host.Length == 0) return null;
        if (u.Scheme == Uri.UriSchemeHttps) return u;
        if (u.Scheme == Uri.UriSchemeHttp && manifestUri.Scheme == Uri.UriSchemeHttp && IsAllowed(manifestUri) && IsAllowed(u)) return u;
        return null;
    }

    /* prueft Aufbau und Werte; die Paket-Adresse darf relativ sein und muss zur selben Herkunft wie das Manifest gehoeren.
       needPackage=false (Benachrichtigungs-Modus): Paketangaben werden nicht gelesen und nicht verlangt. */
    public static UpdateManifest ParseManifest(byte[] raw, Uri manifestUri, bool needPackage = true)
    {
        JsonDocument doc;
        try { doc = JsonDocument.Parse(raw, new JsonDocumentOptions { MaxDepth = 8 }); }
        catch (JsonException) { throw BadManifest("kein gültiges JSON.", "not valid JSON."); }
        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) throw BadManifest("kein Objekt.", "not an object.");
            string? Str(JsonElement o, string k) => o.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            if (!root.TryGetProperty("schema", out var sc) || sc.ValueKind != JsonValueKind.Number || !sc.TryGetInt32(out var sv) || sv != 1) throw BadManifest("unbekannte Schema-Nummer.", "unknown schema number.");
            var ver = Str(root, "version");
            if (!UpdVersion.TryParse(ver, out _)) throw BadManifest("Version ungültig.", "version invalid.");
            var date = Str(root, "date");
            if (date != null && !Regex.IsMatch(date, @"^[0-9]{4}-[0-9]{2}-[0-9]{2}\z")) throw BadManifest("Datum ungültig.", "date invalid.");
            var min = Str(root, "minVersion");
            if (min != null && !UpdVersion.TryParse(min, out _)) throw BadManifest("Mindestversion ungültig.", "minimum version invalid.");
            var page = ParsePage(Str(root, "page"), manifestUri);
            if (!needPackage) return new UpdateManifest(ver!, date, min, manifestUri, 0, "", Notes(root, "de"), Notes(root, "en"), page, false);
            if (!root.TryGetProperty("package", out var pk) || pk.ValueKind != JsonValueKind.Object) throw BadManifest("Paketangaben fehlen.", "package details missing.");
            var url = Str(pk, "url"); var sha = Str(pk, "sha256");
            if (string.IsNullOrWhiteSpace(url) || !Uri.TryCreate(manifestUri, url, out var pu)) throw BadManifest("Paket-Adresse ungültig.", "package address invalid.");
            if (!IsAllowed(pu) || !SameOrigin(pu, manifestUri)) throw new UpdateException("origin", Tx.T("Die Paket-Adresse zeigt auf einen fremden Server und wird abgelehnt.", "The package address points to a foreign server and is refused."));
            if (!pk.TryGetProperty("size", out var sz) || sz.ValueKind != JsonValueKind.Number || !sz.TryGetInt64(out var size) || size <= 0 || size > MaxPackage) throw BadManifest("Größe ungültig.", "size invalid.");
            if (sha == null || !Regex.IsMatch(sha, @"^[0-9a-fA-F]{64}\z")) throw BadManifest("Prüfsumme ungültig.", "checksum invalid.");
            return new UpdateManifest(ver!, date, min, pu, size, sha.ToLowerInvariant(), Notes(root, "de"), Notes(root, "en"), page, true);
        }
    }

    /* ---------------- Suchen ---------------- */
    /* zuletzt gefundene, geprueft signierte neuere Fassung (nur im Speicher): "Zur Download-Seite" und "Spaeter" wirken nur darauf, die Oberflaeche nennt nie Adressen */
    public static UpdateManifest? LastFound;

    /* laedt manifest.json und die Signatur, prueft ZUERST die Signatur und liest erst danach das JSON */
    static async Task<UpdateManifest> LoadManifest(int timeoutMs, CancellationToken ct)
    {
        var mu = ManifestUri ?? throw new UpdateException("off", Tx.T("Die Aktualisierung ist in dieser Fassung nicht eingerichtet.", "Updating is not set up in this version."));
        var raw = await FetchBytes(mu, MaxManifest, timeoutMs, ct);
        var sigUri = new UriBuilder(mu) { Path = mu.AbsolutePath + ".sig" }.Uri;
        byte[] sigRaw;
        try { sigRaw = await FetchBytes(sigUri, 1024, timeoutMs, ct); }
        catch (UpdateException ex) when (ex.Code == "http") { throw new UpdateException("sig", Tx.T("Die Signatur des Manifests fehlt. Es wird nichts installiert.", "The manifest signature is missing. Nothing will be installed."), ex); }
        if (!VerifySignature(raw, Encoding.ASCII.GetString(sigRaw), PublicKeySpkiB64))
            throw new UpdateException("sig", Tx.T("Die Signatur des Manifests ist ungültig. Es wird nichts installiert.", "The manifest signature is invalid. Nothing will be installed."));
        return ParseManifest(raw, mu, !Notify);   // erst nach der Signaturpruefung lesen
    }

    /* Suche beim Start (Freigabe R6): hoechstens einmal in 24 Stunden, kurze Zeitgrenze, nie ein Fehlertext. Ergebnis: {ok, status, ...} oder {ok:false, silent:true}. */
    public static async Task<Dictionary<string, object?>> StartupCheckAsync(int id, CancellationToken ct)
    {
        var r = await CheckCore(id, 8000, ct);
        return r;
    }
    public static Task<Dictionary<string, object?>> CheckAsync(int id, CancellationToken ct) => CheckCore(id, 20000, ct);

    static async Task<Dictionary<string, object?>> CheckCore(int id, int timeoutMs, CancellationToken ct)
    {
        Pending = null; LastFound = null;
        var m = await LoadManifest(timeoutMs, ct);
        UpdVersion.TryParse(CurrentVersion, out var cur); UpdVersion.TryParse(m.Version, out var nv);
        var r = new Dictionary<string, object?> { ["id"] = id, ["ok"] = true, ["current"] = CurrentVersion };
        if (UpdVersion.Compare(nv, cur) <= 0)
        {
            // gleich oder aelter (auch ein erneut ausgespielter alter Stand): kein Downgrade, nichts anbieten
            r["status"] = "current"; r["older"] = UpdVersion.Compare(nv, cur) < 0;
            return r;
        }
        if (Notify)
        {
            // nur benachrichtigen: nichts vorbereiten (Pending bleibt leer), nur merken, was "Zur Download-Seite" oeffnen darf
            LastFound = m;
            r["status"] = "new"; r["version"] = m.Version; r["date"] = m.Date; r["size"] = 0; r["notify"] = true;
            r["page"] = m.Page != null; r["pageHost"] = m.Page?.Host;
            r["dismissed"] = UpdateNotify.Hidden(m.Version, UpdateNotify.Load().Dismissed);
            r["notes"] = (Tx.En ? (m.NotesEn.Length > 0 ? m.NotesEn : m.NotesDe) : (m.NotesDe.Length > 0 ? m.NotesDe : m.NotesEn));
            return r;
        }
        if (m.MinVersion != null) { UpdVersion.TryParse(m.MinVersion, out var mv); if (UpdVersion.Compare(cur, mv) < 0) throw new UpdateException("old", Tx.T($"Diese Fassung ist zu alt für ein direktes Update (nötig: mindestens {m.MinVersion}). Bitte die aktuelle Fassung von Hand installieren.", $"This version is too old for a direct update (at least {m.MinVersion} is required). Please install the current version by hand.")); }
        Pending = m;
        r["status"] = "new"; r["version"] = m.Version; r["date"] = m.Date; r["size"] = m.Size;
        r["notes"] = (Tx.En ? (m.NotesEn.Length > 0 ? m.NotesEn : m.NotesDe) : (m.NotesDe.Length > 0 ? m.NotesDe : m.NotesEn));
        return r;
    }

    /* ---------------- Vorbereiten: laden, pruefen, entpacken ---------------- */
    sealed class Throttle { readonly Stopwatch sw = Stopwatch.StartNew(); long last = -1000; public bool Ok(bool force = false) { if (force || sw.ElapsedMilliseconds - last >= 120) { last = sw.ElapsedMilliseconds; return true; } return false; } }

    static bool CanWrite(string dir)
    {
        try
        {
            var f = Path.Combine(dir, ".pm-write-test-" + Guid.NewGuid().ToString("N")[..8]);
            File.WriteAllText(f, "x"); File.Delete(f); return true;
        }
        catch { return false; }
    }
    static long FreeSpace(string path)
    {
        try { return new DriveInfo(Path.GetPathRoot(Path.GetFullPath(path))!).AvailableFreeSpace; } catch { return long.MaxValue; }
    }
    static bool IsDiskFull(IOException io) { int h = io.HResult & 0xFFFF; return h == 112 || h == 39; }
    static UpdateException MapIo(Exception ex) => ex switch
    {
        UpdateException u => u,
        UnauthorizedAccessException => new UpdateException("perm", Tx.T("Kein Schreibzugriff auf den Programmordner.", "No write access to the program folder."), ex),
        IOException io when IsDiskFull(io) => new UpdateException("disk", Tx.T("Nicht genug Speicherplatz.", "Not enough disk space."), ex),
        IOException io => new UpdateException("io", Tx.T("Dateifehler: ", "File error: ") + io.Message, ex),
        InvalidDataException => new UpdateException("zip", Tx.T("Das Paket ist kein gültiges Zip-Archiv.", "The package is not a valid zip archive."), ex),
        _ => new UpdateException("internal", Tx.T("Unerwarteter Fehler: ", "Unexpected error: ") + ex.Message, ex)
    };

    static void TryDeleteDir(string d) { try { if (Directory.Exists(d)) Directory.Delete(d, true); } catch { } }
    static void TryDeleteFile(string f) { try { if (File.Exists(f)) File.Delete(f); } catch { } }

    public static async Task PrepareAsync(Action<string, long, long> progress, CancellationToken ct)
    {
        var m = Pending ?? throw new UpdateException("state", Tx.T("Zuerst nach Aktualisierungen suchen.", "Check for updates first."));
        StagedVersion = null;
        UpdVersion.TryParse(CurrentVersion, out var cur); UpdVersion.TryParse(m.Version, out var nv);
        if (UpdVersion.Compare(nv, cur) <= 0) throw new UpdateException("state", Tx.T("Die Version ist nicht neuer als die installierte.", "The version is not newer than the installed one."));
        string appDir = AppDir, parent = Path.GetDirectoryName(appDir) ?? appDir;
        if (!CanWrite(appDir) || !CanWrite(parent))
            throw new UpdateException("perm", Tx.T("Der Programmordner ist schreibgeschützt (oder der Ordner darüber). Zum Aktualisieren braucht Peppermoth Schreibrechte dort.", "The program folder is write-protected (or the folder above it). Updating needs write access there."));
        var tmpDir = Path.Combine(Path.GetTempPath(), "pm-update");
        string zipPath = Path.Combine(tmpDir, "pkg-" + m.Version + "-" + Guid.NewGuid().ToString("N")[..8] + ".zip");
        try
        {
            Directory.CreateDirectory(tmpDir);
            if (FreeSpace(tmpDir) < m.Size + (32L << 20)) throw new UpdateException("disk", Tx.T("Nicht genug Speicherplatz für den Download.", "Not enough disk space for the download."));
            await DownloadAsync(m, zipPath, progress, ct);
            progress("verify", 0, 0);
            await Task.Run(() => Extract(zipPath, NewDir, m, progress, ct), ct);
            StagedVersion = m.Version;
        }
        catch (OperationCanceledException) { TryDeleteDir(NewDir); throw; }
        catch (Exception ex) { TryDeleteDir(NewDir); throw MapIo(ex); }
        finally { TryDeleteFile(zipPath); }
    }

    static async Task DownloadAsync(UpdateManifest m, string zipPath, Action<string, long, long> progress, CancellationToken ct)
    {
        using var r = await GetAsync(m.PackageUri, ManifestUri!, ct);
        var len = r.Content.Headers.ContentLength;
        if (len != null && len != m.Size) throw new UpdateException("size", Tx.T("Die Größe des Pakets stimmt nicht mit dem Manifest überein.", "The package size does not match the manifest."));
        await using var s = await r.Content.ReadAsStreamAsync(ct);
        await using var fs = new FileStream(zipPath, FileMode.Create, FileAccess.Write, FileShare.None);
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buf = new byte[81920]; long total = 0; var th = new Throttle();
        progress("download", 0, m.Size);
        while (true)
        {
            int n;
            using (var stall = CancellationTokenSource.CreateLinkedTokenSource(ct))
            {
                stall.CancelAfter(30000);
                try { n = await s.ReadAsync(buf, stall.Token); }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new UpdateException("net", Tx.T("Der Download stockt und wurde abgebrochen.", "The download stalled and was aborted.")); }
                catch (IOException ex) { throw new UpdateException("size", Tx.T("Der Download wurde unterbrochen.", "The download was interrupted."), ex); }
            }
            if (n == 0) break;
            total += n;
            if (total > m.Size) throw new UpdateException("size", Tx.T("Das Paket ist größer als im Manifest angegeben.", "The package is larger than stated in the manifest."));
            await fs.WriteAsync(buf.AsMemory(0, n), ct);
            sha.AppendData(buf, 0, n);
            if (th.Ok()) progress("download", total, m.Size);
        }
        await fs.FlushAsync(ct);
        progress("download", total, m.Size);
        if (total != m.Size) throw new UpdateException("size", Tx.T($"Der Download ist unvollständig ({total} von {m.Size} Bytes).", $"The download is incomplete ({total} of {m.Size} bytes)."));
        progress("verify", 0, 0);
        var hash = Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
        if (hash != m.Sha256) throw new UpdateException("hash", Tx.T("Die Prüfsumme des Pakets stimmt nicht. Es wird nichts installiert.", "The package checksum does not match. Nothing will be installed."));
    }

    /* Zielpfad eines Zip-Eintrags unterhalb von root; wirft bei Pfadausbruch (.., absolute Pfade, Laufwerke, Datenstroeme) */
    public static string SafeEntryPath(string root, string name)
    {
        var n = name.Replace('\\', '/');
        var bad = new UpdateException("zip", Tx.T("Das Paket enthält einen unzulässigen Pfad und wird abgelehnt: ", "The package contains an illegal path and is refused: ") + (name.Length > 80 ? name[..80] : name));
        if (n.Length == 0 || n.StartsWith('/') || n.Contains(':') || n.Any(char.IsControl)) throw bad;
        foreach (var seg in n.Split('/')) if (seg == "..") throw bad;
        var rootFull = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)) + Path.DirectorySeparatorChar;
        var full = Path.GetFullPath(Path.Combine(rootFull, n));
        if (!full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase)) throw bad;
        return full;
    }

    static void Extract(string zipPath, string root, UpdateManifest m, Action<string, long, long> progress, CancellationToken ct)
    {
        using var zip = ZipFile.OpenRead(zipPath);
        var entries = zip.Entries;
        if (entries.Count == 0 || entries.Count > 20000) throw new UpdateException("zip", Tx.T("Das Paket ist leer oder hat zu viele Dateien.", "The package is empty or has too many files."));
        long total = 0;
        foreach (var e in entries) { SafeEntryPath(root, e.FullName); total += e.Length; if (total > MaxUnpacked) throw new UpdateException("zip", Tx.T("Das Paket ist entpackt zu groß.", "The package is too large when unpacked.")); }   // alles pruefen, bevor etwas geschrieben wird
        var parent = Path.GetDirectoryName(Path.GetFullPath(root)) ?? root;
        if (FreeSpace(parent) < total + (64L << 20)) throw new UpdateException("disk", Tx.T("Nicht genug Speicherplatz zum Entpacken.", "Not enough disk space to unpack."));
        TryDeleteDir(root);
        Directory.CreateDirectory(root);
        long done = 0; int idx = 0; var th = new Throttle(); var buf = new byte[81920];
        foreach (var e in entries)
        {
            ct.ThrowIfCancellationRequested();
            var target = SafeEntryPath(root, e.FullName);
            if (e.FullName.EndsWith('/') || e.FullName.EndsWith('\\')) { Directory.CreateDirectory(target); continue; }
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            long written = 0;
            using (var src = e.Open())
            using (var dst = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                int n;
                while ((n = src.Read(buf, 0, buf.Length)) > 0)
                {
                    written += n;
                    if (written > e.Length) throw new UpdateException("zip", Tx.T("Das Paket ist beschädigt (Größenangabe stimmt nicht).", "The package is damaged (size mismatch)."));
                    dst.Write(buf, 0, n);
                    ct.ThrowIfCancellationRequested();
                }
            }
            done += written; idx++;
            if (th.Ok()) progress("stage", done, total);
        }
        progress("stage", total, total);
        var exe = Path.Combine(root, "Peppermoth.exe");
        if (!File.Exists(exe) || !File.Exists(Path.Combine(root, "web", "index.html")))
            throw new UpdateException("zip", Tx.T("Das Paket enthält nicht die erwarteten Programmdateien (Peppermoth.exe, web\\index.html).", "The package does not contain the expected program files (DotLab.exe, web\\index.html)."));
        var fv = FileVersionInfo.GetVersionInfo(exe);
        var pv = new[] { fv.FileMajorPart, fv.FileMinorPart, fv.FileBuildPart, fv.FilePrivatePart };
        UpdVersion.TryParse(m.Version, out var want);
        if (UpdVersion.Compare(pv, want) != 0)
            throw new UpdateException("zip", Tx.T($"Die Version im Paket ({UpdVersion.Format(pv)}) passt nicht zum Manifest ({m.Version}).", $"The version inside the package ({UpdVersion.Format(pv)}) does not match the manifest ({m.Version})."));
    }

    /* Version einer Exe-Datei (fuer "Vorige Version"), sonst null */
    public static string? VersionOfExe(string exe)
    {
        try
        {
            if (!File.Exists(exe)) return null;
            var fv = FileVersionInfo.GetVersionInfo(exe);
            return UpdVersion.Format(new[] { fv.FileMajorPart, fv.FileMinorPart, fv.FileBuildPart, fv.FilePrivatePart });
        }
        catch { return null; }
    }
    /* Freigabe R5: Urheberrechtszeile aus den Metadaten der Exe (Quelle: packaging/inhaber.json ueber tools/release.js), fuer "Ueber Peppermoth" */
    static string Rights() { try { return System.Reflection.CustomAttributeExtensions.GetCustomAttribute<System.Reflection.AssemblyCopyrightAttribute>(typeof(Updater).Assembly)?.Copyright ?? ""; } catch { return ""; } }
    public static string? PreviousVersion() => Directory.Exists(PrevDir) ? VersionOfExe(Path.Combine(PrevDir, "Peppermoth.exe")) : null;

    /* Antwort auf "updateInfo": rein lokal, kein Netz */
    public static Dictionary<string, object?> Info(int id)
    {
        var d = new Dictionary<string, object?>
        {
            ["id"] = id, ["ok"] = true, ["version"] = CurrentVersion, ["available"] = Available,
            ["rights"] = Rights(), ["previous"] = Notify ? null : PreviousVersion(), ["staged"] = StagedVersion != null && Directory.Exists(NewDir) ? StagedVersion : null, ["busy"] = Busy,
            ["mode"] = Notify ? "notify" : "install"
        };
        if (Notify) { var ns = UpdateNotify.Load(); d["lastCheck"] = ns.LastCheck; d["dismissed"] = ns.Dismissed; }
        d["notice"] = UpdateApply.NoticeView();
        return d;
    }

    /* Diagnose: Peppermoth.exe --update-selftest <faelle.json> <ergebnis.json>. Fuehrt die echten Pruefungen (Version, Manifest, Signatur, Zip-Pfad, Adresse) ohne Netz
       und ohne Oberflaeche aus. Faelle: [{op:"cmp",a,b} | {op:"manifest",url,text} | {op:"sig",text,sig,key} | {op:"entry",root,name} | {op:"allowed",url}] */
    public static void SelfTest(string inFile, string outFile)
    {
        var res = new List<object?>();
        using var doc = JsonDocument.Parse(File.ReadAllText(inFile));
        foreach (var c in doc.RootElement.EnumerateArray())
        {
            string S(string k) => c.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
            try
            {
                switch (S("op"))
                {
                    case "cmp": res.Add(UpdVersion.TryParse(S("a"), out var a) && UpdVersion.TryParse(S("b"), out var b) ? UpdVersion.Compare(a, b) : null); break;
                    case "manifest":
                    {
                        var m = ParseManifest(Encoding.UTF8.GetBytes(S("text")), new Uri(S("url")), S("notify") != "1");
                        res.Add(new { ok = true, version = m.Version, pkg = m.PackageUri.AbsoluteUri, size = m.Size, notes = m.NotesDe.Length + m.NotesEn.Length, min = m.MinVersion, page = m.Page?.AbsoluteUri });
                        break;
                    }
                    case "gate": res.Add(UpdateNotify.Due(S("last") == "" ? null : S("last"), DateTime.Parse(S("now"), System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal))); break;
                    case "hidden": res.Add(UpdateNotify.Hidden(S("found"), S("dismissed") == "" ? null : S("dismissed"))); break;
                    case "sig": res.Add(VerifySignature(Encoding.UTF8.GetBytes(S("text")), S("sig"), S("key"))); break;
                    case "entry": res.Add(new { ok = true, path = SafeEntryPath(S("root"), S("name")) }); break;
                    case "allowed": res.Add(Uri.TryCreate(S("url"), UriKind.Absolute, out var u) && IsAllowed(u)); break;
                    default: res.Add(new { ok = false, code = "op" }); break;
                }
            }
            catch (UpdateException ex) { res.Add(new { ok = false, code = ex.Code }); }
            catch (Exception ex) { res.Add(new { ok = false, code = "exception", error = ex.GetType().Name }); }
        }
        File.WriteAllText(outFile, JsonSerializer.Serialize(res));
    }

    /* "Zur Download-Seite": oeffnet die zuletzt gefundene, signierte Seite im Standardbrowser. Test-Schalter PEPPERMOTH_UPDATE_OPENLOG=<datei>: Adresse nur dort protokollieren, nichts oeffnen. */
    public static bool OpenPage()
    {
        var m = LastFound; var p = m?.Page;
        if (m == null || p == null || ManifestUri == null || ParsePage(p.AbsoluteUri, ManifestUri) == null) return false;
        var log = Environment.GetEnvironmentVariable("PEPPERMOTH_UPDATE_OPENLOG");
        try
        {
            if (!string.IsNullOrWhiteSpace(log)) File.AppendAllText(log, p.AbsoluteUri + Environment.NewLine);
            else Process.Start(new ProcessStartInfo(p.AbsoluteUri) { UseShellExecute = true });
            return true;
        }
        catch { return false; }
    }

    public static Dictionary<string, object?> Fail(int id, Exception ex)
    {
        var u = ex is OperationCanceledException ? new UpdateException("cancel", Tx.T("Abgebrochen.", "Cancelled.")) : MapIo(ex);
        UpdateApply.Log("Fehler " + u.Code + ": " + u.Message);
        return new Dictionary<string, object?> { ["id"] = id, ["ok"] = false, ["code"] = u.Code, ["error"] = u.Message };
    }
}

/* Anbindung an die Weboberflaeche. Alle Befehle beginnen mit "update". Die Seite liefert nie Adressen oder Pfade: Installation und Neustart wirken nur auf das zuvor gepruefte Manifest. */
static class UpdateBridge
{
    static CancellationTokenSource? cts;

    public static bool Handle(string cmd, int id, JsonElement m, Action<object> reply, Form owner)
    {
        void Post(object o) { try { owner.BeginInvoke(() => reply(o)); } catch { } }
        switch (cmd)
        {
            case "updateInfo": reply(Updater.Info(id)); return true;
            case "updateCheck":
            case "updateInstall":
            {
                if (cmd == "updateInstall" && Updater.Notify) { reply(new Dictionary<string, object?> { ["id"] = id, ["ok"] = false, ["code"] = "notify", ["error"] = Tx.T("Peppermoth lädt Aktualisierungen nicht selbst herunter.", "Peppermoth does not download updates by itself.") }); return true; }
                if (Updater.Busy) { reply(new Dictionary<string, object?> { ["id"] = id, ["ok"] = false, ["code"] = "busy", ["error"] = Tx.T("Es läuft schon ein Vorgang.", "An operation is already running.") }); return true; }
                Updater.Busy = true; cts = new CancellationTokenSource(); var ct = cts.Token; bool install = cmd == "updateInstall";
                _ = Task.Run(async () =>
                {
                    try
                    {
                        if (!install) Post(await Updater.CheckAsync(id, ct));
                        else
                        {
                            await Updater.PrepareAsync((phase, done, total) => Post(new { type = "updateProgress", phase, done, total }), ct);
                            Post(new Dictionary<string, object?> { ["id"] = id, ["ok"] = true, ["ready"] = true, ["version"] = Updater.StagedVersion });
                        }
                    }
                    catch (Exception ex) { Post(Updater.Fail(id, ex)); }
                    finally { Updater.Busy = false; }
                });
                return true;
            }
            case "updateStartupCheck":
            {
                // Suche beim Start: hoechstens einmal in 24 Stunden, nur im Benachrichtigungs-Modus und nur mit Adresse; still bei jedem Fehler
                if (!Updater.Available || !Updater.Notify) { reply(new Dictionary<string, object?> { ["id"] = id, ["ok"] = true, ["skipped"] = "off" }); return true; }
                var ns = UpdateNotify.Load();
                if (Updater.Busy || !UpdateNotify.Due(ns.LastCheck, DateTime.UtcNow)) { reply(new Dictionary<string, object?> { ["id"] = id, ["ok"] = true, ["skipped"] = "recent" }); return true; }
                ns.LastCheck = DateTime.UtcNow.ToString("o"); UpdateNotify.Save(ns);   // vor der Anfrage merken: auch ein Fehlversuch zaehlt
                Updater.Busy = true;
                _ = Task.Run(async () =>
                {
                    try
                    {
                        using var c = new CancellationTokenSource(TimeSpan.FromSeconds(15));
                        Post(await Updater.StartupCheckAsync(id, c.Token));
                    }
                    catch (Exception ex) { UpdateApply.Log("Start-Suche: " + ex.Message); Post(new Dictionary<string, object?> { ["id"] = id, ["ok"] = false, ["silent"] = true }); }
                    finally { Updater.Busy = false; }
                });
                return true;
            }
            case "updateDismiss":
            {
                var f = Updater.LastFound;
                if (f == null) { reply(new { id, ok = false }); return true; }
                var ns = UpdateNotify.Load();
                if (!(ns.Dismissed != null && UpdateNotify.Hidden(f.Version, ns.Dismissed))) { ns.Dismissed = f.Version; UpdateNotify.Save(ns); }
                reply(new { id, ok = true, dismissed = ns.Dismissed });
                return true;
            }
            case "updateOpenPage": reply(new { id, ok = Updater.OpenPage() }); return true;
            case "updateCancel": try { cts?.Cancel(); } catch { } reply(new { id, ok = true }); return true;
            case "updateRestart":
            case "updateRestore":
            {
                bool restore = cmd == "updateRestore";
                try
                {
                    if (Updater.Busy) throw new UpdateException("busy", Tx.T("Es läuft schon ein Vorgang.", "An operation is already running."));
                    if (!restore && (Updater.StagedVersion == null || !Directory.Exists(Updater.NewDir))) throw new UpdateException("state", Tx.T("Es ist keine neue Version vorbereitet.", "No new version is prepared."));
                    var prev = Updater.PreviousVersion();
                    if (restore && prev == null) throw new UpdateException("state", Tx.T("Es gibt keine vorige Version.", "There is no previous version."));
                    UpdateApply.StartHandoff(restore ? "restore" : "update", Updater.CurrentVersion, restore ? prev! : Updater.StagedVersion!);
                }
                catch (Exception ex) { reply(Updater.Fail(id, ex)); return true; }
                reply(new { id, ok = true });
                try { owner.BeginInvoke(() => AppCtx.I.QuitForUpdate()); } catch { }
                return true;
            }
            case "updateHealthy": UpdateApply.MarkHealthy(); AppCtx.I.Main?.MarkReady(); reply(new { id, ok = true }); return true;
            case "updateAck": UpdateApply.ClearNotice(); reply(new { id, ok = true }); return true;
        }
        return false;
    }
}
