using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace RemoteCli {
/// DeepSeek Harness (DSH, the "DSH NEXT" desktop app): the conversations it keeps, and the bridge it installs beside
/// its own files (the Agents Anywhere ACP bridge), through which another program takes part in them. The bridge
/// follows a conversation in the running DSH: what is said here is said there, and what is said there is shown here.
public static class DshSessions {
    /// Where DSH keeps its conversations and their summaries: ~/.dsh, or the one DSH_HOME names.
    public static string Home {
        get {
            string named = Environment.GetEnvironmentVariable("DSH_HOME");
            return String.IsNullOrWhiteSpace(named) ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".dsh") : named;
        }
    }
    /// Where the bridge plugin keeps what it writes for other programs to find: its launcher and its descriptor.
    public static string BridgeHome {
        get {
            string named = Environment.GetEnvironmentVariable("DSH_AGENT_BRIDGE_HOME");
            return String.IsNullOrWhiteSpace(named) ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".agents-anywhere", "dsh-agent-bridge") : named;
        }
    }
    static readonly Regex SessionPattern = new Regex(@"\Asession-[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\z", RegexOptions.Compiled);
    /// DSH names a conversation `session-` and a UUID; nothing else is one of its ids.
    public static bool ValidSession(string session) { return SessionPattern.IsMatch(session ?? ""); }

    /// How the bridge is started, as DSH wrote it beside its own launcher (`bin/dsh-agent-bridge.json`): the
    /// program (DSH NEXT.exe itself, run as Node), its arguments, and the environment it needs.
    public sealed class Bridge {
        public string Command = "";
        public List<string> Args = new List<string>();
        public Dictionary<string, string> Env = new Dictionary<string, string>();
    }
    /// Null where DSH is not installed or its bridge plugin has not written its descriptor.
    public static Bridge Descriptor() {
        try {
            string file = Path.Combine(BridgeHome, "bin", "dsh-agent-bridge.json");
            if (!File.Exists(file)) return null;
            var reader = new JavaScriptSerializer { MaxJsonLength = 1024 * 1024 };
            var row = reader.Deserialize<Dictionary<string, object>>(File.ReadAllText(file, Encoding.UTF8));
            if (row == null) return null;
            var bridge = new Bridge();
            object value;
            if (row.TryGetValue("command", out value)) bridge.Command = Convert.ToString(value) ?? "";
            if (row.TryGetValue("args", out value) && value is IEnumerable && !(value is string))
                foreach (object one in (IEnumerable)value) bridge.Args.Add(Convert.ToString(one) ?? "");
            if (row.TryGetValue("env", out value) && value is Dictionary<string, object>)
                foreach (var pair in (Dictionary<string, object>)value) bridge.Env[pair.Key] = Convert.ToString(pair.Value) ?? "";
            return bridge.Command.Length > 0 ? bridge : null;
        } catch (IOException) { } catch (UnauthorizedAccessException) { } catch (ArgumentException) { } catch (InvalidOperationException) { }
        return null;
    }
    /// One command line's worth of arguments: each quoted where it has a space, a tab or a quote.
    public static string ArgsLine(IEnumerable<string> args) {
        return String.Join(" ", args.Select(one => String.IsNullOrEmpty(one) || one.IndexOfAny(new[] { ' ', '\t', '"' }) < 0
            ? one : "\"" + one.Replace("\"", "\\\"") + "\""));
    }

    /// What one of its conversations is, as DSH's own summary of it says.
    public sealed class Summary {
        public string Id = "", Title = "", Folder = "";
        public long Updated;
        public DateTime Created = DateTime.UtcNow;
        public bool Named;
    }
    static readonly object gate = new object();
    static readonly Dictionary<string, Tuple<long, long, Summary>> kept = new Dictionary<string, Tuple<long, long, Summary>>(StringComparer.OrdinalIgnoreCase);

    /// The conversations DSH keeps that have something said in them, newest first. Read from the summaries DSH
    /// writes for its own list (`storages/session_projcache/sessions`), so a conversation is found whether or not
    /// the DSH window is open now.
    public static List<Summary> Summaries() {
        var found = new List<Summary>();
        string folder = Path.Combine(Home, "storages", "session_projcache", "sessions");
        if (!Directory.Exists(folder)) return found;
        string[] files;
        try { files = Directory.GetFiles(folder, "session-*.json"); }
        catch (IOException) { return found; }
        catch (UnauthorizedAccessException) { return found; }
        foreach (string file in files) {
            string id = Path.GetFileNameWithoutExtension(file);
            if (!ValidSession(id)) continue;
            Summary item = Cached(file, id);
            if (item != null) found.Add(item);
        }
        found.Sort(delegate(Summary a, Summary b) { return b.Updated.CompareTo(a.Updated); });
        return found;
    }
    /// Where DSH keeps the summary of one conversation, which is also what Pocket Agents reads it from.
    public static string RecordPath(string session) {
        if (!ValidSession(session)) return null;
        string file = Path.Combine(Home, "storages", "session_projcache", "sessions", session + ".json");
        return File.Exists(file) ? file : null;
    }
    static Summary Cached(string file, string id) {
        long length, stamp;
        try { var info = new FileInfo(file); if (!info.Exists) return null; length = info.Length; stamp = info.LastWriteTimeUtc.Ticks; }
        catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
        lock (gate) {
            Tuple<long, long, Summary> saved;
            if (kept.TryGetValue(file, out saved) && saved.Item1 == length && saved.Item2 == stamp) return saved.Item3;
        }
        Summary read = Read(file, id);
        lock (gate) kept[file] = Tuple.Create(length, stamp, read);
        return read;
    }
    static Summary Read(string file, string id) {
        try {
            var reader = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };
            var doc = reader.Deserialize<Dictionary<string, object>>(File.ReadAllText(file, Encoding.UTF8));
            var record = At(doc, "record") as Dictionary<string, object>;
            var rows = At(record, "rows") as Dictionary<string, object>;
            if (rows == null) return null;
            var meta = At(At(rows, "sessionListMetadata"), "val") as Dictionary<string, object>;
            if (meta != null && true.Equals(At(meta, "blank"))) return null;         // opened and nothing said in it yet
            string title = Text(At(At(rows, "title"), "val"));
            string folder = Text(At(At(rows, "workingDirectory"), "val"));
            if (folder.Length == 0) folder = Text(At(At(record, "identity"), "cwd"));
            long created = Number(At(At(record, "identity"), "createdAt"));
            long updated = meta == null ? 0 : Number(At(meta, "lastPromptAt"));
            var turns = At(At(At(rows, "turnOutline"), "val"), "turns") as IEnumerable;
            if (turns != null && !(turns is string)) {
                if (title.Length == 0) {
                    foreach (object one in turns) {
                        string asked = Text(At(one as Dictionary<string, object>, "prompt"));
                        if (asked.Trim().Length > 0) { title = Transcripts.Tidy(asked); break; }
                    }
                }
            }
            if (updated == 0) { try { updated = (long)(File.GetLastWriteTimeUtc(file) - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds; } catch (IOException) { } }
            return new Summary { Id = id, Title = title, Named = title.Length > 0, Folder = folder, Updated = updated, Created = FromMilliseconds(created) };
        } catch (IOException) { } catch (UnauthorizedAccessException) { } catch (ArgumentException) { } catch (InvalidOperationException) { } catch (NullReferenceException) { } catch (InvalidCastException) { }
        return null;
    }
    static object At(object d, string key) {
        var map = d as Dictionary<string, object>;
        object value;
        return map != null && map.TryGetValue(key, out value) ? value : null;
    }
    static string Text(object value) { return value == null ? "" : (Convert.ToString(value) ?? "").Trim(); }
    static long Number(object value) { long number; return value != null && Int64.TryParse(Convert.ToString(value), out number) ? number : 0; }
    static DateTime FromMilliseconds(long ms) {
        if (ms <= 0) return DateTime.UtcNow;
        try { return new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(ms); } catch (ArgumentOutOfRangeException) { return DateTime.UtcNow; }
    }
}
}
