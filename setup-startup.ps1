# No-admin autostart: drops a HermesDashboard shortcut into the Startup folder.
$workdir = Split-Path -Parent $MyInvocation.MyCommand.Path
$startup = [IO.Path]::Combine($env:APPDATA, 'Microsoft\Windows\Start Menu\Programs\Startup')
$lnk = Join-Path $startup 'HermesDashboard.lnk'
$w = New-Object -ComObject WScript.Shell
$sc = $w.CreateShortcut($lnk)
$sc.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$sc.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$workdir\start-hidden.ps1`""
$sc.WorkingDirectory = $workdir
$sc.WindowStyle = 7
$sc.Save()
Write-Output "Shortcut created:"
Write-Output $lnk
Test-Path $lnk
