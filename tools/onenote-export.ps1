# Exportiert OneNote-Notizbücher (nur lesend) nach import\onenote\
# Je Seite: <Notizbuch>\<Abschnitt>\<Nr>_<Titel>\page.xml + Bilder (bild_1.png ...) + text.txt
# Papierkorb wird übersprungen. index.json enthält alle exportierten Seiten.
# Aufruf: powershell -File tools\onenote-export.ps1 [-Notebooks "PC","Restaurants"]
param(
  [string[]]$Notebooks = @("Important 2 Know", "PC", "Bibelflash", "Fototechnik", "Restaurants", "Gedichte", "Autos"),
  [string]$Ziel = (Join-Path $PSScriptRoot "..\import\onenote")
)
$ErrorActionPreference = "Stop"
$Ziel = [IO.Path]::GetFullPath($Ziel)
function Get-SafeName([string]$s) { ($s -replace '[\\/:*?"<>|]', '_').Trim().TrimEnd('.') -replace '\s+', ' ' }

$on = New-Object -ComObject OneNote.Application
[string]$xml = ""; $on.GetHierarchy("", 4, [ref]$xml); [xml]$h = $xml

$index = @()
foreach ($name in $Notebooks) {
  $nb = $h.SelectNodes("//*[local-name()='Notebook' and @name='$name']")[0]
  if (-not $nb) { Write-Warning "Notizbuch '$name' nicht gefunden"; continue }
  foreach ($sec in $nb.SelectNodes(".//*[local-name()='Section']")) {
    if ($sec.isInRecycleBin -eq "true" -or $sec.ParentNode.isRecycleBin -eq "true") { continue }
    # Abschnittsgruppen als Pfad davor
    $gruppen = @(); $p = $sec.ParentNode
    while ($p -and $p.LocalName -eq 'SectionGroup') { $gruppen = ,$p.name + $gruppen; $p = $p.ParentNode }
    $abschnitt = (($gruppen + $sec.name) -join " - ")
    $i = 0
    foreach ($pg in $sec.SelectNodes("./*[local-name()='Page']")) {
      $i++
      $titel = if ($pg.name) { $pg.name } else { "Ohne Titel" }
      $kurz = Get-SafeName $titel
      if ($kurz.Length -gt 60) { $kurz = $kurz.Substring(0, 60) }
      $kurz = $kurz.TrimEnd(' ', '.')
      $rel = Join-Path (Get-SafeName $name) (Join-Path (Get-SafeName $abschnitt) ("{0:D3}_{1}" -f $i, $kurz))
      $dir = Join-Path $Ziel $rel
      New-Item -ItemType Directory -Force $dir | Out-Null
      [string]$c = ""; $on.GetPageContent($pg.ID, [ref]$c, 1); [xml]$px = $c
      $n = 0
      foreach ($img in $px.SelectNodes("//*[local-name()='Image']")) {
        $data = $img.SelectSingleNode("./*[local-name()='Data']")
        if (-not $data) { continue }
        $n++; $ext = if ($img.format) { $img.format } else { "png" }
        [IO.File]::WriteAllBytes((Join-Path $dir "bild_$n.$ext"), [Convert]::FromBase64String($data.InnerText))
        $data.InnerText = "bild_$n.$ext"
      }
      # Angehängte Dateien (PDF ...) mitnehmen, soweit OneNote sie lokal zwischengespeichert hat
      $a = 0
      foreach ($f in $px.SelectNodes("//*[local-name()='InsertedFile']")) {
        $a++
        $quelle = $f.pathCache
        if ($quelle -and (Test-Path $quelle)) {
          $dname = "datei_${a}_" + (Get-SafeName $f.preferredName)
          Copy-Item $quelle (Join-Path $dir $dname)
          $f.SetAttribute("exportiert", $dname)
        }
      }
      $px.Save((Join-Path $dir "page.xml"))
      $text = ($px.SelectNodes("//*[local-name()='T']") | ForEach-Object {
        ($_.InnerText -replace '<br\s*/?>', "`n" -replace '<[^>]+>', '') -replace '&nbsp;', ' ' -replace '&amp;', '&' }) -join "`n"
      [IO.File]::WriteAllText((Join-Path $dir "text.txt"), $text, [Text.Encoding]::UTF8)
      $index += [pscustomobject]@{ notizbuch = $name; abschnitt = $abschnitt; titel = $titel; ebene = [int]$pg.pageLevel
        ordner = $rel; bilder = $n; dateien = $a; textZeichen = $text.Length; erstellt = $pg.dateTime; geaendert = $pg.lastModifiedTime }
    }
  }
  $neu = @($index | Where-Object { $_.notizbuch -eq $name })
  "Exportiert ($name): $($neu.Count) Seiten, $(($neu | Measure-Object bilder -Sum).Sum) Bilder"
}
ConvertTo-Json @($index) -Depth 3 | Out-File (Join-Path $Ziel "index.json") -Encoding utf8
