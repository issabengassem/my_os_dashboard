# Stops the Hermes dashboard via server.pid (written by start-hidden.ps1).
$workdir = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $workdir "server.pid"
if (Test-Path $pidFile) {
  $id = [int](Get-Content $pidFile -Raw)
  Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Output "Stopped."
} else {
  Write-Output "No server.pid - nothing to stop."
}
