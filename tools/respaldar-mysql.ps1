param(
  [string]$Servidor = 'localhost',
  [int]$Puerto = 3306,
  [string]$Usuario = 'root',
  [string]$Base = 'aerolinea_db',
  [string]$Carpeta = 'D:\RespaldosAerolinea'
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Carpeta | Out-Null
$Marca = Get-Date -Format 'yyyyMMdd_HHmmss'
$Archivo = Join-Path $Carpeta ($Base + '_v3_' + $Marca + '.sql')
if (Test-Path $Archivo) { throw 'El archivo ya existe; no se sobrescribe.' }
$Argumentos = @(
  "--host=$Servidor", "--port=$Puerto", "--user=$Usuario",
  '--password', '--single-transaction', '--routines', '--triggers', '--events',
  "--result-file=$Archivo", $Base
)
& mysqldump @Argumentos
if ($LASTEXITCODE -ne 0) { throw 'El respaldo falló; no continúes la migración.' }
Get-Item $Archivo | Select-Object Name, Length
Write-Host 'Respaldo terminado. Conserva el archivo; una prueba de restauración se realiza aparte.'
