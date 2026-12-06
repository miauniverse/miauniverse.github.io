# Diagnostic local en lecture seule. Aucun téléchargement, aucun envoi réseau.
$ErrorActionPreference = 'Stop'
$cpu = Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors
$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB,2)
$gpu = Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion
$disk = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object { [pscustomobject]@{ Drive=$_.DeviceID; FreeGiB=[math]::Round($_.FreeSpace/1GB,2) } }
$nvidia = $null
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
 $nvidia = & nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader
}
[pscustomobject]@{ CPU=@($cpu); RAMGiB=$ram; GPU=@($gpu); Nvidia=$nvidia; Disks=@($disk) } | ConvertTo-Json -Depth 5
# Win32_VideoController.AdapterRAM is intentionally omitted: unreliable for large GPUs.
