using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

internal static class UpdateHost
{
    private static int Main(string[] args)
    {
        try
        {
            var serializer = new JavaScriptSerializer();
            var configPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "config.json");
            var config = serializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(configPath));
            if (args.Length == 0 || args[0] != config["origin"])
                return 1;

            using (var reader = new BinaryReader(Console.OpenStandardInput()))
            {
                int length = reader.ReadInt32();
                if (length <= 0 || length > 1024)
                    return 1;
                byte[] bytes = reader.ReadBytes(length);
                if (bytes.Length != length)
                    return 1;

                var request = serializer.Deserialize<Dictionary<string, string>>(Encoding.UTF8.GetString(bytes));
                string command;
                if (request.Count != 1 || !request.TryGetValue("command", out command) || command != "update")
                    return 1;
            }

            string folder = config["folder"];
            string script = Path.Combine(folder, "Update-PESUClaw.ps1");
            if (!File.Exists(script) || !File.Exists(Path.Combine(folder, "manifest.json")))
            {
                Reply("{\"started\":false}");
                return 0;
            }

            string powershell = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
            var start = new ProcessStartInfo(powershell);
            start.Arguments = "-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "
                + Quote(script) + " -FromBrowser -InstallFolder " + Quote(folder);
            start.UseShellExecute = true;
            start.WindowStyle = ProcessWindowStyle.Hidden;
            start.WorkingDirectory = Path.GetTempPath();
            using (var process = Process.Start(start))
            {
                if (process == null)
                    throw new InvalidOperationException("Could not open the updater");
            }
            Reply("{\"started\":true}");
            return 0;
        }
        catch
        {
            Reply("{\"started\":false}");
            return 1;
        }
    }

    private static string Quote(string path)
    {
        if (path.Contains("\""))
            throw new ArgumentException("Invalid updater path");
        return "\"" + path.TrimEnd('\\') + "\"";
    }

    private static void Reply(string json)
    {
        byte[] payload = Encoding.UTF8.GetBytes(json);
        var writer = new BinaryWriter(Console.OpenStandardOutput());
        writer.Write(payload.Length);
        writer.Write(payload);
        writer.Flush();
    }
}
