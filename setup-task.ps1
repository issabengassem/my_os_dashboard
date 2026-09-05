# Registers the HermesDashboard logon task (runs start-hidden.ps1, no console window).
$workdir = Split-Path -Parent $MyInvocation.MyCommand.Path
$action = New-ScheduledTaskAction `
  -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$workdir\start-hidden.ps1`"" `
  -WorkingDirectory $workdir
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName "HermesDashboard" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Output "Task registered:"
schtasks /Query /TN "HermesDashboard"
