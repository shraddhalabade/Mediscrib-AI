# MediScribe-AI Service Health Check Script (PowerShell)
# Tests connectivity to all Docker services

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  MediScribe-AI Service Health Check" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

function Test-Service {
    param (
        [string]$Name,
        [string]$Url,
        [string]$Port
    )

    Write-Host ("{0,-15} (port {1}): " -f $Name, $Port) -NoNewline

    try {
        $response = Invoke-WebRequest -Uri $Url -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
        if ($response.StatusCode -eq 200) {
            Write-Host "OK" -ForegroundColor Green -NoNewline
            Write-Host " (HTTP $($response.StatusCode))"
            return $true
        } else {
            Write-Host "WARNING" -ForegroundColor Yellow -NoNewline
            Write-Host " (HTTP $($response.StatusCode))"
            return $false
        }
    }
    catch {
        Write-Host "FAILED" -ForegroundColor Red -NoNewline
        Write-Host " (Connection refused)"
        return $false
    }
}

Write-Host "Checking services..."
Write-Host ""

$failed = 0

# Check Web (React Vite)
if (-not (Test-Service -Name "Web" -Url "http://localhost:3000" -Port "3000")) { $failed++ }

# Check API (Node Express)
if (-not (Test-Service -Name "API" -Url "http://localhost:4000/health" -Port "4000")) { $failed++ }

# Check AI-Engine (FastAPI)
if (-not (Test-Service -Name "AI-Engine" -Url "http://localhost:8000/health" -Port "8000")) { $failed++ }

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan

if ($failed -eq 0) {
    Write-Host "All services are running!" -ForegroundColor Green
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Service URLs:"
    Write-Host "  Web:        http://localhost:3000"
    Write-Host "  API:        http://localhost:4000/api/v1/status"
    Write-Host "  AI-Engine:  http://localhost:8000/api/v1/status"
    Write-Host "  API Docs:   http://localhost:8000/docs"
    exit 0
} else {
    Write-Host "$failed service(s) failed health check" -ForegroundColor Red
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Troubleshooting:"
    Write-Host "  1. Ensure Docker is running"
    Write-Host "  2. Run: docker-compose up --build"
    Write-Host "  3. Check logs: docker-compose logs -f"
    exit 1
}
