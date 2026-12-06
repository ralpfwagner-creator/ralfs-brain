// Baut den Windows-Starter und legt die Verknüpfungen an:
//   windows/ralfs-brain.ico     aus app/public/favicon.svg
//   windows/Ralfs Brain.exe     aus windows/Starter.cs (öffnet die Online-App als eigenes Fenster)
//   Startmenü + Desktop:          „Ralfs Brain.lnk“
// Aufruf: npx tsx tools/windows.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const ORDNER = path.resolve("windows");
const ICO = path.join(ORDNER, "ralfs-brain.ico");
const EXE = path.join(ORDNER, "Ralfs Brain.exe");
const CSC = "C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe";

// ICO mit eingebetteten PNGs (von Windows seit Vista unterstützt)
const svg = fs.readFileSync("app/public/favicon.svg");
const groessen = [16, 20, 24, 32, 40, 48, 64, 256];
const bilder = await Promise.all(groessen.map(g => sharp(svg, { density: 72 * g / 32 }).resize(g, g).png().toBuffer()));
const kopf = Buffer.alloc(6 + 16 * bilder.length);
kopf.writeUInt16LE(0, 0); kopf.writeUInt16LE(1, 2); kopf.writeUInt16LE(bilder.length, 4);
let versatz = kopf.length;
bilder.forEach((b, i) => {
  const e = 6 + 16 * i, g = groessen[i] % 256;
  kopf.writeUInt8(g, e); kopf.writeUInt8(g, e + 1);
  kopf.writeUInt16LE(1, e + 4); kopf.writeUInt16LE(32, e + 6);
  kopf.writeUInt32LE(b.length, e + 8); kopf.writeUInt32LE(versatz, e + 12);
  versatz += b.length;
});
fs.writeFileSync(ICO, Buffer.concat([kopf, ...bilder]));

execFileSync(CSC, ["/nologo", "/target:winexe", "/optimize+", `/win32icon:${ICO}`, `/out:${EXE}`, path.join(ORDNER, "Starter.cs")], { stdio: "inherit" });

// Verknüpfungen über WScript.Shell
const ziele = [
  path.join(process.env.APPDATA!, "Microsoft/Windows/Start Menu/Programs/Ralfs Brain.lnk"),
  // Desktop kann nach OneDrive umgeleitet sein – Windows fragen
  path.join(execFileSync("powershell.exe", ["-NoProfile", "-Command", "[Environment]::GetFolderPath('Desktop')"], { encoding: "utf8" }).trim() || path.join(os.homedir(), "Desktop"), "Ralfs Brain.lnk"),
];
const ps = ziele.map(z => `$l = $s.CreateShortcut('${z.replace(/'/g, "''")}'); $l.TargetPath = '${EXE}'; $l.WorkingDirectory = '${ORDNER}'; $l.IconLocation = '${EXE},0'; $l.Description = 'Ralfs Brain'; $l.Save()`).join("; ");
execFileSync("powershell.exe", ["-NoProfile", "-Command", `$s = New-Object -ComObject WScript.Shell; ${ps}`], { stdio: "inherit" });
console.log(`Fertig:\n  ${EXE}\n  ${ziele.join("\n  ")}`);
