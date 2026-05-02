#!/bin/bash

# Docker Compose Startup Script for ShareCode

set -e

echo "🐳 Starting ShareCode Docker containers..."

# Check if .env file exists, if not create from template
if [ ! -f .env ]; then
    echo "📝 Creating .env file from .env.docker..."
    cp .env.docker .env
fi

# Build and start containers
docker compose up -d

echo ""
echo "✅ All containers started successfully!"
echo ""
echo "📊 Service Information:"
echo "   API Server: http://localhost:8000"
echo "   API Docs:   http://localhost:8000/docs"
echo "   ReDoc:      http://localhost:8000/redoc"
echo "   PostgreSQL: localhost:5432"
echo "   Redis:      localhost:6379"
echo ""
echo "💡 Useful commands:"
echo "   View logs:       docker-compose logs -f"
echo "   Stop containers: docker-compose down"
echo "   Run migrations:  docker-compose exec app alembic upgrade head"
echo ""
