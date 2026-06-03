#!/bin/bash

# MediScribe-AI Service Health Check Script
# Tests connectivity to all Docker services

set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "============================================"
echo "  MediScribe-AI Service Health Check"
echo "============================================"
echo ""

check_service() {
    local name=$1
    local url=$2
    local port=$3

    printf "%-15s (port %s): " "$name" "$port"

    if response=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 5 "$url" 2>/dev/null); then
        if [ "$response" -eq 200 ]; then
            echo -e "${GREEN}OK${NC} (HTTP $response)"
            return 0
        else
            echo -e "${YELLOW}WARNING${NC} (HTTP $response)"
            return 1
        fi
    else
        echo -e "${RED}FAILED${NC} (Connection refused)"
        return 1
    fi
}

echo "Checking services..."
echo ""

failed=0

# Check Web (React Vite)
check_service "Web" "http://localhost:3000" "3000" || ((failed++))

# Check API (Node Express)
check_service "API" "http://localhost:4000/health" "4000" || ((failed++))

# Check AI-Engine (FastAPI)
check_service "AI-Engine" "http://localhost:8000/health" "8000" || ((failed++))

echo ""
echo "============================================"

if [ $failed -eq 0 ]; then
    echo -e "${GREEN}All services are running!${NC}"
    echo "============================================"
    echo ""
    echo "Service URLs:"
    echo "  Web:        http://localhost:3000"
    echo "  API:        http://localhost:4000/api/v1/status"
    echo "  AI-Engine:  http://localhost:8000/api/v1/status"
    echo "  API Docs:   http://localhost:8000/docs"
    exit 0
else
    echo -e "${RED}$failed service(s) failed health check${NC}"
    echo "============================================"
    echo ""
    echo "Troubleshooting:"
    echo "  1. Ensure Docker is running"
    echo "  2. Run: docker-compose up --build"
    echo "  3. Check logs: docker-compose logs -f"
    exit 1
fi
