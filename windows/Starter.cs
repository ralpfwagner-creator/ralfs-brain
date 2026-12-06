// Startet „Ralfs Brain“ (GitHub Pages) als eigenes Fenster ohne Browserleiste.
// Gebaut mit tools/windows.ts (csc.exe aus .NET Framework, liegt bei Windows 11 bei).
using System;
using System.Diagnostics;
using System.IO;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("Ralfs Brain")]
[assembly: System.Reflection.AssemblyProduct("Ralfs Brain")]

static class Starter
{
    const string Adresse = "https://ralpfwagner-creator.github.io/ralfs-brain/";

    static string FindeEdge()
    {
        foreach (var basis in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using (var k = basis.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"))
            {
                var pfad = k == null ? null : k.GetValue("") as string;
                if (!string.IsNullOrEmpty(pfad) && File.Exists(pfad)) return pfad;
            }
        }
        foreach (var ordner in new[] { "ProgramFiles(x86)", "ProgramFiles" })
        {
            var pfad = Path.Combine(Environment.GetEnvironmentVariable(ordner) ?? "", @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(pfad)) return pfad;
        }
        return null;
    }

    [STAThread]
    static void Main()
    {
        var edge = FindeEdge();
        if (edge != null)
            Process.Start(new ProcessStartInfo(edge, "--app=" + Adresse) { UseShellExecute = false });
        else // ohne Edge: im Standardbrowser öffnen
            Process.Start(new ProcessStartInfo(Adresse) { UseShellExecute = true });
    }
}
