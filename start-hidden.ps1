# Starts the Hermes dashboard hidden. Safe to run twice: exits if :3000 listens.
$workdir = Split-Path -Parent $MyInvocation.MyCommand.Path
$up = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($up) { exit 0 }
$p = Start-Process -FilePath "node" -ArgumentList "server.js" -WorkingDirectory $workdir -WindowStyle Hidden -PassThru
$p.Id | Out-File -FilePath (Join-Path $workdir "server.pid") -Encoding ascii -NoNewline
