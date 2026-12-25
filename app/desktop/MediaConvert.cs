using System.IO;
using System.Diagnostics;
using System.Globalization;
using System.Text.Json;

namespace DotLab;

/* Converts media the browser engine cannot decode (ProRes, DNxHD, AVI/WMV/MPEG-2, HEIC, RAW, PSD, JPEG-XL, PIZ-EXR, …)
   into something it can: H.264 MP4 for video (HDR is tone-mapped), PNG or float PFM for stills.
   Uses ffmpeg when installed and the Windows Imaging Component (incl. HEIF/RAW extensions) as fallback. */
static class MediaConvert
{
    public static readonly string CacheDir = Path.Combine(AppContext.BaseDirectory, "web", "_media");
    static readonly HashSet<string> WicFirst = new(StringComparer.OrdinalIgnoreCase)
        { ".heic", ".heif", ".hif", ".avci", ".dng", ".cr2", ".cr3", ".crw", ".nef", ".nrw", ".arw", ".srf", ".sr2", ".orf", ".rw2", ".raf", ".pef", ".srw", ".x3f", ".3fr", ".erf", ".kdc", ".mos", ".mrw", ".iiq", ".jxr", ".wdp", ".hdp" };

    public record Result(bool ok, string? url, string? ext, string? mime, string? info, string? error);

    public static void CleanCache()
    {
        try
        {
            if (!Directory.Exists(CacheDir)) return;
            foreach (var f in Directory.GetFiles(CacheDir))
                if (File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddHours(-12)) try { File.Delete(f); } catch { }
        }
        catch { }
    }

    static string? Find(string exe)
    {
        var dirs = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries).ToList();
        var la = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        dirs.Add(Path.Combine(la, "Microsoft", "WinGet", "Links"));
        dirs.Add(@"C:\ffmpeg\bin");
        dirs.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "ffmpeg", "bin"));
        dirs.Add(Path.Combine(AppContext.BaseDirectory, "ffmpeg"));
        dirs.Add(Path.Combine(AppCtx.DataDir, "ffmpeg"));   // Freigabe R2: auch im Datenordner (ueberlebt Aktualisierungen, braucht keine Schreibrechte im Programmordner)
        foreach (var d in dirs)
        {
            try { var p = Path.Combine(d.Trim('"'), exe); if (File.Exists(p)) return p; } catch { }
        }
        var pkgs = Path.Combine(la, "Microsoft", "WinGet", "Packages");
        try { if (Directory.Exists(pkgs)) foreach (var p in Directory.EnumerateFiles(pkgs, exe, SearchOption.AllDirectories)) return p; } catch { }
        return null;
    }

    class Probe
    {
        public string Format = "", Codec = "", PixFmt = "", Transfer = "";
        public int W, H; public double Duration; public long Frames; public bool HasVideo;
        public bool Hdr => Transfer is "smpte2084" or "arib-std-b67";
        public bool Float => PixFmt.Contains("f32") || PixFmt.Contains("f16") || PixFmt.Contains("gbrpf") || PixFmt.Contains("gbrapf");
        public bool IsMotion => HasVideo && !Format.Contains("pipe") && Format != "image2" && (Frames > 1 || Duration > 0.25) && Codec is not ("png" or "mjpeg" or "tiff" or "bmp" or "webp" or "exr" or "psd" or "jpegxl" or "dds" or "hdr");
    }

    static async Task<Probe?> RunProbe(string ffprobe, string src)
    {
        var psi = new ProcessStartInfo(ffprobe) { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        foreach (var a in new[] { "-v", "error", "-show_streams", "-show_format", "-of", "json", src }) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi)!;
        // T15: ffprobe darf nicht ewig haengen (30 s)
        using var cts = new CancellationTokenSource(ProbeTimeout);
        string txt;
        try
        {
            var err = p.StandardError.ReadToEndAsync(cts.Token);
            txt = await p.StandardOutput.ReadToEndAsync(cts.Token);
            await p.WaitForExitAsync(cts.Token);
            try { await err; } catch { }
        }
        catch (OperationCanceledException)
        {
            Kill(p);
            throw new TimeoutException(Tx.T("ffprobe: Zeitüberschreitung nach ", "ffprobe: timed out after ") + ProbeTimeout.TotalSeconds + " s");
        }
        if (string.IsNullOrWhiteSpace(txt)) return null;
        using var doc = JsonDocument.Parse(txt);
        var r = new Probe();
        if (doc.RootElement.TryGetProperty("format", out var f))
        {
            r.Format = f.TryGetProperty("format_name", out var fn) ? fn.GetString() ?? "" : "";
            if (f.TryGetProperty("duration", out var du) && double.TryParse(du.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) r.Duration = d;
        }
        if (doc.RootElement.TryGetProperty("streams", out var ss))
            foreach (var s in ss.EnumerateArray())
            {
                if (s.TryGetProperty("codec_type", out var ct) && ct.GetString() == "video" && !r.HasVideo)
                {
                    r.HasVideo = true;
                    r.Codec = s.TryGetProperty("codec_name", out var cn) ? cn.GetString() ?? "" : "";
                    r.PixFmt = s.TryGetProperty("pix_fmt", out var pf) ? pf.GetString() ?? "" : "";
                    r.Transfer = s.TryGetProperty("color_transfer", out var tr) ? tr.GetString() ?? "" : "";
                    r.W = s.TryGetProperty("width", out var w) ? w.GetInt32() : 0;
                    r.H = s.TryGetProperty("height", out var h) ? h.GetInt32() : 0;
                    if (s.TryGetProperty("nb_frames", out var nf) && long.TryParse(nf.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n)) r.Frames = n;
                    if (r.Duration <= 0 && s.TryGetProperty("duration", out var sd) && double.TryParse(sd.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d2)) r.Duration = d2;
                }
            }
        return r;
    }

    static async Task<bool> RunFfmpeg(string ffmpeg, IEnumerable<string> args, double duration, Action<string>? progress, string label)
    {
        var psi = new ProcessStartInfo(ffmpeg) { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        foreach (var a in args) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi)!;
        // T15: Zeitgrenze abhaengig von der Dauer (duration * 4 + 2 min), mindestens 2 min
        var limit = TimeSpan.FromSeconds(Math.Max(120, duration * 4 + 120));
        using var cts = new CancellationTokenSource(limit);
        try
        {
            var err = p.StandardError.ReadToEndAsync(cts.Token);
            string? line; var last = DateTime.MinValue;
            while ((line = await p.StandardOutput.ReadLineAsync(cts.Token)) != null)
            {
                if (progress == null || duration <= 0 || !line.StartsWith("out_time_us=", StringComparison.Ordinal)) continue;
                if (long.TryParse(line.AsSpan(12), NumberStyles.Integer, CultureInfo.InvariantCulture, out var us) && (DateTime.Now - last).TotalMilliseconds > 250)
                {
                    last = DateTime.Now;
                    progress($"{label} … {Math.Clamp(us / 1e6 / duration * 100, 0, 100):0} %");
                }
            }
            await p.WaitForExitAsync(cts.Token);
            try { await err; } catch { }
        }
        catch (OperationCanceledException)
        {
            Kill(p);
            throw new TimeoutException(Tx.T("ffmpeg: Zeitüberschreitung nach ", "ffmpeg: timed out after ") + Math.Round(limit.TotalSeconds) + Tx.T(" s, Vorgang abgebrochen", " s, aborted"));
        }
        return p.ExitCode == 0;
    }

    static readonly TimeSpan ProbeTimeout = TimeSpan.FromSeconds(30);
    static void Kill(Process p) { try { if (!p.HasExited) p.Kill(true); } catch { } }

    static void WicToPng(string src, string dst)
    {
        Exception? fail = null;
        var t = new Thread(() =>
        {
            try
            {
                using var fs = File.OpenRead(src);
                var dec = System.Windows.Media.Imaging.BitmapDecoder.Create(fs, System.Windows.Media.Imaging.BitmapCreateOptions.None, System.Windows.Media.Imaging.BitmapCacheOption.OnLoad);
                var frame = dec.Frames[0];
                var conv = new System.Windows.Media.Imaging.FormatConvertedBitmap(frame, System.Windows.Media.PixelFormats.Bgra32, null, 0);
                var enc = new System.Windows.Media.Imaging.PngBitmapEncoder();
                enc.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(conv));
                using var o = File.Create(dst);
                enc.Save(o);
            }
            catch (Exception ex) { fail = ex; }
        });
        t.SetApartmentState(ApartmentState.STA);
        t.Start(); t.Join();
        if (fail != null) throw fail;
    }

    public static async Task<Result> Convert(string src, Action<string>? progress)
    {
        // Freigabe R4: Der Zwischenspeicher muss unter derselben Adresse wie die Oberflaeche liegen (gleicher Ursprung, sonst sperrt WebGL die Bilder), also im Programmordner.
        // Ist der schreibgeschuetzt (portable Fassung auf einem schreibgeschuetzten Medium), kommt eine klare Meldung statt einer Ausnahme.
        try
        {
            Directory.CreateDirectory(CacheDir);
            var probe = Path.Combine(CacheDir, ".w-" + Guid.NewGuid().ToString("N")[..6]); File.WriteAllText(probe, "x"); File.Delete(probe);
        }
        catch (Exception ex)
        {
            Diag.Log("Umwandlung: Zwischenspeicher nicht beschreibbar (" + CacheDir + "): " + ex.Message);
            return new(false, null, null, null, null, Tx.T("Dieses Format muss umgewandelt werden, aber der Programmordner ist schreibgeschützt. Kopiere Peppermoth in einen beschreibbaren Ordner (das Setup installiert in deinen Benutzerordner) oder lade das Bild in einem Format wie JPG, PNG oder WebP.", "This format has to be converted, but the program folder is read-only. Copy Peppermoth to a writable folder (the setup installs into your user folder) or load the image as JPG, PNG or WebP."));
        }
        var ext = Path.GetExtension(src);
        var id = Guid.NewGuid().ToString("N")[..12];
        var ffmpeg = Find("ffmpeg.exe"); var ffprobe = Find("ffprobe.exe");
        string? wicErr = null;
        Result Img(string file, string info) => new(true, "https://dotlab.local/_media/" + Path.GetFileName(file), Path.GetExtension(file).TrimStart('.'), Path.GetExtension(file) == ".pfm" ? "application/octet-stream" : "image/png", info, null);

        if (WicFirst.Contains(ext))
        {
            progress?.Invoke("Dekodiere mit Windows-Codec …");
            var png = Path.Combine(CacheDir, id + ".png");
            try { WicToPng(src, png); return Img(png, ext.TrimStart('.').ToUpperInvariant() + " (Windows-Codec)"); }
            catch (Exception ex) { wicErr = ex.Message; }
        }
        if (ffmpeg != null)
        {
            var pr = ffprobe != null ? await RunProbe(ffprobe, src) : null;
            if (pr != null && pr.IsMotion)
            {
                var outp = Path.Combine(CacheDir, id + ".mp4");
                var vf = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
                if (pr.Hdr) vf = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p," + vf;
                if (Math.Max(pr.W, pr.H) > 3840) vf += ",scale='if(gt(iw,ih),3840,-2)':'if(gt(iw,ih),-2,3840)'";
                var args = new List<string> { "-hide_banner", "-y", "-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-progress", "pipe:1", "-nostats", outp };
                progress?.Invoke(Tx.T("Konvertiere Video (", "Converting video (") + pr.Codec + ") …");
                if (await RunFfmpeg(ffmpeg, args, pr.Duration, progress, "Konvertiere " + pr.Codec + (pr.Hdr ? " HDR→SDR" : "")))
                    return new(true, "https://dotlab.local/_media/" + id + ".mp4", "mp4", "video/mp4", pr.Codec.ToUpperInvariant() + " " + pr.PixFmt + (pr.Hdr ? " · HDR tonemapped" : "") + " via ffmpeg", null);
                return new(false, null, null, null, null, Tx.T("ffmpeg konnte das Video nicht umwandeln", "ffmpeg could not convert the video"));
            }
            if (pr == null || pr.HasVideo)
            {
                bool fl = pr != null && (pr.Float || ext.Equals(".exr", StringComparison.OrdinalIgnoreCase) || ext.Equals(".hdr", StringComparison.OrdinalIgnoreCase));
                var outp = Path.Combine(CacheDir, id + (fl ? ".pfm" : ".png"));
                var args = fl
                    ? new List<string> { "-hide_banner", "-y", "-i", src, "-frames:v", "1", "-pix_fmt", "gbrpf32le", "-c:v", "pfm", "-f", "image2", outp }
                    : new List<string> { "-hide_banner", "-y", "-i", src, "-frames:v", "1", "-pix_fmt", "rgba", "-f", "image2", outp };
                progress?.Invoke(Tx.T("Dekodiere Bild mit ffmpeg …", "Decoding image with ffmpeg …"));
                if (await RunFfmpeg(ffmpeg, args, 0, null, "") && File.Exists(outp) && new FileInfo(outp).Length > 0)
                    return Img(outp, (pr?.Codec ?? ext.TrimStart('.')).ToUpperInvariant() + (pr != null ? " " + pr.PixFmt : "") + " via ffmpeg");
            }
        }
        if (!WicFirst.Contains(ext))
        {
            var png = Path.Combine(CacheDir, id + ".png");
            try { WicToPng(src, png); return Img(png, ext.TrimStart('.').ToUpperInvariant() + " (Windows-Codec)"); }
            catch (Exception ex) { wicErr = ex.Message; }
        }
        return new(false, null, null, null, null, ffmpeg == null
            ? Msg.FfmpegHint(AppCtx.DataDir, AppContext.BaseDirectory) + (wicErr != null ? Tx.T("; Windows-Codec: ", "; Windows codec: ") + wicErr : "")
            : Tx.T("Format nicht lesbar", "Format not readable") + (wicErr != null ? Tx.T(" (Windows-Codec: ", " (Windows codec: ") + wicErr + ")" : ""));
    }
}
