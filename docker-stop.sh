#!/bin/bash

# Docker Compose Shutdown Script for ShareCode

echo "🛑 Stopping ShareCode Docker containers..."

docker-compose down -v

echo "✅ All containers stopped and volumes removed."
echo ""
